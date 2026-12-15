import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const FIXTURE_PATH = path.join(__dirname, '../.fixture.json');

function fixture() {
  return JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));
}

test('config screen loads unencrypted YAML with syntax highlighting', async ({ page }) => {
  const { url } = fixture();
  await page.goto(url);
  await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });

  await page.locator('[data-nav="config"]').click();
  await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });

  const yamlInput = page.locator('#config-yaml-input');
  await expect(yamlInput).toBeVisible();
  await expect(yamlInput).toHaveValue(/rclone-web:/, { timeout: 5_000 });
  const loadedYaml = await yamlInput.inputValue();
  expect(loadedYaml).toContain('providers:');
  expect(loadedYaml).toContain('local:');
  expect(loadedYaml).toContain('E2E Copy');

  // Syntax highlighting markup is rendered inside #config-yaml-code
  const codeEl = page.locator('#config-yaml-code');
  await expect(codeEl.locator('.ym-key').first()).toBeVisible();
  expect(await codeEl.locator('.ym-key').count()).toBeGreaterThan(0);
  expect(await codeEl.locator('.ym-punct').count()).toBeGreaterThan(0);
  expect(await codeEl.locator('.ym-str').count()).toBeGreaterThan(0);
});

test('submitting invalid YAML shows an error and preserves saved config', async ({ page }) => {
  const { url } = fixture();
  await page.goto(url);
  await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });

  await page.locator('[data-nav="config"]').click();
  await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });

  const yamlInput = page.locator('#config-yaml-input');
  await expect(yamlInput).toHaveValue(/rclone-web:/, { timeout: 5_000 });

  // Submit unknown top-level key (strict YAML validation should reject it)
  await yamlInput.fill('unknown_top_level_key: true\n');
  await page.locator('#save-config-btn').click();

  await expect(page.locator('#config-error')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('#config-error')).not.toBeEmpty();
  await expect(page.locator('#config-reload-modal')).toBeHidden();

  // Also test malformed YAML syntax
  await yamlInput.fill('rclone-web:\n  jobs: [unclosed\n');
  await page.locator('#save-config-btn').click();

  await expect(page.locator('#config-error')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('#config-reload-modal')).toBeHidden();

  // Reload and confirm the previously saved config is still intact
  await page.reload();
  await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });
  await page.locator('[data-nav="config"]').click();
  await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });
  await expect(yamlInput).toHaveValue(/rclone-web:/, { timeout: 5_000 });
  await expect(yamlInput).toHaveValue(/E2E Copy/);
});

test('saving valid YAML opens reload modal and persists changes across reload', async ({ page }) => {
  const { url } = fixture();
  const tempProvider = 'e2e-yaml-prov';

  try {
    await page.goto(url);
    await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });

    await page.locator('[data-nav="config"]').click();
    await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });

    const yamlInput = page.locator('#config-yaml-input');
    await expect(yamlInput).toHaveValue(/rclone-web:/, { timeout: 5_000 });

    const originalYaml = await yamlInput.inputValue();
    const match = originalYaml.match(/^([ \t]*)local:\r?\n([ \t]*)type:\s*local/m);
    expect(match).not.toBeNull();
    const provIndent = match![1];
    const fieldIndent = match![2];
    const updatedYaml = originalYaml.replace(
      match![0],
      `${provIndent}${tempProvider}:\n${fieldIndent}type: local\n${match![0]}`,
    );

    await yamlInput.fill(updatedYaml);
    await page.locator('#save-config-btn').click();

    await expect(page.locator('#config-error')).toBeHidden();
    await expect(page.locator('#config-reload-modal')).toBeVisible({ timeout: 5_000 });

    // Confirm reload and verify the page reloads with the updated config persisted
    await Promise.all([
      page.waitForLoadState('load'),
      page.locator('#config-reload-confirm-btn').click(),
    ]);
    await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });

    await page.locator('[data-nav="config"]').click();
    await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });
    await expect(yamlInput).toHaveValue(new RegExp(`${tempProvider}:`), { timeout: 5_000 });

    // Also verify the new provider appears in the Providers screen
    await page.locator('[data-nav="providers"]').click();
    await expect(page.locator('#providers-grid').getByText(tempProvider)).toBeVisible({
      timeout: 5_000,
    });
  } finally {
    // Clean up the temporary provider atomically so other specs see the clean fixture
    await page.request.delete(`${url}/api/providers/${tempProvider}`).catch(() => {});
  }
});

test('View rclone.conf modal displays INI format and copies to clipboard', async ({ page }) => {
  const { url } = fixture();
  await page.goto(url);
  await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });

  await page.locator('[data-nav="config"]').click();
  await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });

  await page.locator('#view-rclone-ini-btn').click();

  const modal = page.locator('#rclone-ini-modal');
  const textarea = page.locator('#rclone-ini-textarea');
  await expect(modal).toBeVisible({ timeout: 5_000 });
  await expect(textarea).toHaveAttribute('readonly', '');
  await expect(textarea).toHaveValue(/\[local\]/, { timeout: 5_000 });
  await expect(textarea).toHaveValue(/type\s*=\s*local/);

  const copyBtn = page.locator('#rclone-ini-copy-btn');
  await copyBtn.click();
  await expect(copyBtn).toHaveText('Copied!', { timeout: 5_000 });

  // Close modal
  await page.locator('#rclone-ini-footer-close-btn').click();
  await expect(modal).toBeHidden();
});
