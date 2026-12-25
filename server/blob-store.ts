import { get, list, put } from '@vercel/blob';
import { guideSchema, validateEvidence, type Guide } from '../shared/schema';
import { library } from '../shared/library';

export class BlobGuideStore {
  async get(id: string): Promise<Guide | undefined> {
    const seed = library.find(g => g.id === id);
    if (seed) return seed;
    if (!/^[a-f0-9-]{36}$/.test(id)) return undefined;
    const blob = await get(`guides/${id}.json`, { access: 'private', useCache: false });
    if (!blob || blob.statusCode !== 200) return undefined;
    return guideSchema.parse(JSON.parse(await new Response(blob.stream).text()));
  }
  async all(): Promise<Guide[]> {
    const result = await list({ prefix: 'guides/', limit: 100 });
    const saved = await Promise.all(result.blobs.map(async blob => {
      const id = blob.pathname.slice('guides/'.length).replace(/\.json$/, '');
      try { return await this.get(id); } catch { return undefined; }
    }));
    return [...library, ...saved.filter((g): g is Guide => Boolean(g)).sort((a,b) => b.researchedAt.localeCompare(a.researchedAt))];
  }
  async save(guide: Guide): Promise<void> {
    guideSchema.parse(guide); validateEvidence(guide);
    if (!/^[a-f0-9-]{36}$/.test(guide.id)) throw new Error('Invalid generated guide ID.');
    await put(`guides/${guide.id}.json`, JSON.stringify(guide), { access: 'private', addRandomSuffix: false, contentType: 'application/json' });
  }
}
