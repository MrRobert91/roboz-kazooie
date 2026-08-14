import { expect, test, type Page } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import type { RobozQaSnapshot } from '../src/qa/qualityProbe';
import { BrowserHealth } from './browserHealth';

const requiredLocalPaths = ['/', '/key-art.png'];
const requiredBuiltAssets = [/^\/assets\/index-.*\.js$/, /^\/assets\/index-.*\.css$/];
const functionalUrl = '/?qa=1&quality=low';

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
});

test('title starts a healthy playable session with QA telemetry', async ({ page }, testInfo) => {
  const health = new BrowserHealth(page);
  await page.goto(functionalUrl);

  await expect(page.getByRole('heading', { name: /Roboz Kazooie/i })).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Begin adventure' }).click();

  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('playing');
  await expect.poll(async () => (await qaSnapshot(page)).grounded).toBe(true);
  await page.evaluate(() => window.__ROBOZ_QA__?.resetFrameMetrics());
  await page.waitForTimeout(2_000);
  const snapshot = await qaSnapshot(page);
  expect(snapshot.frameTimes.sampleCount).toBeGreaterThan(2);
  expect(snapshot.frameTimes.averageMs).toBeGreaterThan(0);
  expect(snapshot.frameTimes.p95Ms).toBeGreaterThan(0);
  expect(snapshot.frameTimes.onePercentLowFps).toBeGreaterThan(0);
  expect(snapshot.renderer.calls).toBeGreaterThan(0);
  expect(snapshot.renderer.triangles).toBeGreaterThan(0);
  expect(snapshot.available).toBe(7);
  await writeFile(testInfo.outputPath('qa-performance-snapshot.json'), JSON.stringify({
    source: testInfo.config.metadata,
    command: 'npm.cmd run test:e2e',
    viewport: testInfo.project.use.viewport ?? { width: 1280, height: 720 },
    frameTimes: snapshot.frameTimes,
    renderer: snapshot.renderer,
  }, null, 2));
  health.assertHealthy(requiredLocalPaths, requiredBuiltAssets);
});

test('pause and resume expose coherent runtime state', async ({ page }) => {
  const health = new BrowserHealth(page);
  await page.goto(functionalUrl);
  await page.getByRole('button', { name: 'Begin adventure' }).click();
  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('playing');

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('paused');

  const resume = page.getByRole('button', { name: 'Resume' });
  await expect(resume).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeHidden();
  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('playing');
  health.assertHealthy(requiredLocalPaths, requiredBuiltAssets);
});

test('window blur clears movement input instead of leaving a stale key held', async ({ page }) => {
  const health = new BrowserHealth(page);
  await page.goto(functionalUrl);
  await page.getByRole('button', { name: 'Begin adventure' }).click();
  await expect.poll(async () => (await qaSnapshot(page)).grounded).toBe(true);

  await page.keyboard.down('w');
  const start = (await qaSnapshot(page)).playerPosition;
  await expect.poll(async () => planarDistance(start, (await qaSnapshot(page)).playerPosition)).toBeGreaterThan(0.2);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.waitForTimeout(350);
  const settled = (await qaSnapshot(page)).playerPosition;
  await page.waitForTimeout(250);
  const after = (await qaSnapshot(page)).playerPosition;
  await page.keyboard.up('w');

  expect(planarDistance(settled, after)).toBeLessThan(0.03);
  health.assertHealthy(requiredLocalPaths, requiredBuiltAssets);
});

test('title and pause controls cannot queue gameplay actions', async ({ page }) => {
  const health = new BrowserHealth(page);
  await page.goto(functionalUrl);

  const start = page.getByRole('button', { name: 'Begin adventure' });
  await start.focus();
  await page.keyboard.press('Space');
  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('playing');
  await expect.poll(async () => (await qaSnapshot(page)).grounded).toBe(true);

  await page.keyboard.press('Escape');
  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('paused');
  await page.keyboard.press('f');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('playing');
  await page.waitForTimeout(100);

  const velocity = (await qaSnapshot(page)).playerVelocity;
  expect(Math.hypot(velocity[0], velocity[2])).toBeLessThan(0.2);
  health.assertHealthy(requiredLocalPaths, requiredBuiltAssets);
});

test('QA lifecycle route covers checkpoint, damage, victory, and restart', async ({ page }) => {
  test.setTimeout(60_000);
  const health = new BrowserHealth(page);
  await page.goto(functionalUrl);
  await page.getByRole('button', { name: 'Begin adventure' }).click();
  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('playing');

  const checkpoint = await page.evaluate(() => {
    if (!window.__ROBOZ_QA__) throw new Error('QA API was not installed.');
    window.__ROBOZ_QA__.activateCheckpoint();
    return window.__ROBOZ_QA__.snapshot().playerPosition;
  });
  await page.evaluate(() => window.__ROBOZ_QA__?.triggerDamage());
  const repaired = (await qaSnapshot(page)).playerPosition;
  expect(planarDistance(checkpoint, repaired)).toBeLessThan(0.1);

  await page.evaluate(() => window.__ROBOZ_QA__?.triggerVictory());
  await expect.poll(async () => (await qaSnapshot(page)).state).toBe('victory');
  const restart = page.getByRole('button', { name: 'Play again' });
  await expect(restart).toBeVisible();
  await restart.focus();
  await Promise.all([
    page.waitForEvent('load'),
    page.keyboard.press('Enter'),
  ]);
  await expect(page.getByRole('heading', { name: /Roboz Kazooie/i })).toBeVisible();
  expect((await qaSnapshot(page)).state).toBe('title');
  health.assertHealthy(requiredLocalPaths, requiredBuiltAssets);
});

test('QA API is absent unless the opt-in query is present', async ({ page }) => {
  const health = new BrowserHealth(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Roboz Kazooie/i })).toBeVisible();
  expect(await page.evaluate(() => window.__ROBOZ_QA__)).toBeUndefined();
  health.assertHealthy(requiredLocalPaths, requiredBuiltAssets);
});

async function qaSnapshot(page: Page): Promise<RobozQaSnapshot> {
  return page.evaluate(() => {
    if (!window.__ROBOZ_QA__) throw new Error('QA API was not installed.');
    return window.__ROBOZ_QA__.snapshot();
  });
}

function planarDistance(left: readonly number[], right: readonly number[]): number {
  return Math.hypot((right[0] ?? 0) - (left[0] ?? 0), (right[2] ?? 0) - (left[2] ?? 0));
}
