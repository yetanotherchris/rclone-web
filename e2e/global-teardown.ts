import * as fs from 'fs';
import * as path from 'path';
import { dstRemote, rclone, s3Config, srcRemote } from './s3';

const FIXTURE_PATH = path.join(__dirname, '.fixture.json');

export default async function globalTeardown(): Promise<void> {
  if (!fs.existsSync(FIXTURE_PATH)) return;

  const fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf-8'));

  // Clean up the S3 test prefixes so nothing is left in Moto.
  if (fixture.s3Enabled) {
    const s3 = s3Config();
    rclone(s3, ['purge', srcRemote(s3)], { allowFail: true });
    rclone(s3, ['purge', dstRemote(s3)], { allowFail: true });
    console.log('[e2e] Purged S3 test prefixes');
  }

  if (fixture.serverPid) {
    try {
      process.kill(fixture.serverPid, 'SIGTERM');
      console.log(`[e2e] Stopped server (pid ${fixture.serverPid})`);
    } catch {
      // process already gone
    }
  }

  if (fixture.tmpDir && fs.existsSync(fixture.tmpDir)) {
    fs.rmSync(fixture.tmpDir, { recursive: true, force: true });
    console.log(`[e2e] Removed ${fixture.tmpDir}`);
  }

  fs.unlinkSync(FIXTURE_PATH);
}
