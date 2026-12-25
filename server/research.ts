import { researchInstructions, synthesisInstructions } from './prompts';
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import {
  guideContentSchema,
  validateEvidence,
  safeUrl,
  type GenerationInput,
  type Guide,
} from '../shared/schema';

export type Progress = (message: string) => void;
export type Researcher = (input: GenerationInput, progress: Progress) => Promise<Guide>;

export function collectResearchSources(output: unknown[]): Set<string> {
  const urls = new Set<string>();
  function visit(value: unknown) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    const record = value as Record<string, unknown>;
    // Only URLs from tool source lists and citation annotations, never model prose.
    if (typeof record.url === 'string' && safeUrl(record.url)) urls.add(record.url);
    for (const child of Object.values(record)) if (typeof child === 'object') visit(child);
  }
  for (const item of output as Record<string, unknown>[]) {
    if (item.type === 'web_search_call') visit(item.action);
    if (item.type === 'message' && Array.isArray(item.content)) {
      for (const content of item.content) visit((content as Record<string, unknown>).annotations);
    }
  }
  return urls;
}

export const openaiResearchGuide: Researcher = async (input, progress) => {
  const client = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    timeout: 100_000,
    maxRetries: 0,
  });
  const model = process.env.OPENAI_MODEL || 'gpt-4.1';
  progress('Searching the web for provider-owned OAuth documentation…');
  const research = await client.responses.create({
    model,
    tools: [{ type: 'web_search' }],
    tool_choice: 'required',
    max_output_tokens: 6500,
    include: ['web_search_call.action.sources'],
    instructions: researchInstructions,
    input: JSON.stringify(input),
  });
  if (research.status !== 'completed' || !research.output_text)
    throw new Error('Research did not complete. Try again with the provider website.');
  const allowed = collectResearchSources(research.output);
  if (!allowed.size)
    throw new Error(
      'Research returned no traceable web sources. Try the provider’s full website address.',
    );
  progress(
    `Research returned ${allowed.size} source URLs. Structuring requirements and human handoffs…`,
  );
  const result = await client.responses.parse({
    model,
    max_output_tokens: 8500,
    instructions: synthesisInstructions,
    input: JSON.stringify({
      request: input,
      research: research.output_text,
      allowedSourceUrls: [...allowed],
    }),
    text: { format: zodTextFormat(guideContentSchema, 'oauth_guide') },
  });
  if (result.status !== 'completed' || !result.output_parsed)
    throw new Error('The guide was incomplete. Please retry.');
  const content = result.output_parsed;
  validateEvidence(content, allowed);
  progress('Citation references and source provenance checked. Saving the shareable guide…');
  return {
    ...content,
    id: crypto.randomUUID(),
    origin: 'live',
    researchedAt: new Date().toISOString(),
    validation:
      'AI-researched draft. Citation provenance checked against search output; claim accuracy has not been independently reviewed. No authenticated setup was tested.',
    researchLog: [
      'Searched public web sources using OpenAI web search.',
      `Collected ${allowed.size} source URLs; used ${content.sources.length} in this guide.`,
      'Validated the guide schema and citation references. This does not establish that each source supports each claim.',
      'No provider registration, authentication, token exchange, or review submission was performed.',
    ],
  };
};
