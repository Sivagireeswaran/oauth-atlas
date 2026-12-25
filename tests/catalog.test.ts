import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyManagedCatalog, managedCatalogMatch } from '../server/catalog';
import { library } from '../shared/library';

const fixture = '## Composio-managed OAuth available (2)\n| [Figma](/toolkits/figma.md) | `FIGMA` |\n| [GitHub](/toolkits/github.md) | `GITHUB` |\n## Other\n| [Example](/example) | `EXAMPLE` |';
test('catalog matches only exact provider identity in managed section', () => {
  assert.deepEqual(managedCatalogMatch(fixture, 'Figma', 'https://www.figma.com'), {name:'Figma',slug:'FIGMA'});
  assert.equal(managedCatalogMatch(fixture, 'Figma', 'https://github.com'), null);
  assert.equal(managedCatalogMatch(fixture, 'Example', 'Example'), null);
  assert.equal(managedCatalogMatch('', 'Figma', 'Figma'), null);
});
test('catalog overrides model guesses and preserves uncertainty when no exact match', () => {
  const content=structuredClone(library[0]);
  applyManagedCatalog(content, null); assert.equal(content.managed.evidence,'unverified');
  applyManagedCatalog(content, {name:'Figma',slug:'FIGMA'});
  assert.equal(content.managed.evidence,'documented');
  assert.match(content.managed.text,/specific OAuth method/);
  assert.ok(content.sources.some(s=>s.id==='composio-managed-catalog'));
});
