import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function assertCleanAxe(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations, `Axe violations on ${label}`).toEqual([]);
}

async function tabUntilFocused(page: Page, testMatch: () => Promise<boolean>, maxTabs = 60) {
  for (let i = 0; i < maxTabs; i += 1) {
    await page.keyboard.press('Tab');
    if (await testMatch()) {
      return;
    }
  }
  throw new Error('Target element was not reached via Tab navigation');
}

test.describe('MedBridge E2E: strict CSP, real-browser axe, keyboard flow, and offline fallback', () => {
  test('enforces strict nonce CSP without unsafe-inline and passes axe color-contrast across desktop/mobile light/dark', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const cspViolations: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    await page.addInitScript(() => {
      const records: string[] = [];
      (window as unknown as { __cspViolations?: string[] }).__cspViolations = records;
      window.addEventListener('securitypolicyviolation', (e) => {
        records.push(`${e.violatedDirective}: ${e.blockedURI || 'inline'}`);
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);

    const cspHeader = response?.headers()['content-security-policy'] ?? '';
    expect(cspHeader).not.toContain("'unsafe-inline'");
    expect(cspHeader).toContain("'nonce-");
    expect(cspHeader).toContain("'strict-dynamic'");

    const apiResponse = await page.request.get('/api/health');
    expect(apiResponse.status()).toBe(200);
    const apiCsp = apiResponse.headers()['content-security-policy'] ?? '';
    expect(apiCsp).toContain("default-src 'none'");
    expect(apiCsp).not.toContain("'unsafe-inline'");

    // Step 1: Light desktop & Light mobile axe audits (color-contrast included)
    await expect(
      page.getByRole('heading', { name: /1\. Drop Any Messy Medical Input/i }),
    ).toBeVisible();
    await assertCleanAxe(page, 'Intake Desktop Light');

    await page.setViewportSize({ width: 390, height: 844 });
    await assertCleanAxe(page, 'Intake Mobile Light');

    // Toggle Dark theme and check both mobile & desktop
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await assertCleanAxe(page, 'Intake Mobile Dark');

    await page.setViewportSize({ width: 1280, height: 800 });
    await assertCleanAxe(page, 'Intake Desktop Dark');

    // Complete user flow via keyboard Tab + Enter path
    await tabUntilFocused(page, () =>
      page.evaluate(
        () => document.activeElement?.textContent?.includes('ER Urgent: Blood Thinner') ?? false,
      ),
    );
    await page.keyboard.press('Enter');

    await tabUntilFocused(page, () =>
      page.evaluate(
        () => document.activeElement?.textContent?.includes('Structure & Extract Inputs') ?? false,
      ),
    );
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { name: /2\. Human Verification Gate/i })).toBeVisible({
      timeout: 15_000,
    });
    await assertCleanAxe(page, 'Verification Gate Desktop Dark');

    await page.getByRole('button', { name: /Switch to light theme/i }).click();
    await assertCleanAxe(page, 'Verification Gate Desktop Light');

    // Proceed via keyboard to Step 3 and verify programmatic focus movement onto results heading
    await tabUntilFocused(page, () =>
      page.evaluate(
        () =>
          document.activeElement?.textContent?.includes('Verify & Generate Action Plan') ?? false,
      ),
    );
    await page.keyboard.press('Enter');

    const actionsHeading = page.locator('#actions-heading');
    await expect(actionsHeading).toBeVisible({ timeout: 25_000 });
    await expect(actionsHeading).toBeFocused();
    await expect(actionsHeading).toContainText(/EMERGENCY/i);

    await assertCleanAxe(page, 'Action Plan Desktop Light');
    await page.setViewportSize({ width: 390, height: 844 });
    await assertCleanAxe(page, 'Action Plan Mobile Light');
    await page.getByRole('button', { name: /Switch to dark theme/i }).click();
    await assertCleanAxe(page, 'Action Plan Mobile Dark');

    // Follow-up refinement works in offline deterministic fallback mode
    await page.getByLabel(/Caregiver Follow-Up/i).fill('Should she skip tonight dose?');
    await page.getByRole('button', { name: /Ask Grounded Follow-Up/i }).click();
    await expect(page.getByText(/Guidance:/i)).toBeVisible({ timeout: 10_000 });

    const recordedCsp = await page.evaluate(
      () => (window as unknown as { __cspViolations?: string[] }).__cspViolations ?? [],
    );
    cspViolations.push(...recordedCsp);

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(cspViolations).toEqual([]);
  });
});
