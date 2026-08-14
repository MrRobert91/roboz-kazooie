import { defineConfig } from '@playwright/test';
import { execFileSync } from 'node:child_process';

const port = 4317;
const gitSha = readGit(['rev-parse', 'HEAD']);
const gitStatus = readGit(['status', '--porcelain']);

export default defineConfig({
  testDir: './e2e',
  outputDir: 'test-results/playwright',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: 1,
  metadata: {
    gitSha,
    gitDirty: gitStatus.length > 0,
  },
  reporter: [
    ['line'],
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    browserName: 'chromium',
    colorScheme: 'dark',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  webServer: {
    command: `npm run preview -- --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});

function readGit(argumentsList: string[]): string {
  try {
    return execFileSync('git', argumentsList, { encoding: 'utf8' }).trim();
  } catch {
    return 'unavailable';
  }
}
