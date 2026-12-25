import { z } from 'zod';
import { guideContentSchema, safeUrl, validateEvidence, type GuideContent, type GenerationInput } from '../shared/schema';
import { researchInstructions, synthesisInstructions } from './prompts';
import type { Researcher } from './research';
import { applyManagedCatalog, catalogMarkdown, catalogUrl, managedCatalogMatch } from './catalog';
import { applyVerification, markClaimsUnverified, verificationInput, verificationInstructions, verdictSchema } from './verification';

type Candidate = {
  finishReason?: string;
  content?: { parts?: { text?: string; thought?: boolean }[] };
  groundingMetadata?: {
    groundingChunks?: { web?: { uri?: string; title?: string } }[];
    searchEntryPoint?: { renderedContent?: string };
  };
};
type GeminiResponse = { candidates?: Candidate[] };

export function groundedSources(candidate: Candidate) {
  const sources = new Map<string, string>();
  for (const chunk of candidate.groundingMetadata?.groundingChunks || []) {
    const url = chunk.web?.uri;
    if (url && safeUrl(url)) sources.set(url, chunk.web?.title || url);
  }
  return sources;
}

function providerDomain(input: string, results: { url: string }[]): string {
  try { return new URL(input).hostname.replace(/^www\./, ''); } catch { /* app name */ }
  const key = input.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (key.length < 3) return '';
  for (const result of results) {
    const host = new URL(result.url).hostname.replace(/^www\./, '');
    const labels = host.split('.');
    const domain = labels.slice(-2).join('.');
    if (labels.at(-2)?.replace(/[^a-z0-9]/g, '') === key) return domain;
  }
  return '';
}

export function guardMcpPublicSaas(content: GuideContent, input: GenerationInput) {
  if (input.scenario !== 'Public SaaS') return;
  const path = content.steps.map((s) => s.detail + ' ' + s.title).join(' ');
  const isMcpConnection = /MCP|Streamable HTTP/i.test(path) && /automatic OAuth|dynamic client registration|MCP/i.test(content.summary);
  const hasOwnAppRegistration = content.steps.some((s) => /register|create/i.test(s.title) && /OAuth app|developer application|client ID/i.test(s.detail));
  if (!isMcpConnection || hasOwnAppRegistration) return;
  const websiteHost = new URL(content.website).hostname.replace(/^www\./, '');
  const officialSources = content.sources.filter((s) => {
    const host = new URL(s.url).hostname;
    return host === websiteHost || host.endsWith('.' + websiteHost);
  });
  const cited = officialSources.map((s) => s.id);
  content.summary = `${content.name} documents automatic OAuth for MCP clients; registration and approval of a separate public SaaS OAuth app remain unverified.`;
  content.difficulty = 'Unknown';
  content.approval = {
      text: `The cited MCP connection instructions do not establish whether a developer can register and launch a separate public SaaS OAuth app or whether provider review is required. Confirm this with ${content.name}.`,
    evidence: 'unverified',
    sourceIds: [],
  };
  content.effort = {
    text: 'The documented MCP connection may be quick for an individual user. Time and effort to launch a separate public SaaS OAuth app are unverified.',
    evidence: 'unverified',
    sourceIds: [],
  };
  content.prerequisites = [{ text: 'Confirm whether your product needs an MCP connection or a separate provider OAuth app for your users.', evidence: 'unverified', sourceIds: [] }];
  content.steps = [
    {
      title: 'Choose the product and connection type',
      detail: 'Review the provider’s MCP connection instructions and decide whether an MCP client connection meets your use case or your users need a separate OAuth app.',
      owner: 'You', evidence: cited.length ? 'documented' : 'unverified', sourceIds: cited, actionUrl: officialSources[0]?.url || '',
    },
    {
      title: 'Verify public app registration',
      detail: `Ask ${content.name} whether third-party developers can register a separate OAuth app for public SaaS users, which scopes are available, and whether review or a partner agreement is required.`,
      owner: 'You', evidence: 'unverified', sourceIds: [], actionUrl: '',
    },
    {
      title: 'Prepare a test plan',
      detail: 'An agent can prepare redirect URI, least-privilege scope, consent, and token-flow checks after the provider confirms the supported integration route.',
      owner: 'Agent', evidence: 'unverified', sourceIds: [], actionUrl: '',
    },
  ];
  content.unknowns.push('MCP automatic OAuth connection does not establish public SaaS app registration or provider approval requirements.');
}

function responseText(candidate: Candidate): string {
  if (candidate.finishReason !== 'STOP')
    throw new Error('Gemini response was incomplete or blocked.');
  const text =
    candidate.content?.parts
      ?.filter((p) => !p.thought)
      .map((p) => p.text || '')
      .join('') || '';
  if (!text) throw new Error('Gemini returned no usable text.');
  return text;
}

