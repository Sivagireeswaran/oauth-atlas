import { test } from 'node:test';
import assert from 'node:assert/strict';
import { visibleGuides } from '../shared/guide-list';
import { library } from '../shared/library';

test('library shows the latest generated guide per app and scenario but preserves distinct scenarios', () => {
  const old = { ...library[0], id: 'old', name: 'Wellfound', origin: 'live' as const, scenario: 'Public SaaS', researchedAt: '2026-12-23' };
  const current = { ...old, id: 'current', researchedAt: '2026-12-25' };
  const internal = { ...old, id: 'internal', scenario: 'Internal team' };
  const shown = visibleGuides([...library, old, current, internal]);
  assert.equal(shown.length, library.length + 2);
  assert.ok(shown.some((g) => g.id === 'current'));
  assert.ok(shown.some((g) => g.id === 'internal'));
  assert.ok(!shown.some((g) => g.id === 'old'));
});
