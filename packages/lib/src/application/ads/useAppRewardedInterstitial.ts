import type {
  AdProvider,
  RewardedInterstitialHandle,
  RewardedInterstitialOptions,
} from '../../domain/ads/types';
import { useAdmobRewardedInterstitial } from '../../infrastructure/ads/google/rewardedInterstitial';
import { useKakaoRewardedInterstitial } from '../../infrastructure/ads/kakao/rewardedInterstitial';

export function useAppRewardedInterstitial(
  provider: AdProvider,
  opts: RewardedInterstitialOptions
): RewardedInterstitialHandle {
  const admob = useAdmobRewardedInterstitial(opts);
  const kakao = useKakaoRewardedInterstitial(opts);

  return provider === 'kakao' ? kakao : admob;
}
