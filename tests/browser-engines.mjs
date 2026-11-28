import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

const modulePath = process.env.MEETRIX_PLAYWRIGHT_MODULE;
const playwright = await import(modulePath ? pathToFileURL(modulePath).href : 'playwright');
const base = process.env.MEETRIX_QA_URL ?? 'http://localhost:3000';

for (const name of ['firefox', 'webkit']) {
  test(name + ' public motion and responsive controls', { timeout: 60_000 }, async () => {
    const browser = await playwright[name].launch({ timeout: 15_000 });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      page.setDefaultTimeout(10_000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(base);
      await page.locator('.hero-atmosphere[data-visible="true"]').waitFor();
      assert.equal(await page.locator('.feature-graphic').count(), 6);
      await page.getByRole('button', { name: /Who is assigned/ }).click();
      await page.getByRole('heading', { name: 'Sarah Chen: Slack SLA Escalation Webhooks', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Meeting 3', exact: true }).click();
      await page.getByText('100% VERIFIED CLOSED', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Speaker 1', exact: true }).click();
      await page.locator('.motion-waveform').waitFor();
      await page.getByRole('button', { name: 'Create Account', exact: true }).first().click();
      assert.equal(await page.locator('.motion-auth-tabs').getAttribute('data-mode'), 'signup');
      for (const width of [1920, 1440, 1024, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'overflow at ' + width);
      }
      await page.locator('nav details summary').click();
      await page.locator('nav details a[href="#demo"]').click();
      assert.equal(new URL(page.url()).hash, '#demo');
      assert.equal(await page.locator('nav details').getAttribute('open'), null);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.equal(await page.locator('.hero-aurora').evaluate(node => getComputedStyle(node).animationName), 'none');
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}
