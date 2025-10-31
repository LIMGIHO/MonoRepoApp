import type {
  AdProvider,
  RewardedHandle,
  RewardedOptions,
} from '../../domain/ads/types';
import { useAdmobRewarded } from '../../infrastructure/ads/google/rewarded';
import { useKakaoRewarded } from '../../infrastructure/ads/kakao/rewarded';

export function useAppRewarded(
  provider: AdProvider,
  opts: RewardedOptions
): RewardedHandle {
  const admob = useAdmobRewarded(opts);
  const kakao = useKakaoRewarded(opts);

  return provider === 'kakao' ? kakao : admob;
}
