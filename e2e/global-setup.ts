import { execSync, spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import {
  bucketRemote,
  dstRemote,
  isMotoReachable,
  rclone,
  s3Config,
  srcRemote,
} from './s3';

const REPO_ROOT = path.resolve(__dirname, '..');
export const FIXTURE_PATH = path.join(__dirname, '.fixture.json');

export default async function globalSetup(): Promise<void> {
  const s3 = s3Config();
  const motoReady = await isMotoReachable(s3.endpoint);
  if (motoReady) {
    console.log(`[e2e] Moto S3 detected at ${s3.endpoint}`);
  } else {
    console.log(
      `[e2e] Moto S3 not running at ${s3.endpoint} — S3 test will be skipped (run: docker compose -f e2e/docker-compose.yml up -d)`,
    );
  }

  // Build the server binary (cached by Go's build cache on subsequent runs)
  console.log('[e2e] Building server binary...');
  execSync('go build -o e2e/.server .', { cwd: REPO_ROOT, stdio: 'inherit' });

  // Create test config + fixture dirs via Go helper.
  // Build to a fixed binary instead of `go run`: on Windows the `go run` temp
  // exe is named after its dir (testsetup.exe), and the UAC installer-detection
  // heuristic auto-elevates any exe whose name contains "setup", which fails.
  console.log('[e2e] Creating test fixtures...');
  const fixtureBin = path.join('e2e', '.fixtures' + (process.platform === 'win32' ? '.exe' : ''));
  execSync(`go build -o ${fixtureBin} ./e2e/testsetup`, { cwd: REPO_ROOT, stdio: 'inherit' });

  const fixtureEnv: NodeJS.ProcessEnv = { ...process.env };
  if (motoReady) {
    fixtureEnv.RCLONEWEB_E2E_S3_ENDPOINT = s3.endpoint;
    fixtureEnv.RCLONEWEB_E2E_S3_BUCKET = s3.bucket;
    fixtureEnv.RCLONEWEB_E2E_S3_PREFIX = s3.prefix;
    fixtureEnv.RCLONEWEB_E2E_S3_ACCESS_KEY = s3.accessKeyId;
    fixtureEnv.RCLONEWEB_E2E_S3_SECRET_KEY = s3.secretAccessKey;
    fixtureEnv.RCLONEWEB_E2E_S3_REGION = s3.region;
  } else {
    delete fixtureEnv.RCLONEWEB_E2E_S3_ENDPOINT;
  }

  const setupOut = execSync(path.join(REPO_ROOT, fixtureBin), {
    cwd: REPO_ROOT,
    env: fixtureEnv,
  })
    .toString()
    .trim();
  const fixture = JSON.parse(setupOut);

  // If Moto is running, prepare the bucket BEFORE starting the server so a
  // seed failure can't leak a running server: ensure the bucket exists, purge
  // both prefixes for a clean slate, then seed the source with the local
  // fixtures. The S3 spec then runs "E2E S3 Copy" and verifies the destination.
  if (fixture.s3Enabled) {
    console.log(`[e2e] S3 src:   ${srcRemote(s3)}`);
    console.log(`[e2e] S3 dst:   ${dstRemote(s3)}`);
    rclone(s3, ['mkdir', bucketRemote(s3)]);
    rclone(s3, ['purge', srcRemote(s3)], { allowFail: true });
    rclone(s3, ['purge', dstRemote(s3)], { allowFail: true });
    rclone(s3, ['copy', fixture.srcDir, srcRemote(s3)]);
  }

  // Start the server in key-file mode (no lock screen, no auth required)
  const serverBin = path.join(REPO_ROOT, 'e2e', '.server');
  const server = spawn(serverBin, [
    '--config', fixture.configPath,
    '--key-file', fixture.passphrasePath,
    '--port', '0',
    '--bind', '127.0.0.1',
  ]);

  const url = await new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('Server did not start within 30s')),
      30_000,
    );
    server.stdout.on('data', (data: Buffer) => {
      const match = data.toString().match(/listening on (http:\/\/\S+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    });
    server.stderr.on('data', (data: Buffer) => {
      process.stderr.write('[server] ' + data.toString());
    });
    server.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });

  console.log(`[e2e] Server: ${url}`);
  console.log(`[e2e] Src:    ${fixture.srcDir}`);
  console.log(`[e2e] Dst:    ${fixture.dstDir}`);

  fs.writeFileSync(FIXTURE_PATH, JSON.stringify(
    { ...fixture, url, serverPid: server.pid },
    null, 2,
  ));
}
