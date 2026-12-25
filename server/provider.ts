import { openaiResearchGuide, type Researcher } from './research';
import { geminiResearchGuide } from './gemini';

export function getResearchConfig(env: NodeJS.ProcessEnv = process.env) {
  const provider = env.RESEARCH_PROVIDER || (env.GEMINI_API_KEY?.trim() ? 'gemini' : 'openai');
  if (provider !== 'gemini' && provider !== 'openai') {
    throw new Error('RESEARCH_PROVIDER must be gemini or openai.');
  }
  const keyVariable =
    provider === 'gemini'
      ? env.GEMINI_API_KEY?.trim() &&
        env.SEARCH_PROVIDER === 'tavily' &&
        !env.TAVILY_API_KEY?.trim()
        ? 'TAVILY_API_KEY'
        : 'GEMINI_API_KEY'
      : 'OPENAI_API_KEY';
  return { provider, keyVariable, configured: Boolean(env[keyVariable]?.trim()) };
}

export const researchGuide: Researcher = (input, progress) => {
  const config = getResearchConfig();
  // Never fall back to a different provider or spend a paid account's credits automatically.
  return config.provider === 'gemini'
    ? geminiResearchGuide(input, progress)
    : openaiResearchGuide(input, progress);
};
