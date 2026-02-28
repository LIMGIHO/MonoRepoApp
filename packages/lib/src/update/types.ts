export type UpdatePolicy = {
  minimumVersion?: string;
  latestVersion?: string;
  storeUrl?: string;
  androidStoreUrl?: string;
  iosStoreUrl?: string;
  title?: string;
  forceMessage?: string;
  optionalMessage?: string;
};

export type UpdateDecision =
  | { kind: 'none' }
  | {
      kind: 'required' | 'optional';
      storeUrl: string;
      title: string;
      message: string;
      currentVersion: string;
      targetVersion?: string;
    };

export type EvaluateUpdateOptions = {
  currentVersion: string;
  policyUrl?: string;
  fallbackPolicy?: UpdatePolicy;
  fetcher?: typeof fetch;
};

export type UseUpdatePromptOptions = {
  enabled?: boolean;
  currentVersion: string;
  policyUrl?: string;
  fallbackPolicy?: UpdatePolicy;
  requiredOpenStrategy?: 'prompt' | 'immediate';
  onError?: (error: unknown) => void;
  fetcher?: typeof fetch;
};
