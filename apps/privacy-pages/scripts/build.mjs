import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(__dirname, '..');
const repoRoot = resolve(appRoot, '..', '..');
const publicDir = resolve(appRoot, 'public');
const distDir = resolve(appRoot, 'dist');

if (!existsSync(publicDir)) {
  throw new Error(`public directory not found: ${publicDir}`);
}

rmSync(distDir, { recursive: true, force: true });
mkdirSync(distDir, { recursive: true });
cpSync(publicDir, distDir, { recursive: true });

const VERSION_TARGETS = [
  { appKey: 'health-dog', appJsonPath: 'apps/daily-health/app.json' },
  { appKey: 'comment-filter', appJsonPath: 'apps/comment-filter/app.json' },
];

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf-8'));
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf-8');
}

function getExpoVersion(appJsonPath) {
  const appJson = readJson(appJsonPath);
  const version = appJson?.expo?.version;
  if (typeof version !== 'string' || version.trim().length === 0) {
    throw new Error(`expo.version is missing in ${appJsonPath}`);
  }
  return version.trim();
}

function resolveLatestVersion({ appJsonPath, appKey, currentPolicy, currentGlobalAndroid }) {
  if (existsSync(appJsonPath)) {
    return getExpoVersion(appJsonPath);
  }

  const fallbackVersion =
    (typeof currentPolicy.latestVersion === 'string' && currentPolicy.latestVersion.trim()) ||
    (typeof currentGlobalAndroid.latestVersion === 'string' && currentGlobalAndroid.latestVersion.trim()) ||
    null;

  if (!fallbackVersion) {
    throw new Error(`Cannot resolve latestVersion for ${appKey}: missing app.json and no fallback version`);
  }

  console.warn(
    `[privacy-pages] app.json not found for ${appKey} (${appJsonPath}). Using fallback latestVersion=${fallbackVersion}`
  );
  return fallbackVersion;
}

const updatedAt = new Date().toISOString().slice(0, 10);
const globalVersionPath = resolve(distDir, 'version.json');
const globalVersion = existsSync(globalVersionPath) ? readJson(globalVersionPath) : { updatedAt, apps: {} };

for (const target of VERSION_TARGETS) {
  const appJsonPath = resolve(repoRoot, target.appJsonPath);
  const appVersionJsonPath = resolve(distDir, target.appKey, 'version.json');
  const currentPolicy = existsSync(appVersionJsonPath) ? readJson(appVersionJsonPath) : {};
  const currentGlobalApp = (globalVersion.apps?.[target.appKey] ?? {});
  const currentGlobalAndroid = (currentGlobalApp.android ?? {});
  const appVersion = resolveLatestVersion({
    appJsonPath,
    appKey: target.appKey,
    currentPolicy,
    currentGlobalAndroid,
  });

  const nextPolicy = {
    ...currentPolicy,
    app: target.appKey,
    platform: 'android',
    latestVersion: appVersion,
    minimumVersion:
      typeof currentPolicy.minimumVersion === 'string' && currentPolicy.minimumVersion.trim().length > 0
        ? currentPolicy.minimumVersion.trim()
        : appVersion,
    updatedAt,
  };

  writeJson(appVersionJsonPath, nextPolicy);

  globalVersion.apps = globalVersion.apps ?? {};
  globalVersion.apps[target.appKey] = {
    ...currentGlobalApp,
    android: {
      ...currentGlobalAndroid,
      minimumVersion:
        typeof currentGlobalAndroid.minimumVersion === 'string' && currentGlobalAndroid.minimumVersion.trim().length > 0
          ? currentGlobalAndroid.minimumVersion.trim()
          : nextPolicy.minimumVersion,
      latestVersion: appVersion,
      androidStoreUrl: nextPolicy.androidStoreUrl ?? currentGlobalAndroid.androidStoreUrl,
      storeUrl: nextPolicy.storeUrl ?? currentGlobalAndroid.storeUrl,
    },
  };
}

globalVersion.updatedAt = updatedAt;
writeJson(globalVersionPath, globalVersion);
