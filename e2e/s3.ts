// Shared helpers for the opt-in Moto S3 bucket-to-bucket e2e test.
//
// Start Moto before running e2e tests:
//   docker compose -f e2e/docker-compose.yml up -d
//
// Global setup probes the Moto endpoint (default http://127.0.0.1:5000,
// overridable with RCLONEWEB_E2E_S3_ENDPOINT). When Moto is reachable, the
// test harness configures an rclone "s3" provider pointing at Moto, creates
// the test bucket, seeds the source prefix, and enables the S3 spec. When
// Moto is not running, the S3 spec is skipped automatically.
import { execFileSync } from 'child_process';

export const DEFAULT_S3_ENDPOINT = 'http://127.0.0.1:5000';
export const DEFAULT_S3_BUCKET = 'rclone-web-e2e';
export const DEFAULT_S3_PREFIX = 'e2e';
export const DEFAULT_S3_ACCESS_KEY = 'testing';
export const DEFAULT_S3_SECRET_KEY = 'testing';
export const DEFAULT_S3_REGION = 'us-east-1';

export interface S3Config {
  endpoint: string;
  bucket: string;
  prefix: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
}

export function s3Config(): S3Config {
  return {
    endpoint: process.env.RCLONEWEB_E2E_S3_ENDPOINT || DEFAULT_S3_ENDPOINT,
    bucket: process.env.RCLONEWEB_E2E_S3_BUCKET || DEFAULT_S3_BUCKET,
    prefix: process.env.RCLONEWEB_E2E_S3_PREFIX || DEFAULT_S3_PREFIX,
    accessKeyId: process.env.RCLONEWEB_E2E_S3_ACCESS_KEY || DEFAULT_S3_ACCESS_KEY,
    secretAccessKey: process.env.RCLONEWEB_E2E_S3_SECRET_KEY || DEFAULT_S3_SECRET_KEY,
    region: process.env.RCLONEWEB_E2E_S3_REGION || DEFAULT_S3_REGION,
  };
}

// isMotoReachable checks whether a Moto server is listening at the configured
// endpoint. Uses a short timeout so local-only runs aren't slowed down.
export async function isMotoReachable(endpoint: string): Promise<boolean> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(`${endpoint.replace(/\/+$/, '')}/moto-api/`, {
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

// rcloneEnv builds the env for invoking rclone directly (bucket create/seed/
// verify/cleanup), mirroring the RCLONE_CONFIG_S3_* vars the server generates.
export function rcloneEnv(s3: S3Config): NodeJS.ProcessEnv {
  return {
    ...process.env,
    RCLONE_CONFIG_S3_TYPE: 's3',
    RCLONE_CONFIG_S3_PROVIDER: 'Other',
    RCLONE_CONFIG_S3_ENDPOINT: s3.endpoint,
    RCLONE_CONFIG_S3_REGION: s3.region,
    RCLONE_CONFIG_S3_ACCESS_KEY_ID: s3.accessKeyId,
    RCLONE_CONFIG_S3_SECRET_ACCESS_KEY: s3.secretAccessKey,
    RCLONE_CONFIG_S3_FORCE_PATH_STYLE: 'true',
  };
}

export function bucketRemote(s3: S3Config): string {
  return `s3:${s3.bucket}`;
}

export function srcRemote(s3: S3Config): string {
  return `s3:${s3.bucket}/${s3.prefix}/src`;
}

export function dstRemote(s3: S3Config): string {
  return `s3:${s3.bucket}/${s3.prefix}/dst`;
}

// rclone runs the rclone binary with S3 env. Throws on non-zero exit unless
// allowFail is set (used for purge of possibly-absent paths).
export function rclone(
  s3: S3Config,
  args: string[],
  opts: { allowFail?: boolean } = {},
): string {
  const bin = process.env.RCLONEWEB_E2E_RCLONE || 'rclone';
  try {
    return execFileSync(bin, args, {
      env: rcloneEnv(s3),
      encoding: 'utf-8',
    });
  } catch (err) {
    if (opts.allowFail) return '';
    throw err;
  }
}
