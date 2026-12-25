import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGeminiResearcher, groundedSources, guardMcpPublicSaas } from '../server/gemini';
import { getResearchConfig } from '../server/provider';
import { researchErrorMessage } from '../server/errors';
import { library } from '../shared/library';

test('explicit Gemini selection never falls back to an existing OpenAI key', () => {
  const config = getResearchConfig({ RESEARCH_PROVIDER: 'gemini', OPENAI_API_KEY: 'fixture' });
  assert.equal(config.provider, 'gemini');
  assert.equal(config.configured, false);
  assert.equal(config.keyVariable, 'GEMINI_API_KEY');
  assert.equal(getResearchConfig({ GEMINI_API_KEY: 'fixture' }).provider, 'gemini');
  assert.throws(() => getResearchConfig({ RESEARCH_PROVIDER: 'typo' }));
});

test('Gemini URLs come only from grounding chunks, not model text', () => {
  const urls = groundedSources({
    content: { parts: [{ text: 'https://invented.example.com' }] },
    groundingMetadata: {
      groundingChunks: [
        { web: { uri: 'https://docs.example.com', title: 'Official docs' } },
        { web: { uri: 'javascript:alert(1)' } },
      ],
    },
  });
  assert.deepEqual([...urls.keys()], ['https://docs.example.com']);
});

test('Tavily searches official provider docs for MCP OAuth and dynamic registration', async () => {
  const guide = structuredClone(library[0]);
  const queries: any[] = [];
  const official = 'https://help.wellfound.com/article/1221-connect-wellfound-reach-to-your-ai-assistant';
  const fakeFetch: typeof fetch = async (url, init) => {
    const target = String(url);
    if (target.includes('api.tavily.com')) {
      const body = JSON.parse(String(init?.body));
      queries.push(body);
      return Response.json({ results: [
        { url: official, title: 'Wellfound Reach OAuth', content: 'Automatic OAuth and dynamic client registration.' },
        ...guide.sources.map((s) => ({ url: s.url, title: s.title, content: s.note })),
      ] });
    }
    if (target.includes('managed-auth.md')) return new Response('');
    const body = JSON.parse(String(init?.body));
    assert.equal(body.contents[0].parts[0].text.includes(official), true);
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(guide) }] } }] });
  };
  await createGeminiResearcher(fakeFetch, {
    GEMINI_API_KEY: 'fixture', TAVILY_API_KEY: 'fixture', SEARCH_PROVIDER: 'tavily',
  })({ app: 'Wellfound', scenario: 'Public SaaS', useCase: '' }, () => {});
  assert.equal(queries.length, 4);
  assert.ok(queries.some((q) => q.query.includes('MCP OAuth dynamic client registration')));
  assert.deepEqual(queries[3].include_domains, ['wellfound.com']);
});

test('MCP connection guidance cannot stand in for public SaaS app approval', () => {
  const guide = structuredClone(library[0]);
  guide.summary = 'Connect Wellfound through its MCP server with automatic OAuth.';
  guide.steps = [{ title: 'Connect MCP server', detail: 'Add a remote Streamable HTTP server.', owner: 'You', evidence: 'documented', sourceIds: [guide.sources[0].id], actionUrl: '' }];
  guide.approval = { text: 'No provider review needed.', evidence: 'documented', sourceIds: [guide.sources[0].id] };
  guardMcpPublicSaas(guide, { app: 'Wellfound', scenario: 'Public SaaS', useCase: '' });
  assert.equal(guide.difficulty, 'Unknown');
  assert.equal(guide.approval.evidence, 'unverified');
  assert.match(guide.approval.text, /separate public SaaS OAuth app/);
  assert.equal(guide.effort.evidence, 'unverified');
  assert.equal(guide.steps[0].title, 'Choose the product and connection type');
  assert.equal(guide.steps.some((s) => /Save and Connect|Configure Server Details/.test(s.title)), false);
});

test('Gemini fixture flow uses search, structured synthesis and provenance validation', async () => {
  const guide = structuredClone(library[0]);
  const calls: Record<string, any>[] = [];
  const sourceUrls = new Set([
    ...guide.sources.map((s) => s.url),
    ...guide.steps.map((s) => s.actionUrl).filter(Boolean),
  ]);
  const fakeFetch: typeof fetch = async (_url, init) => {
    assert.equal((init?.headers as Record<string, string>)['x-goog-api-key'], 'fixture-key');
    assert.ok(!String(_url).includes('fixture-key'));
    calls.push(JSON.parse(String(init?.body)));
    const candidate =
      calls.length === 1
        ? {
            finishReason: 'STOP',
            content: { parts: [{ text: 'Fixture research notes.' }] },
            groundingMetadata: {
              groundingChunks: [...sourceUrls].map((uri) => ({ web: { uri } })),
              searchEntryPoint: { renderedContent: '<div>Google search suggestions</div>' },
            },
          }
        : { finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(guide) }] } };
    return Response.json({ candidates: [candidate] });
  };
  const researcher = createGeminiResearcher(fakeFetch, { GEMINI_API_KEY: 'fixture-key' });
  const result = await researcher(
    { app: 'GitHub', scenario: 'Public SaaS', useCase: '' },
    () => {},
  );
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].tools, [{ google_search: {} }]);
  assert.equal(calls[1].generationConfig.responseMimeType, 'application/json');
  assert.ok(calls[1].generationConfig.responseJsonSchema.properties.steps);
  assert.equal(result.origin, 'live');
  assert.match(result.validation, /Gemini/);
  assert.equal(result.searchSuggestionsHtml, '<div>Google search suggestions</div>');
});

test('Gemini refuses a research response with no sources and does not synthesize', async () => {
  let count = 0;
  const researcher = createGeminiResearcher(
    async () => {
      count++;
      return Response.json({
        candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Uncited answer' }] } }],
      });
    },
    { GEMINI_API_KEY: 'fixture' },
  );
  await assert.rejects(
    researcher({ app: 'Example', scenario: 'Public SaaS', useCase: '' }, () => {}),
    /no grounded/,
  );
  assert.equal(count, 1);
});

test('Gemini free-tier quota error is actionable, sanitized, and not retried', async () => {
  let count = 0;
  const researcher = createGeminiResearcher(
    async () => {
      count++;
      return Response.json({ error: { message: 'private error detail' } }, { status: 429 });
    },
    { GEMINI_API_KEY: 'fixture' },
  );
  try {
    await researcher({ app: 'Example', scenario: 'Public SaaS', useCase: '' }, () => {});
    assert.fail('Expected quota rejection');
  } catch (error) {
    assert.match(researchErrorMessage(error), /free-tier limits/);
    assert.doesNotMatch(researchErrorMessage(error), /private error detail/);
  }
  assert.equal(count, 1);
});
