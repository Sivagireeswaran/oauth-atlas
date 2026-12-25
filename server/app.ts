import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { timingSafeEqual } from 'node:crypto';
import { generationInput, type Guide, type Job } from '../shared/schema';
import { visibleGuides } from '../shared/guide-list';
import { toMarkdown } from '../shared/markdown';
import { GuideStore } from './store';
import type { Researcher } from './research';
import { researchGuide, getResearchConfig } from './provider';
import { researchErrorMessage } from './errors';
import { BlobGuideStore } from './blob-store';
import { guardMcpPublicSaas } from './gemini';

function presentedGuide(guide: Guide): Guide {
  if (guide.origin !== 'live' || guide.scenario !== 'Public SaaS') return guide;
  const copy = structuredClone(guide);
  guardMcpPublicSaas(copy, { app: copy.name, scenario: 'Public SaaS', useCase: '' });
  return copy;
}

export function createApp(
  options: {
    store?: Pick<GuideStore, 'all' | 'get' | 'save'>;
    researcher?: Researcher;
    configured?: boolean;
    accessCode?: string;
  } = {},
) {
  const app = express();
  const store = options.store || (process.env.VERCEL ? new BlobGuideStore() : new GuideStore(process.env.DATA_DIR || './data'));
  const researcher = options.researcher || researchGuide;
  const providerConfig = getResearchConfig();
  const configured = options.configured ?? providerConfig.configured;
  const accessCode = options.accessCode ?? process.env.GENERATION_ACCESS_CODE ?? '';
  const jobs = new Map<string, Job>();
  let active = 0;
  app.disable('x-powered-by');
  // Set only the known proxy hop count for your deployment; never trust arbitrary X-Forwarded-For.
  if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
  app.use(express.json({ limit: '8kb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.get('/api/health', (_req, res) =>
    res.json({
      ok: true,
      liveResearch: configured,
      accessCodeRequired: Boolean(accessCode),
      provider: providerConfig.provider,
      keyVariable: providerConfig.keyVariable,
    }),
  );
  app.get('/api/guides', async (_req, res) => res.json(visibleGuides((await store.all()).map(presentedGuide))));
  app.get('/api/guides/:id/export', async (req, res) => {
    const saved = await store.get(req.params.id);
    const guide = saved && presentedGuide(saved);
    if (!guide) return res.status(404).json({ error: 'Guide not found.' });
    res.setHeader('Content-Disposition', `attachment; filename="oauth-${guide.id}.md"`);
    return res.type('text/markdown').send(toMarkdown(guide));
  });
  app.get('/api/guides/:id', async (req, res) => {
    const saved = await store.get(req.params.id);
    const guide = saved && presentedGuide(saved);
    return guide ? res.json(guide) : res.status(404).json({ error: 'Guide not found.' });
  });
  const limiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 8,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Research limit reached. Try again in an hour.' },
  });
  app.post('/api/research', limiter, async (req, res) => {
    const parsed = generationInput.safeParse(req.body);
    if (!parsed.success)
      return res.status(400).json({
        error:
          'Enter an app name or website (2–180 characters), a valid audience, and a use case under 600 characters.',
      });
    if (!configured)
      return res.status(503).json({
        error: `Live research is not configured. Add ${providerConfig.keyVariable} to the server .env file and restart. The library is available now.`,
      });
    if (accessCode) {
      const supplied = Buffer.from(req.header('x-generation-code') || '');
      const expected = Buffer.from(accessCode);
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
        return res
          .status(401)
          .json({ error: 'Enter the correct demo access code to generate a guide.' });
    }
    if (process.env.VERCEL) {
      try {
        const guide = await researcher(parsed.data, () => {});
        await store.save(guide);
        return res.status(200).json({ status: 'complete', guideId: guide.id });
      } catch (error) {
        console.error('Research failed:', error instanceof Error ? error.name : 'UnknownError');
        return res.status(502).json({ error: researchErrorMessage(error) });
      }
    }
    if (active >= 2)
      return res
        .status(429)
        .json({ error: 'Two research jobs are already running. Please try again shortly.' });
    // Bounded in-memory job history. Generated guides themselves are persisted.
    if (jobs.size >= 100)
      for (const [id, job] of jobs) {
        if (job.status !== 'running') {
          jobs.delete(id);
          break;
        }
      }
    const job: Job = { id: crypto.randomUUID(), status: 'running', events: [] };
    jobs.set(job.id, job);
    active++;
    const progress = (message: string) => {
      job.events.push({ message, at: new Date().toISOString() });
    };
    progress('Research request accepted. Finding the provider and its OAuth path…');
    void (async () => {
      try {
        const guide = await researcher(parsed.data, progress);
        await store.save(guide);
        job.guideId = guide.id;
        job.status = 'complete';
        progress('Guide saved. Ready to read and share.');
      } catch (error) {
        // Do not return raw provider errors: they can contain request or account information.
        const status =
          typeof error === 'object' && error && 'status' in error ? error.status : undefined;
        job.status = 'failed';
        job.error = researchErrorMessage(error);
        console.error(
          'Research failed:',
          error instanceof Error ? error.name : 'UnknownError',
          status ?? 'validation/network',
        );
      } finally {
        active--;
      }
    })();
    return res.status(202).json({ id: job.id });
  });
  app.get('/api/research/:id', (req, res) => {
    const job = jobs.get(req.params.id);
    return job
      ? res.json(job)
      : res.status(404).json({
          error: 'Research job not found. The server may have restarted; check the guide library.',
        });
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found.' }));
  app.use(
    (
      err: Error & { status?: number },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      const status = err.status === 413 ? 413 : err instanceof SyntaxError ? 400 : 500;
      res.status(status).json({
        error:
          status === 413
            ? 'Request is too large.'
            : status === 400
              ? 'Invalid JSON request.'
              : 'The request could not be completed.',
      });
    },
  );
  return app;
}
