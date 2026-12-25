import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { library } from '../shared/library';

// These probes only read fixed public documentation/portal entry URLs. No credentials or forms.
const urls = [...new Set(library.flatMap((g) => g.sources.map((s) => s.url)))];
const probes = [
  { provider: 'GitHub', url: 'https://github.com/settings/applications/new' },
  { provider: 'Slack', url: 'https://api.slack.com/apps' },
  { provider: 'Google', url: 'https://console.cloud.google.com/' },
  { provider: 'Notion', url: 'https://app.notion.com/profile/integrations' },
];
async function inspect(url: string) {
  try {
    const response = await fetch(url, {
      signal: AbortSignal.timeout(25000),
      headers: { 'User-Agent': 'OAuthAtlas-EvidenceCheck/0.1' },
    });
    const html = await response.text();
    const title =
      html
        .match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
        ?.replace(/\s+/g, ' ')
        .slice(0, 200) || '';
    return {
      url,
      status: response.status,
      finalUrl: response.url,
      title,
      bytes: Buffer.byteLength(html),
      sha256: createHash('sha256').update(html).digest('hex'),
      checkedAt: new Date().toISOString(),
      result: response.ok
        ? 'Public response retrieved; content not automatically fact-checked.'
        : 'Public request failed; no authenticated setup attempted.',
    };
  } catch (error) {
    return {
      url,
      checkedAt: new Date().toISOString(),
      result: 'Fetch failed',
      error: error instanceof Error ? error.message : 'Unknown network error',
    };
  }
}
const results = [];
for (let offset = 0; offset < urls.length; offset += 4)
  results.push(...(await Promise.all(urls.slice(offset, offset + 4).map(inspect))));
const setupEntries = [];
for (const p of probes)
  setupEntries.push({
    provider: p.provider,
    ...(await inspect(p.url)),
    boundary:
      'Unauthenticated HTTP entry-point probe only. No browser interaction, registration, consent, token exchange, or approval.',
  });
await mkdir('evidence', { recursive: true });
await writeFile(
  'evidence/source-checks.json',
  JSON.stringify(
    {
      runAt: new Date().toISOString(),
      method:
        'Public HTTP GET with redirects, without cookies or credentials. Response availability is not claim verification.',
      sources: results,
      setupEntries,
    },
    null,
    2,
  ),
);
console.log(
  `Recorded ${results.length} source probes and ${setupEntries.length} portal entry probes in evidence/source-checks.json.`,
);
console.log(
  JSON.stringify(
    {
      sourceResponses: results.map((r) => ({
        url: r.url,
        status: 'status' in r ? r.status : 'failed',
      })),
      portalResponses: setupEntries.map((r) => ({
        provider: r.provider,
        status: 'status' in r ? r.status : 'failed',
        finalUrl: 'finalUrl' in r ? r.finalUrl : undefined,
      })),
    },
    null,
    2,
  ),
);
