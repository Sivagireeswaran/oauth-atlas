import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGeminiResearcher, groundedSources, guardMcpPublicSaas } from '../server/gemini';
import { getResearchConfig } from '../server/provider';
import { researchErrorMessage } from '../server/errors';
import { library } from '../shared/library';
import { applyVerification, claimsToVerify, isProviderSource } from '../server/verification';

const allSupported = (guide: typeof library[number]) => ({ verdicts: claimsToVerify(guide).map((c) => ({ path: c.path, supported: true, reason: 'Fixture excerpt supports claim.', evidenceQuote: 'Fixture excerpt supports claim.' })) });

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
    if (body.generationConfig.responseJsonSchema.properties.steps)
      assert.equal(body.contents[0].parts[0].text.includes(official), true);
    const result = body.generationConfig.responseJsonSchema.properties.verdicts ? allSupported(guide) : guide;
    return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(result) }] } }] });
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

test('verification removes unsupported precise effort, broad scope, and approval claims', () => {
  const guide = structuredClone(library[0]);
  guide.name = 'Linear';
  guide.effort = { text: '15 minutes to launch.', evidence: 'estimate', sourceIds: [] };
  guide.approval = { text: 'No review required.', evidence: 'documented', sourceIds: [guide.sources[0].id] };
  guide.steps[0].detail = 'Request the broad write scope.';
  const verdicts = claimsToVerify(guide).map((c) => ({ path: c.path, supported: !['effort', 'approval', 'steps.0'].includes(c.path), reason: 'Fixture assessment', evidenceQuote: '' }));
  const result = applyVerification(guide, { verdicts }, new Map());
  assert.ok(result.downgraded >= 3);
  assert.equal(guide.effort.evidence, 'unverified');
  assert.doesNotMatch(guide.effort.text, /15 minutes/);
  assert.equal(guide.approval.evidence, 'unverified');
  assert.doesNotMatch(guide.approval.text, /No review/);
  assert.equal(guide.steps[0].evidence, 'unverified');
  assert.doesNotMatch(guide.steps[0].detail, /broad write/);
});

test('a positive verdict needs a quote from its cited excerpt', () => {
  const guide = structuredClone(library[0]);
  guide.approval = { text: 'No provider review required.', evidence: 'documented', sourceIds: [guide.sources[0].id] };
  const approvalSource = guide.sources.find((s) => s.id === guide.approval.sourceIds[0]);
  assert.ok(approvalSource);
  const verdicts = [{ path: 'approval', supported: true, reason: 'Fixture', evidenceQuote: 'Provider review is not required' }];
  applyVerification(guide, { verdicts }, new Map([[approvalSource.url, 'This page explains OAuth app registration.']]));
  assert.equal(guide.approval.evidence, 'unverified');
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
        : { finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(calls.length === 2 ? guide : allSupported(guide)) }] } };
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
  assert.match(result.validation, /Verification unavailable/);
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

test('verification requires a matching provider domain as well as a quoted excerpt', () => {
  assert.equal(isProviderSource('https://docs.linear.app/oauth', 'linear.app'), true);
  assert.equal(isProviderSource('https://linear.app.example.org/oauth', 'linear.app'), false);
  assert.equal(isProviderSource('https://docs.linear.app/oauth', ''), false);
  const guide = structuredClone(library[0]);
  const source = guide.sources[0];
  source.url = 'https://third-party.example/oauth';
  guide.approval = { text: 'An owner must approve.', evidence: 'documented', sourceIds: [source.id] };
  const verdicts = [{ path: 'approval', supported: true, reason: 'Fixture', evidenceQuote: 'An owner must approve.' }];
  applyVerification(guide, { verdicts }, new Map([[source.url, 'An owner must approve.']]), 'linear.app');
  assert.equal(guide.approval.evidence, 'unverified');
  source.url = 'https://linear.app/oauth';
  guide.approval = { text: 'An owner must approve.', evidence: 'documented', sourceIds: [source.id] };
  applyVerification(guide, { verdicts }, new Map([[source.url, 'An owner must approve.']]), 'linear.app');
  assert.equal(guide.approval.evidence, 'documented');
});

test('verification failures preserve a clearly unverified draft and retry temporary errors once', async () => {
  for (const failure of ['unavailable', 'incomplete'] as const) {
    const guide = structuredClone(library[0]);
    let verificationCalls = 0;
    const fakeFetch: typeof fetch = async (url, init) => {
      const target = String(url);
      if (target.includes('api.tavily.com')) {
        return Response.json({ results: guide.sources.map((s) => ({
          url: s.url, title: s.title, content: s.note,
        })) });
      }
      if (target.includes('managed-auth.md')) return new Response('');
      const body = JSON.parse(String(init?.body));
      if (body.generationConfig.responseJsonSchema.properties.verdicts) {
        verificationCalls++;
        if (failure === 'unavailable') return new Response('', { status: 503 });
        return Response.json({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{' }] } }] });
      }
      return Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(guide) }] } }] });
    };
    const result = await createGeminiResearcher(fakeFetch, {
      GEMINI_API_KEY: 'fixture', TAVILY_API_KEY: 'fixture', SEARCH_PROVIDER: 'tavily',
    })({ app: 'GitHub', scenario: 'Public SaaS', useCase: '' }, () => {});
    assert.equal(verificationCalls, failure === 'unavailable' ? 2 : 1);
    assert.match(result.validation, /Verification unavailable/);
    assert.equal(result.approval.evidence, 'unverified');
    assert.ok(result.steps.every((step) => step.evidence === 'unverified'));
    assert.equal(result.steps[0].detail, guide.steps[0].detail);
  }
});
