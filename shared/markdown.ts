import type { Guide, Claim } from './schema';
export function toMarkdown(g: Guide): string {
  const cite = (ids: string[]) =>
    ids
      .map((id) => {
        const s = g.sources.find((s) => s.id === id);
        return s ? `[${s.id}](${s.url})` : '';
      })
      .join(' ');
  const claim = (c: Claim) => `${c.text} (${c.evidence}) ${cite(c.sourceIds)}`;
  return [
    `# ${g.name} — OAuth setup guide`,
    g.summary,
    `Scenario: ${g.scenario}`,
    `Research date: ${g.researchedAt} | ${g.origin === 'live' ? 'AI-generated; review before use' : 'Curated library guide'}`,
    `Validation: ${g.validation}`,
    `## At a glance`,
    `- Difficulty: ${g.difficulty}`,
    `- Hands-on effort: ${claim(g.effort)}`,
    `- Approval wait: ${claim(g.approval)}`,
    `## Managed OAuth alternative`,
    claim(g.managed),
    `## Before you start`,
    ...g.prerequisites.map((p) => `- ${claim(p)}`),
    `## Setup checklist`,
    ...g.steps.map(
      (s, i) =>
        `${i + 1}. **${s.title}** — ${s.owner}\n   ${s.detail} (${s.evidence}) ${cite(s.sourceIds)}${s.actionUrl ? `\n   Open: ${s.actionUrl}` : ''}`,
    ),
    `## When you get stuck`,
    ...g.blockers.map((b) => `- **${b.title}:** ${b.resolution} ${cite(b.sourceIds)}`),
    `## What an agent can prepare`,
    ...g.agentCan.map((s) => `- ${s}`),
    `## Where you take over`,
    ...g.humanMust.map((s) => `- ${s}`),
    `## Not verified`,
    ...g.unknowns.map((s) => `- ${s}`),
    `## Research activity`,
    ...g.researchLog.map((s) => `- ${s}`),
    `## Sources`,
    ...g.sources.map((s) => `- [${s.title}](${s.url}) — ${s.note}`),
    '\nGenerated with OAuth Atlas. Checklist completion is self-reported and is not provider approval.',
  ].join('\n\n');
}
