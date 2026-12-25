import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { guideSchema, validateEvidence, type Guide } from '../shared/schema';
import { library } from '../shared/library';

export class GuideStore {
  constructor(private directory: string) {}
  async all(): Promise<Guide[]> {
    await mkdir(this.directory, { recursive: true });
    const files = (await readdir(this.directory)).filter((f) => /^[a-z0-9-]+\.json$/.test(f));
    const saved = await Promise.all(
      files.map(async (file) => {
        try {
          return guideSchema.parse(
            JSON.parse(await readFile(path.join(this.directory, file), 'utf8')),
          );
        } catch {
          console.warn(`Skipping invalid guide file: ${file}`);
          return null;
        }
      }),
    );
    return [...library, ...saved.filter((g): g is Guide => g !== null)].sort((a, b) =>
      a.origin === b.origin
        ? b.researchedAt.localeCompare(a.researchedAt)
        : a.origin === 'library'
          ? -1
          : 1,
    );
  }
  async get(id: string) {
    return (await this.all()).find((g) => g.id === id);
  }
  async save(guide: Guide) {
    guideSchema.parse(guide);
    validateEvidence(guide);
    if (!/^[a-z0-9-]+$/.test(guide.id) || library.some((g) => g.id === guide.id))
      throw new Error('Invalid generated guide ID.');
    await mkdir(this.directory, { recursive: true });
    const destination = path.join(this.directory, `${guide.id}.json`);
    const temporary = `${destination}.${crypto.randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify(guide, null, 2), { encoding: 'utf8', mode: 0o600 });
    await rename(temporary, destination);
  }
}
