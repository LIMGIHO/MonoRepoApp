import { Platform } from 'react-native';

import type { EvaluateUpdateOptions, UpdateDecision, UpdatePolicy } from './types';
import { compareVersions } from './version';

function mergePolicy(base?: UpdatePolicy, override?: UpdatePolicy): UpdatePolicy {
  return {
    ...(base ?? {}),
    ...(override ?? {}),
  };
}

function resolveStoreUrl(policy: UpdatePolicy): string | undefined {
  if (Platform.OS === 'android') return policy.androidStoreUrl || policy.storeUrl;
  if (Platform.OS === 'ios') return policy.iosStoreUrl || policy.storeUrl;
  return policy.storeUrl;
}

async function fetchPolicy(url: string, fetcher: typeof fetch): Promise<UpdatePolicy | undefined> {
  const res = await fetcher(url, { method: 'GET', headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Update policy fetch failed: ${res.status}`);
  }
  const body = (await res.json()) as unknown;
  if (!body || typeof body !== 'object') return undefined;
  return body as UpdatePolicy;
}

export async function evaluateUpdate(options: EvaluateUpdateOptions): Promise<UpdateDecision> {
  const fetcher = options.fetcher ?? fetch;
  let effectivePolicy = mergePolicy(options.fallbackPolicy);

  if (options.policyUrl) {
    const remotePolicy = await fetchPolicy(options.policyUrl, fetcher);
    effectivePolicy = mergePolicy(effectivePolicy, remotePolicy);
  }

  const storeUrl = resolveStoreUrl(effectivePolicy);
  if (!storeUrl) return { kind: 'none' };

  const current = String(options.currentVersion || '0.0.0');
  const minimum = effectivePolicy.minimumVersion;
  const latest = effectivePolicy.latestVersion;

  if (minimum && compareVersions(current, minimum) < 0) {
    return {
      kind: 'required',
      storeUrl,
      title: effectivePolicy.title || '업데이트 필요',
      message: effectivePolicy.forceMessage || '안정적인 사용을 위해 최신 버전으로 업데이트해 주세요.',
      currentVersion: current,
      targetVersion: minimum,
    };
  }

  if (latest && compareVersions(current, latest) < 0) {
    return {
      kind: 'optional',
      storeUrl,
      title: effectivePolicy.title || '업데이트 안내',
      message: effectivePolicy.optionalMessage || '새 버전이 출시되었습니다. 업데이트 후 더 안정적으로 사용할 수 있어요.',
      currentVersion: current,
      targetVersion: latest,
    };
  }

  return { kind: 'none' };
}
