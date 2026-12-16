import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

const FIXTURE_PATH = path.join(__dirname, '../.fixture.json');

function fixture() {
  return JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));
}

async function getEditorText(page: Page): Promise<string> {
  return page.locator('#config-yaml-editor .cm-content').evaluate((el) => {
    const lines = Array.from(el.querySelectorAll('.cm-line')).map((l) => l.textContent ?? '');
    return lines.join('\n');
  });
}

async function setEditorText(page: Page, text: string): Promise<void> {
  const content = page.locator('#config-yaml-editor .cm-content');
  await content.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('Backspace');
  await page.keyboard.insertText(text);
}

test('config screen loads unencrypted YAML with syntax highlighting and node folding', async ({ page }) => {
  const { url } = fixture();
  await page.goto(url);
  await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });

  await page.locator('[data-nav="config"]').click();
  await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });

  const cmContent = page.locator('#config-yaml-editor .cm-content');
  await expect(cmContent).toBeVisible();
  await expect(cmContent).toContainText('rclone-web:', { timeout: 5_000 });

  const loadedYaml = await getEditorText(page);
  expect(loadedYaml).toContain('providers:');
  expect(loadedYaml).toContain('local:');
  expect(loadedYaml).toContain('E2E Copy');

  // CodeMirror syntax highlighting spans are rendered inside .cm-content
  expect(await cmContent.locator('span').count()).toBeGreaterThan(0);

  // Fold gutter allows collapsing and unfolding YAML nodes
  const foldToggle = page.locator('#config-yaml-editor .cm-foldGutter span[title="Fold line"] >> visible=true').first();
  await expect(foldToggle).toBeVisible({ timeout: 5_000 });

  const linesBefore = await page.locator('#config-yaml-editor .cm-line').count();
  await foldToggle.click();

  await expect(page.locator('#config-yaml-editor .cm-foldPlaceholder').first()).toBeVisible({ timeout: 5_000 });
  const linesAfterFold = await page.locator('#config-yaml-editor .cm-line').count();
  expect(linesAfterFold).toBeLessThan(linesBefore);

  // Unfold restores the collapsed lines
  const unfoldToggle = page.locator('#config-yaml-editor .cm-foldGutter span[title="Unfold line"] >> visible=true').first();
  await expect(unfoldToggle).toBeVisible({ timeout: 5_000 });
  await unfoldToggle.click();
  await expect(page.locator('#config-yaml-editor .cm-foldPlaceholder')).toHaveCount(0);
});

test('submitting invalid YAML shows an error and preserves saved config', async ({ page }) => {
  const { url } = fixture();
  await page.goto(url);
  await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });

  await page.locator('[data-nav="config"]').click();
  await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });

  const cmContent = page.locator('#config-yaml-editor .cm-content');
  await expect(cmContent).toContainText('rclone-web:', { timeout: 5_000 });

  // Submit unknown top-level key (strict YAML validation should reject it)
  await setEditorText(page, 'unknown_top_level_key: true\n');
  await page.locator('#save-config-btn').click();

  await expect(page.locator('#config-error')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('#config-error')).not.toBeEmpty();
  await expect(page.locator('#config-reload-modal')).toBeHidden();

  // Also test malformed YAML syntax
  await setEditorText(page, 'rclone-web:\n  jobs: [unclosed\n');
  await page.locator('#save-config-btn').click();

  await expect(page.locator('#config-error')).toBeVisible({ timeout: 5_000 });
  await expect(page.locator('#config-reload-modal')).toBeHidden();

  // Reload and confirm the previously saved config is still intact
  await page.reload();
  await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });
  await page.locator('[data-nav="config"]').click();
  await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });
  await expect(cmContent).toContainText('rclone-web:', { timeout: 5_000 });
  await expect(cmContent).toContainText('E2E Copy');
});

test('saving valid YAML opens reload modal and persists changes across reload', async ({ page }) => {
  const { url } = fixture();
  const tempProvider = 'e2e-yaml-prov';

  try {
    await page.goto(url);
    await expect(page.locator('#app')).toBeVisible({ timeout: 10_000 });

    await page.locator('[data-nav="config"]').click();
    await expect(page.locator('[data-screen="config"]')).toBeVisible({ timeout: 5_000 });

    const cmContent = page.locator('#config-yaml-editor .cm-content');
    await expect(cmContent).toContainText('rclone-web:', { timeout: 5_000 });

    const originalYaml = await getEditorText(page);
    const match = originalYaml.match(/^([ \t]*)local:\r?\n([ \t]*)type:\s*local/m);
    expect(match).not.toBeNull();
    const provIndent = match![1];
    const fieldIndent = match![2];
    const updatedYaml = originalYaml.replace(
      match![0],
      `${provIndent}${tempProvider}:\n${fieldIndent}type: local\n${match![0]}`,
    );

    await setEditorText(page, updatedYaml);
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
    await expect(cmContent).toContainText(`${tempProvider}:`, { timeout: 5_000 });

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

test('View as rclone.conf modal displays INI format and copies to clipboard', async ({ page }) => {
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