// REST keeps the provider boundary small and testable. Keys are headers, never query strings.
export function createGeminiResearcher(
  request: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Researcher {
  return async (input, progress) => {
    const key = env.GEMINI_API_KEY?.trim();
    if (!key) throw new Error('GEMINI_API_KEY is not configured.');
    const model = env.GEMINI_MODEL || 'gemini-2.5-flash-lite';
    if (!/^[a-z0-9.-]+$/.test(model)) throw new Error('Invalid Gemini model identifier.');
    async function generate(body: Record<string, unknown>, timeoutMs = 100_000) {
      const response = await request(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key! },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        },
      );
      if (!response.ok) {
        // Discard raw API error bodies; they can echo account or request details.
        throw Object.assign(new Error('Gemini request failed.'), {
          status: response.status,
          provider: 'gemini',
        });
      }
      const data = (await response.json()) as GeminiResponse;
      const candidate = data.candidates?.[0];
      if (!candidate) throw new Error('Gemini returned no candidate.');
      return candidate;
    }
    const useTavily = env.SEARCH_PROVIDER === 'tavily';
    const excerpts = new Map<string, string>();
    let domain = '';
    let research: Candidate;
    if (useTavily) {
      if (!env.TAVILY_API_KEY?.trim())
        throw Object.assign(new Error('Missing Tavily key'), { provider: 'tavily', status: 401 });
      progress('Searching provider documentation with Tavily...');
      const results: { url: string; title: string; content: string }[] = [];
      async function search(query: string, domains?: string[]) {
        const response = await request('https://api.tavily.com/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + env.TAVILY_API_KEY!.trim(),
          },
          body: JSON.stringify({
            query,
            search_depth: 'basic',
            max_results: 6,
            include_answer: false,
            include_raw_content: false,
            ...(domains?.length ? { include_domains: domains } : {}),
          }),
          signal: AbortSignal.timeout(30000),
        });
        if (!response.ok)
          throw Object.assign(new Error('Tavily search failed'), {
            provider: 'tavily',
            status: response.status,
          });
        const data = (await response.json()) as {
          results?: { url: string; title: string; content: string }[];
        };
        results.push(...(data.results || []).filter((r) => typeof r.url === 'string' && safeUrl(r.url)));
      }
      for (const topic of [
        'official developer OAuth app registration scopes redirect URI',
        'official OAuth public distribution approval review requirements',
        'official MCP OAuth dynamic client registration connect AI assistant',
      ]) {
        await search(input.app + ' ' + topic);
      }
      // A domain-specific pass finds provider documentation that broad results can bury.
      domain = providerDomain(input.app, results);
      if (domain) {
        await search(input.app + ' OAuth developer app MCP dynamic client registration documentation', [domain]);
        results.sort((a, b) => {
        const belongs = (url: string) => { const host = new URL(url).hostname; return host === domain || host.endsWith('.' + domain) ? 1 : 0; };
        return belongs(b.url) - belongs(a.url);
        });
      }
      const uniqueResults = [...new Map(results.map((r) => [r.url, r])).values()];
      for (const result of uniqueResults) excerpts.set(result.url, String(result.content || '').slice(0, 12000));
      research = {
        finishReason: 'STOP',
        content: {
          parts: [
            {
              text: JSON.stringify(
                uniqueResults.map((r) => ({ ...r, content: String(r.content || '').slice(0, 12000) })),
              ),
            },
          ],
        },
        groundingMetadata: {
          groundingChunks: uniqueResults.map((r) => ({ web: { uri: r.url, title: r.title } })),
        },
      };
    } else {
      progress('Searching provider documentation with Gemini and Google Search...');
      research = await generate({
        systemInstruction: { parts: [{ text: researchInstructions }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(input) }] }],
        tools: [{ google_search: {} }],
        generationConfig: { maxOutputTokens: 6500 },
      });
    }
    const notes = responseText(research);
    const sources = groundedSources(research);
    if (!sources.size) throw new Error('Research returned no grounded web sources.');
    progress('Retrieved ' + sources.size + ' source URLs. Building the guide with Gemini...');
    const jsonSchema = z.toJSONSchema(guideContentSchema);
    delete jsonSchema.$schema;
    const synthesis = await generate({
      systemInstruction: {
        parts: [
          {
            text:
              synthesisInstructions +
              ' Prioritize primary provider documentation. Third-party results are unverified context, not authoritative proof. Never claim that review is unnecessary solely because no review was found. Distinguish customer administrator approval from provider review. Cite the specific provider documentation for approval requirements. Clearly mark unsupported details as unverified.' +
              ' Google grounding may return redirect URLs. Preserve those exact URLs in sources and citations; do not replace them with guessed direct addresses.',
          },
        ],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: JSON.stringify({
                request: input,
                research: notes,
                allowedSourceUrls: [...sources.keys()],
                sourceTitles: Object.fromEntries(sources),
                providerDomain: domain,
              }),
            },
          ],
        },
      ],
      generationConfig: {
        maxOutputTokens: 8500,
        responseMimeType: 'application/json',
        responseJsonSchema: jsonSchema,
      },
    });
    const content = guideContentSchema.parse(JSON.parse(responseText(synthesis)));
    guardMcpPublicSaas(content, input);
    let verificationResult = { checked: 0, downgraded: 0 };
    let verificationUnavailable = false;
    if (useTavily) {
      progress('Checking guide claims against source excerpts with Gemini...');
      const verificationJsonSchema = z.toJSONSchema(verdictSchema);
      delete verificationJsonSchema.$schema;
      let verified = false;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const verification = await generate({
            systemInstruction: { parts: [{ text: verificationInstructions }] },
            contents: [{ role: 'user', parts: [{ text: JSON.stringify(verificationInput(content, excerpts, domain)) }] }],
            generationConfig: {
              maxOutputTokens: 4500,
              responseMimeType: 'application/json',
              responseJsonSchema: verificationJsonSchema,
            },
          }, 20_000);
          verificationResult = applyVerification(content, JSON.parse(responseText(verification)), excerpts, domain);
          verified = true;
          break;
        } catch (error) {
          const details = error && typeof error === 'object'
            ? error as { status?: number; name?: string }
            : {};
          const retryable = [502, 503, 504].includes(details.status || 0) ||
            ['TimeoutError', 'AbortError', 'TypeError'].includes(details.name || '');
          console.warn('OAuth Atlas verification unavailable', {
            stage: 'verification',
            category: retryable ? 'temporary' : 'invalid_or_rejected',
            status: typeof details.status === 'number' ? details.status : undefined,
            attempt: attempt + 1,
          });
          if (!retryable || attempt === 1) break;
          await new Promise((resolve) => setTimeout(resolve, 500));
        }
      }
      if (!verified) {
        verificationUnavailable = true;
        progress('Verification unavailable. Saving a draft with claims marked unverified...');
        verificationResult = markClaimsUnverified(content);
      }
    } else {
      // Google grounding supplies URLs without source excerpts.
      verificationUnavailable = true;
      progress('Marking claims unverified because Google grounding lacks source excerpts...');
      verificationResult = markClaimsUnverified(content);
    }
    if (useTavily) {
      try {
        const response = await request(catalogMarkdown, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw new Error('Catalog unavailable');
        const markdown = await response.text();
        applyManagedCatalog(content, managedCatalogMatch(markdown, content.name, input.app));
        sources.set(catalogUrl, 'Composio managed OAuth directory');
      } catch {
        applyManagedCatalog(content, null);
      }
    }
    // An unsourced portal link is omitted; the cited source remains available.
    for (const step of content.steps) {
      if (step.actionUrl && !sources.has(step.actionUrl)) step.actionUrl = '';
    }
    validateEvidence(content, new Set(sources.keys()));
    progress('Grounded citations checked. Saving the guide…');
    return {
      ...content,
      id: crypto.randomUUID(),
      origin: 'live',
      researchedAt: new Date().toISOString(),
      validation:
        'AI-researched draft using Gemini and ' +
        (useTavily ? 'Tavily' : 'Google Search') +
        (verificationUnavailable
          ? '. Verification unavailable; claims marked unverified where applicable. Human review required. No authenticated setup was tested.'
          : `. ${verificationResult.checked} claims checked against retrieved source excerpts; ${verificationResult.downgraded} downgraded. Full-page factual review and authenticated setup remain untested.`),
      researchLog: [
        'Researched public documentation using ' +
          (useTavily ? 'Tavily search excerpts' : 'Google Search grounding') +
          '.',
        `Collected ${sources.size} grounded source URLs; used ${content.sources.length} in the guide.`,
        verificationUnavailable
          ? `Verification unavailable; ${verificationResult.downgraded} claims marked unverified. Human review required.`
          : `Checked ${verificationResult.checked} claims against source excerpts; downgraded ${verificationResult.downgraded}. This is not a full-page independent fact-check.`,
        'No provider account registration, consent grant, token exchange, or approval submission was performed.',
      ],
      ...(research.groundingMetadata?.searchEntryPoint?.renderedContent
        ? {
            searchSuggestionsHtml: research.groundingMetadata.searchEntryPoint.renderedContent,
          }
        : {}),
    };
  };
}
export const geminiResearchGuide = createGeminiResearcher();
