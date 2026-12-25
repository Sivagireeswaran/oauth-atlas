export function researchErrorMessage(error: unknown): string {
  const details =
    error && typeof error === 'object'
      ? (error as { status?: number; code?: string; type?: string; provider?: string })
      : {};
  if (details.provider === 'tavily')
    return details.status === 401
      ? 'Add a valid TAVILY_API_KEY to the server configuration and restart.'
      : 'Tavily search failed. Check its quota and service status before retrying.';
  if (details.status === 401) return 'The model API key was rejected. Check server configuration.';
  if (details.provider === 'gemini') {
    if (details.status === 429)
      return 'Gemini quota or rate limit reached. Check the free-tier limits in Google AI Studio and retry after they reset. The app will not switch to a paid provider.';
    if (details.status === 400 || details.status === 403)
      return 'Gemini rejected this request. Check the API key, model access, and project eligibility in Google AI Studio.';
    if (details.status === 404)
      return 'The configured Gemini model is unavailable. Check GEMINI_MODEL against the models available to your project.';
  }
  if (
    details.status === 429 &&
    (details.type === 'insufficient_quota' ||
      ['insufficient_quota', 'credit_balance_exhausted', 'billing_hard_limit_reached'].includes(
        details.code || '',
      ))
  ) {
    return 'The OpenAI API project has no available credits (quota exhausted). Add API credits or use a funded project key, then retry.';
  }
  if (details.status === 429 && details.code === 'rate_limit_exceeded') {
    return 'The model provider temporarily rate-limited this request. Wait a moment, then retry.';
  }
  if (details.status === 429)
    return 'The model provider reported a quota or rate limit. Check API billing and try again.';
  return 'Research could not produce a complete, traceable guide. Try a more specific provider website or retry later.';
}
