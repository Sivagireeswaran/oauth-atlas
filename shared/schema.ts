import { safeUrl } from './url';
export { safeUrl } from './url';
import { z } from 'zod';

export const sourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string(),
  note: z.string(),
});
export const claimSchema = z.object({
  text: z.string(),
  evidence: z.enum(['documented', 'estimate', 'unverified']),
  sourceIds: z.array(z.string()),
});
export const guideContentSchema = z.object({
  name: z.string(),
  website: z.string(),
  category: z.string(),
  summary: z.string(),
  difficulty: z.enum(['Low', 'Moderate', 'High', 'Unknown']),
  oauthSupport: z.enum(['confirmed', 'unconfirmed', 'unsupported']),
  scenario: z.string(),
  effort: claimSchema,
  approval: claimSchema,
  managed: claimSchema,
  prerequisites: z.array(claimSchema),
  steps: z.array(
    z.object({
      title: z.string(),
      detail: z.string(),
      owner: z.enum(['You', 'Agent', 'Provider']),
      evidence: z.enum(['documented', 'estimate', 'unverified']),
      sourceIds: z.array(z.string()),
      actionUrl: z.string(),
    }),
  ),
  blockers: z.array(
    z.object({ title: z.string(), resolution: z.string(), sourceIds: z.array(z.string()) }),
  ),
  agentCan: z.array(z.string()),
  humanMust: z.array(z.string()),
  unknowns: z.array(z.string()),
  sources: z.array(sourceSchema),
});
export const guideSchema = guideContentSchema.extend({
  id: z.string(),
  origin: z.enum(['library', 'live']),
  researchedAt: z.string(),
  validation: z.string(),
  researchLog: z.array(z.string()),
  searchSuggestionsHtml: z.string().max(200000).optional(),
});
export type Guide = z.infer<typeof guideSchema>;
export type GuideContent = z.infer<typeof guideContentSchema>;
export type Claim = z.infer<typeof claimSchema>;
export const generationInput = z
  .object({
    app: z.string().trim().min(2).max(180),
    scenario: z.enum(['Public SaaS', 'Internal team', 'Personal prototype']),
    useCase: z.string().trim().max(600).default(''),
  })
  .strict();
export type GenerationInput = z.infer<typeof generationInput>;
export type Job = {
  id: string;
  status: 'running' | 'complete' | 'failed';
  events: { message: string; at: string }[];
  guideId?: string;
  error?: string;
};

export function validateEvidence(content: GuideContent, allowedUrls?: Set<string>) {
  const ids = new Set(content.sources.map((s) => s.id));
  if (ids.size !== content.sources.length) throw new Error('Duplicate source identifiers.');
  for (const source of content.sources) {
    if (!safeUrl(source.url)) throw new Error('Invalid source URL.');
    if (allowedUrls && !allowedUrls.has(source.url))
      throw new Error('A source was not returned by web research.');
  }
  if (!safeUrl(content.website)) throw new Error('Invalid provider website.');
  const cited = [
    content.effort,
    content.approval,
    content.managed,
    ...content.prerequisites,
    ...content.steps,
    ...content.blockers,
  ];
  for (const item of cited) {
    if (item.sourceIds.some((id) => !ids.has(id))) throw new Error('Unknown citation identifier.');
    if ('evidence' in item && item.evidence === 'documented' && !item.sourceIds.length)
      throw new Error('Documented claims must cite a source.');
  }
  for (const step of content.steps) {
    if (step.actionUrl && !safeUrl(step.actionUrl)) throw new Error('Invalid action URL.');
    if (allowedUrls && step.actionUrl && !allowedUrls.has(step.actionUrl))
      throw new Error('An action URL was not returned by web research.');
  }
  if (content.oauthSupport === 'confirmed' && !content.sources.length)
    throw new Error('Confirmed OAuth requires sources.');
}
