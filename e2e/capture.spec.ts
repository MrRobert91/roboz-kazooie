import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { BrowserHealth } from './browserHealth';

for (const viewport of [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
]) {
  test(`@capture responsive quality captures at ${viewport.width}x${viewport.height}`, async ({ browser, page }, testInfo) => {
    test.setTimeout(120_000);
    const health = new BrowserHealth(page);
    await page.setViewportSize(viewport);
    await page.goto('/?qa=1');
    await expect(page.getByRole('heading', { name: /Roboz Kazooie/i })).toBeVisible();
    await expect.poll(async () => page.evaluate(() => {
      const url = new URL('/key-art.png', window.location.href).href;
      return performance.getEntriesByName(url).some((entry) => entry.duration > 0);
    })).toBe(true);
    const titlePath = testInfo.outputPath(`title-${viewport.width}x${viewport.height}.png`);
    await page.screenshot({ path: titlePath, animations: 'disabled' });

    await page.getByRole('button', { name: 'Begin adventure' }).click();
    await expect.poll(
      async () => page.evaluate(() => window.__ROBOZ_QA__?.snapshot().grounded),
      { timeout: 30_000 },
    ).toBe(true);
    await page.waitForTimeout(1_000);
    await page.evaluate(() => window.__ROBOZ_QA__?.freeze());
    const gameplayPath = testInfo.outputPath(`gameplay-${viewport.width}x${viewport.height}.png`);
    await page.screenshot({ path: gameplayPath, animations: 'disabled' });

    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
    const resume = page.getByRole('button', { name: 'Resume' });
    await expect(resume).toBeFocused();
    const pausePath = testInfo.outputPath(`pause-${viewport.width}x${viewport.height}.png`);
    await page.screenshot({ path: pausePath, animations: 'disabled' });

    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Paused' })).toBeHidden();
    await expect.poll(async () => page.evaluate(() => window.__ROBOZ_QA__?.snapshot().state)).toBe('playing');
    const resumedPath = testInfo.outputPath(`resumed-${viewport.width}x${viewport.height}.png`);
    await page.screenshot({ path: resumedPath, animations: 'disabled' });
    health.assertHealthy(['/', '/key-art.png'], [/^\/assets\/index-.*\.js$/, /^\/assets\/index-.*\.css$/]);

    const evidencePaths = [titlePath, gameplayPath, pausePath, resumedPath];
    await writeFile(testInfo.outputPath('capture-manifest.json'), JSON.stringify({
      source: {
        gitSha: testInfo.config.metadata.gitSha,
        gitDirty: testInfo.config.metadata.gitDirty,
      },
      command: 'npm.cmd run capture:e2e',
      browser: {
        name: testInfo.project.use.browserName,
        version: browser.version(),
      },
      viewport,
      files: await Promise.all(evidencePaths.map(async (path) => ({
        name: path.split(/[\\/]/).pop(),
        sha256: createHash('sha256').update(await readFile(path)).digest('hex'),
      }))),
    }, null, 2));
  });
}
