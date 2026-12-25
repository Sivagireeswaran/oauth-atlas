import { z } from 'zod';
import { guideContentSchema, safeUrl, validateEvidence } from '../shared/schema';
import { researchInstructions, synthesisInstructions } from './prompts';
import type { Researcher } from './research';
import { applyManagedCatalog, catalogMarkdown, catalogUrl, managedCatalogMatch } from './catalog';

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
    async function generate(body: Record<string, unknown>) {
      const response = await request(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key! },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(100_000),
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
    let research: Candidate;
    if (useTavily) {
      if (!env.TAVILY_API_KEY?.trim())
        throw Object.assign(new Error('Missing Tavily key'), { provider: 'tavily', status: 401 });
      progress('Searching provider documentation with Tavily...');
      const results: { url: string; title: string; content: string }[] = [];
      for (const topic of [
        'official developer OAuth app registration scopes redirect URI',
        'official OAuth public distribution approval review requirements',
      ]) {
        const response = await request('https://api.tavily.com/search', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + env.TAVILY_API_KEY.trim(),
          },
          body: JSON.stringify({
            query: input.app + ' ' + topic,
            search_depth: 'basic',
            max_results: 6,
            include_answer: false,
            include_raw_content: false,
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
        results.push(
          ...(data.results || []).filter((r) => typeof r.url === 'string' && safeUrl(r.url)),
        );
      }
      // Prioritize the provider's own domains only when the user supplied a website.
      // Other search results remain available as context, not automatically authoritative.
      let providerDomain = '';
      try { providerDomain = new URL(input.app).hostname.replace(/^www\./, ''); } catch { /* app name */ }
      if (providerDomain) results.sort((a, b) => {
        const belongs = (url: string) => { const host = new URL(url).hostname; return host === providerDomain || host.endsWith('.' + providerDomain) ? 1 : 0; };
        return belongs(b.url) - belongs(a.url);
      });
      research = {
        finishReason: 'STOP',
        content: {
          parts: [
            {
              text: JSON.stringify(
                results.map((r) => ({ ...r, content: String(r.content || '').slice(0, 12000) })),
              ),
            },
          ],
        },
        groundingMetadata: {
          groundingChunks: results.map((r) => ({ web: { uri: r.url, title: r.title } })),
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
        '. Source provenance checked; factual accuracy needs human review. No authenticated setup was tested.',
      researchLog: [
        'Researched public documentation using ' +
          (useTavily ? 'Tavily search excerpts' : 'Google Search grounding') +
          '.',
        `Collected ${sources.size} grounded source URLs; used ${content.sources.length} in the guide.`,
        'Validated schema, citation references, and URLs against grounding metadata; this is not independent fact-checking.',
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
