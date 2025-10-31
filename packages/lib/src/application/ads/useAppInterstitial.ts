import type {
  AdProvider,
  InterstitialHandle,
  InterstitialOptions,
} from '../../domain/ads/types';
import { useAdmobInterstitial } from '../../infrastructure/ads/google/interstitial';
import { useKakaoInterstitial } from '../../infrastructure/ads/kakao/interstitial';

export function useAppInterstitial(
  provider: AdProvider,
  opts: InterstitialOptions
): InterstitialHandle {
  const admob = useAdmobInterstitial(opts);
  const kakao = useKakaoInterstitial(opts);

  return provider === 'kakao' ? kakao : admob;
}
