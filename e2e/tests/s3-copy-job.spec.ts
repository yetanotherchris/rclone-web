import { test, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { dstRemote, rclone, s3Config } from '../s3';

const FIXTURE_PATH = path.join(__dirname, '../.fixture.json');

function fixture() {
  return JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));
}

// Opt-in: skipped at runtime unless Moto S3 is running (e.g. via
// `docker compose -f e2e/docker-compose.yml up -d`), in which case global-setup
// added the "E2E S3 Copy" job and seeded the source prefix.
// The skip is decided inside the test (not at module load) because Playwright
// imports spec files during collection, before global-setup writes the fixture.
test('Moto S3: copy job populates the destination prefix', async ({
  page,
}) => {
  const { url, s3Enabled, s3JobId, s3JobName } = fixture();
  test.skip(!s3Enabled, 'start Moto with `docker compose -f e2e/docker-compose.yml up -d` to enable');

  await page.goto(url);

  // Run the S3 job specifically, keyed by job id.
  await expect(page.getByText(s3JobName)).toBeVisible({ timeout: 10_000 });
  await page
    .locator(`.run-btn[data-job-id="${s3JobId}"][data-dry="false"]`)
    .click();

  await expect(page.locator('#run-status-badge')).toHaveText('success · exit 0', {
    timeout: 60_000,
  });

  // Verify the destination prefix now lists the seeded files.
  const s3 = s3Config();
  await expect
    .poll(
      () =>
        rclone(s3, ['lsf', dstRemote(s3)])
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
      { timeout: 15_000, intervals: [500, 1000, 2000] },
    )
    .toEqual(expect.arrayContaining(['hello.txt', 'world.txt']));
});
