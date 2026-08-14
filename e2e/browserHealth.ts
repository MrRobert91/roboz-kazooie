import { expect, type Page } from '@playwright/test';

export class BrowserHealth {
  private readonly consoleErrors: string[] = [];
  private readonly pageErrors: string[] = [];
  private readonly requestFailures: string[] = [];
  private readonly localPaths = new Set<string>();

  constructor(page: Page) {
    page.on('console', (message) => {
      if (message.type() === 'error') {
        const location = message.location();
        this.consoleErrors.push(`${message.text()}${location.url ? ` (${location.url}:${location.lineNumber ?? 0})` : ''}`);
      }
    });
    page.on('pageerror', (error) => this.pageErrors.push(error.message));
    page.on('requestfailed', (request) => {
      const url = new URL(request.url());
      this.requestFailures.push(`${request.resourceType()} ${request.method()} ${url.href}: ${request.failure()?.errorText ?? 'failed'}`);
    });
    page.on('response', (response) => {
      const url = new URL(response.url());
      if (isLocal(url)) this.localPaths.add(url.pathname);
      if (response.status() >= 400) this.requestFailures.push(`${response.request().resourceType()} ${response.status()} ${url.href}`);
    });
  }

  assertHealthy(requiredPaths: readonly string[], requiredPatterns: readonly RegExp[] = []): void {
    expect(this.consoleErrors, 'browser console errors').toEqual([]);
    expect(this.pageErrors, 'uncaught page errors').toEqual([]);
    expect(this.requestFailures, 'failed browser requests').toEqual([]);
    for (const path of requiredPaths) expect(this.localPaths, `local response for ${path}`).toContain(path);
    for (const pattern of requiredPatterns) {
      expect([...this.localPaths].some((path) => pattern.test(path)), `local response matching ${pattern}`).toBe(true);
    }
  }
}

function isLocal(url: URL): boolean {
  return url.hostname === '127.0.0.1' || url.hostname === 'localhost';
}
