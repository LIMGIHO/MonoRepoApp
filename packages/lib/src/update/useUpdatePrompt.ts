import * as React from 'react';
import { Alert, Linking } from 'react-native';

import { evaluateUpdate } from './evaluateUpdate';
import type { UseUpdatePromptOptions } from './types';

async function openStore(url: string): Promise<void> {
  const canOpen = await Linking.canOpenURL(url);
  if (!canOpen) {
    throw new Error(`Cannot open store URL: ${url}`);
  }
  await Linking.openURL(url);
}

export function useUpdatePrompt(options: UseUpdatePromptOptions): void {
  const promptedRef = React.useRef(false);
  const onErrorRef = React.useRef(options.onError);
  onErrorRef.current = options.onError;

  React.useEffect(() => {
    if (options.enabled === false) return;
    if (promptedRef.current) return;

    let cancelled = false;
    const run = async () => {
      try {
        const decision = await evaluateUpdate({
          currentVersion: options.currentVersion,
          policyUrl: options.policyUrl,
          fallbackPolicy: options.fallbackPolicy,
          fetcher: options.fetcher,
        });
        if (cancelled || decision.kind === 'none') return;
        promptedRef.current = true;

        if (decision.kind === 'required') {
          if (options.requiredOpenStrategy === 'immediate') {
            void openStore(decision.storeUrl);
            return;
          }
          Alert.alert(
            decision.title,
            decision.message,
            [
              {
                text: '업데이트',
                onPress: () => {
                  void openStore(decision.storeUrl);
                },
              },
            ],
            { cancelable: false }
          );
          return;
        }

        Alert.alert(decision.title, decision.message, [
          { text: '나중에', style: 'cancel' },
          {
            text: '업데이트',
            onPress: () => {
              void openStore(decision.storeUrl);
            },
          },
        ]);
      } catch (error) {
        if (!cancelled) {
          onErrorRef.current?.(error);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    options.enabled,
    options.currentVersion,
    options.policyUrl,
    options.fallbackPolicy,
    options.requiredOpenStrategy,
    options.fetcher,
  ]);
}
