import type { Guide } from './schema';

// The list is a current recommendation, while every saved run keeps its own URL.
export function visibleGuides(guides: Guide[]): Guide[] {
  const curated = guides.filter((g) => g.origin === 'library');
  const latest = new Map<string, Guide>();
  for (const guide of guides.filter((g) => g.origin === 'live')) {
    const key = `${guide.name.toLowerCase().replace(/[^a-z0-9]/g, '')}|${guide.scenario.toLowerCase()}`;
    const previous = latest.get(key);
    if (!previous || guide.researchedAt > previous.researchedAt ||
      (guide.researchedAt === previous.researchedAt && guide.id > previous.id)) latest.set(key, guide);
  }
  return [...curated, ...[...latest.values()].sort((a, b) => b.researchedAt.localeCompare(a.researchedAt))];
}
