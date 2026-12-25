import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { library } from '../../shared/library';

test('Workspace breadcrumb returns from a known guide to the library', async ({ page }) => {
  await page.goto('/guides/github');
  await expect(page.getByRole('heading', { name: 'GitHub', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Workspace', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { name: /Your next integration/ })).toBeVisible();
});

test('generated guide flow renders a fixture job honestly (no live model call)', async ({
  page,
}) => {
  const generated = {
    ...library[0],
    id: 'fixture-live',
    name: 'Fixture provider',
    origin: 'live',
    searchSuggestionsHtml: '<div>Google search suggestions</div>',
  };
  let done = false;
  await page.route('**/api/health', (route) =>
    route.fulfill({ json: { liveResearch: true, accessCodeRequired: false } }),
  );
  await page.route('**/api/guides', (route) =>
    route.fulfill({ json: done ? [...library, generated] : library }),
  );
  await page.route('**/api/research', (route) =>
    route.fulfill({ status: 202, json: { id: 'fixture-job' } }),
  );
  await page.route('**/api/research/fixture-job', (route) => {
    done = true;
    return route.fulfill({
      json: {
        id: 'fixture-job',
        status: 'complete',
        guideId: 'fixture-live',
        events: [
          { message: 'Fixture research, not a live API call.', at: new Date().toISOString() },
        ],
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Generate a guide', exact: true }).click();
  await page.getByRole('textbox', { name: 'App name or website' }).fill('Fixture provider');
  await page.getByRole('button', { name: 'Research & generate guide' }).click();
  await expect(page.getByRole('heading', { name: 'Fixture provider', exact: true })).toBeVisible();
  await expect(page.getByText('AI-researched · needs review', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/guides\/fixture-live/);
  await expect(page.getByTitle('Google Search suggestions', { exact: true })).toHaveAttribute(
    'sandbox',
    'allow-popups allow-popups-to-escape-sandbox',
  );
});

test('primary pages and research dialog pass automated accessibility checks', async ({ page }) => {
  for (const url of ['/', '/guides/gmail', '/how-it-works', '/evidence']) {
    await page.goto(url);
    await expect(page.locator('h1')).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(
      results.violations.map((v) => ({
        id: v.id,
        description: v.description,
        nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
      })),
    ).toEqual([]);
  }
  await page.goto('/');
  await page.getByRole('button', { name: 'Generate a guide', exact: true }).click();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    results.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
    })),
  ).toEqual([]);
});
test('library search, filters, and guide navigation work', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your next integration/ })).toBeVisible();
  await expect(page.locator('.guide-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Low complexity', exact: true }).click();
  await expect(page.locator('.guide-card')).toHaveCount(2);
  await page.getByRole('button', { name: 'All apps', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search guides' }).fill('Gmail');
  await expect(page.locator('.guide-card')).toHaveCount(1);
  await page.locator('.guide-card').click();
  await expect(page).toHaveURL(/guides\/gmail/);
  await expect(page.getByRole('heading', { name: 'Gmail', exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
});
test('checklist persists, sources navigate, and Markdown exports', async ({ page }) => {
  await page.goto('/guides/github');
  const checkbox = page.getByRole('button', {
    name: 'Complete: Choose OAuth App or GitHub App',
    exact: true,
  });
  await checkbox.click();
  await page.reload();
  await expect(
    page.getByRole('button', {
      name: 'Mark incomplete: Choose OAuth App or GitHub App',
      exact: true,
    }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('tab', { name: 'Blockers & handoffs' }).click();
  await expect(page.getByRole('heading', { name: 'When you get stuck' })).toBeVisible();
  await page.getByRole('tab', { name: 'Evidence', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Still uncertain' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Export guide' }).click();
  expect((await download).suggestedFilename()).toBe('oauth-github.md');
});
test('research dialog honestly reports missing credentials and can close', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Generate a guide', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByText('Live research needs a server API key.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Research & generate guide' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('unknown routes and no search results are recoverable', async ({ page }) => {
  await page.goto('/guides/does-not-exist');
  await expect(page.getByRole('heading', { name: 'Guide not found' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to library' }).click();
  await page.getByRole('textbox', { name: 'Search guides' }).fill('Nothing matches this');
  await expect(page.getByRole('heading', { name: 'No guides found' })).toBeVisible();
});
test('capture library and guide at desktop and mobile sizes', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.locator('.guide-card')).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy();
  await page.screenshot({
    path: `evidence/screenshots/library-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await page.goto('/guides/gmail');
  await expect(page.getByRole('heading', { name: 'Gmail', exact: true })).toBeVisible();
  await page.screenshot({
    path: `evidence/screenshots/guide-${testInfo.project.name}.png`,
    fullPage: true,
  });
});
