import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../server/app';
import { GuideStore } from '../server/store';
import { library } from '../shared/library';
import { guideSchema, validateEvidence, type Guide, type Job } from '../shared/schema';
import { collectResearchSources } from '../server/research';
import { researchErrorMessage } from '../server/errors';

test('exhausted API credits are distinguished from transient rate limits without exposing raw errors', () => {
  const message = researchErrorMessage({
    status: 429,
    code: 'credit_balance_exhausted',
    type: 'insufficient_quota',
    message: 'private upstream details',
  });
  assert.match(message, /no available credits/);
  assert.doesNotMatch(message, /private upstream/);
  assert.match(
    researchErrorMessage({ status: 429, code: 'insufficient_quota' }),
    /no available credits/,
  );
  assert.match(
    researchErrorMessage({ status: 429, code: 'rate_limit_exceeded' }),
    /temporarily rate-limited/,
  );
  assert.match(researchErrorMessage({ status: 401 }), /key was rejected/);
});

test('all library guides satisfy the schema and citation invariants', () => {
  assert.equal(library.length, 4);
  for (const guide of library) {
    guideSchema.parse(guide);
    validateEvidence(guide);
    assert.ok(guide.steps.length >= 4);
  }
});
test('evidence validator rejects invented citations, unsupported documented claims, and unsafe links', () => {
  const guide = structuredClone(library[0]);
  guide.steps[0].sourceIds = ['invented'];
  assert.throws(() => validateEvidence(guide), /citation/);
  guide.steps[0].sourceIds = [];
  assert.throws(() => validateEvidence(guide), /must cite/);
  guide.steps[0].sourceIds = ['register'];
  guide.sources[0].url = 'javascript:alert(1)';
  assert.throws(() => validateEvidence(guide), /Invalid source/);
  assert.throws(
    () => validateEvidence(library[0], new Set(['https://example.com'])),
    /not returned/,
  );
});
test('source provenance comes from tool records and annotations, not generated prose', () => {
  const urls = collectResearchSources([
    { type: 'web_search_call', action: { sources: [{ url: 'https://docs.example.com/oauth' }] } },
    {
      type: 'message',
      content: [
        {
          text: 'https://invented.example.com',
          annotations: [{ type: 'url_citation', url: 'https://example.com/auth' }],
        },
      ],
    },
    {
      type: 'message',
      content: [{ text: 'unsafe', annotations: [{ url: 'javascript:alert(1)' }] }],
    },
  ]);
  assert.deepEqual([...urls], ['https://docs.example.com/oauth', 'https://example.com/auth']);
});
test('API exposes library, export, 404, and truthful missing-key state', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'atlas-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const app = createApp({ store: new GuideStore(directory), configured: false, accessCode: '' });
  const health = await request(app).get('/api/health').expect(200);
  assert.equal(health.body.liveResearch, false);
  const guides = await request(app).get('/api/guides').expect(200);
  assert.equal(guides.body.length, 4);
  const md = await request(app).get('/api/guides/gmail/export').expect(200);
  assert.match(md.text, /restricted/);
  assert.match(md.text, /## Sources/);
  assert.match(md.headers['content-disposition'], /attachment/);
  await request(app).get('/api/guides/missing').expect(404);
  await request(app)
    .post('/api/research')
    .send({ app: 'Linear', scenario: 'Public SaaS' })
    .expect(503);
  await request(app).post('/api/research').send({ app: 'L', scenario: 'wrong' }).expect(400);
  await request(app)
    .post('/api/research')
    .set('Content-Type', 'application/json')
    .send('{broken')
    .expect(400);
});
test('mocked research persists a shareable guide across app instances (not live API evidence)', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'atlas-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const guide: Guide = {
    ...structuredClone(library[0]),
    id: crypto.randomUUID(),
    origin: 'live',
    name: 'Fixture provider',
  };
  const app = createApp({
    store: new GuideStore(directory),
    configured: true,
    accessCode: 'demo',
    researcher: async (input, progress) => {
      assert.equal(input.app, 'Unfamiliar app');
      progress('Fixture research complete.');
      return guide;
    },
  });
  await request(app)
    .post('/api/research')
    .send({ app: 'Unfamiliar app', scenario: 'Public SaaS' })
    .expect(401);
  const created = await request(app)
    .post('/api/research')
    .set('x-generation-code', 'demo')
    .send({ app: 'Unfamiliar app', scenario: 'Public SaaS' })
    .expect(202);
  let job: Job | undefined;
  for (let i = 0; i < 40; i++) {
    job = (await request(app).get(`/api/research/${created.body.id}`)).body;
    if (job?.status !== 'running') break;
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.equal(job?.status, 'complete');
  assert.equal(job?.guideId, guide.id);
  const restarted = createApp({ store: new GuideStore(directory), configured: false });
  const restored = await request(restarted).get(`/api/guides/${guide.id}`).expect(200);
  assert.equal(restored.body.name, 'Fixture provider');
});

test('saved MCP guide is presented with public SaaS uncertainty without regenerating', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'atlas-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const store = new GuideStore(directory);
  const guide: Guide = {
    ...structuredClone(library[0]), id: crypto.randomUUID(), origin: 'live',
    name: 'Wellfound', scenario: 'Public SaaS',
    summary: 'Connect Wellfound to an AI assistant with automatic OAuth through MCP.',
    steps: [{ title: 'Configure server', detail: 'Add a remote MCP server.', owner: 'You', evidence: 'documented', sourceIds: [library[0].sources[0].id], actionUrl: '' }],
  };
  await store.save(guide);
  const app = createApp({ store, configured: false });
  const shown = (await request(app).get(`/api/guides/${guide.id}`).expect(200)).body;
  assert.equal(shown.difficulty, 'Unknown');
  assert.equal(shown.approval.evidence, 'unverified');
  assert.equal(shown.steps[1].title, 'Verify public app registration');
  const exported = await request(app).get(`/api/guides/${guide.id}/export`).expect(200);
  assert.match(exported.text, /Verify public app registration/);
});
test('failed generation returns a recoverable error without leaking provider details', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'atlas-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const app = createApp({
    store: new GuideStore(directory),
    configured: true,
    accessCode: '',
    researcher: async () => {
      throw new Error('secret value must not escape');
    },
  });
  const response = await request(app)
    .post('/api/research')
    .send({ app: 'Example', scenario: 'Internal team' })
    .expect(202);
  const job = await request(app).get(`/api/research/${response.body.id}`).expect(200);
  assert.equal(job.body.status, 'failed');
  assert.doesNotMatch(JSON.stringify(job.body), /secret value/);
  assert.equal((await request(app).get('/api/guides')).body.length, 4);
});
test('running jobs are limited to two simultaneous generations', async (t) => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'atlas-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  let rejectPending: ((reason: Error) => void)[] = [];
  const app = createApp({
    store: new GuideStore(directory),
    configured: true,
    accessCode: '',
    researcher: () => new Promise((_resolve, reject) => rejectPending.push(reject)),
  });
  await request(app)
    .post('/api/research')
    .send({ app: 'One', scenario: 'Public SaaS' })
    .expect(202);
  await request(app)
    .post('/api/research')
    .send({ app: 'Two', scenario: 'Public SaaS' })
    .expect(202);
  await request(app)
    .post('/api/research')
    .send({ app: 'Three', scenario: 'Public SaaS' })
    .expect(429);
  rejectPending.forEach((reject) => reject(new Error('Fixture complete')));
  await new Promise((r) => setTimeout(r, 10));
});
