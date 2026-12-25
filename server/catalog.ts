import type { GuideContent } from '../shared/schema';

export const catalogUrl = 'https://docs.composio.dev/toolkits/managed-auth';
export const catalogMarkdown = `${catalogUrl}.md`;
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function managedCatalogMatch(markdown: string, name: string, input: string) {
  const section = markdown.split('## Composio-managed OAuth available')[1]?.split(/^## /m)[0];
  if (!section) return null;
  const entries = [...section.matchAll(/\|\s*\[([^\]]+)\]\([^)]*\)\s*\|\s*`([^`]+)`\s*\|/g)];
  const nameKey = normalize(name);
  let inputKey = normalize(input);
  try { inputKey = normalize(new URL(input).hostname.replace(/^www\./, '').split('.')[0]); } catch { /* app name */ }
  const matches = entries.filter(m => normalize(m[1]) === nameKey && (normalize(m[1]) === inputKey || normalize(m[2]) === inputKey));
  return matches.length === 1 ? { name: matches[0][1], slug: matches[0][2] } : null;
}

export function applyManagedCatalog(content: GuideContent, match: { name: string; slug: string } | null) {
  if (!match) {
    content.managed = { text: 'Managed OAuth availability could not be confirmed from an exact catalog match. Check the current toolkit and OAuth method before relying on it.', evidence: 'unverified', sourceIds: [] };
    return;
  }
  const id = 'composio-managed-catalog';
  content.sources = content.sources.filter(s => s.id !== id);
  content.sources.push({ id, title: 'Composio managed OAuth directory', url: catalogUrl, note: `Lists ${match.name} (${match.slug}) for at least one OAuth method; check method and scope coverage.` });
  content.managed = { text: `Composio lists ${match.name} as having a managed OAuth method. Confirm the specific OAuth method and required scopes in the toolkit before choosing it.`, evidence: 'documented', sourceIds: [id] };
}
