import type { RewardedHandle, RewardedOptions } from '../../../domain/ads/types';

export function useKakaoRewarded(_: RewardedOptions): RewardedHandle {
  return {
    isSupported: false,
    isLoaded: false,
    isClosed: false,
    isEarnedReward: false,
    error: null,
    load: () => {},
    show: async () => {
      throw new Error('Kakao rewarded not linked');
    },
  };
}
