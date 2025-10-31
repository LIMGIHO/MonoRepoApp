import { useEffect, useMemo, useRef, useState } from 'react';
import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type { InterstitialHandle, InterstitialOptions } from '../../../domain/ads/types';

const LINK_TIP =
  '[kakao-ads] 네이티브 모듈이 없습니다. AdMob만 먼저 사용하거나 Kakao 브리지를 붙이세요.';

export function useKakaoInterstitial(
  { unitId }: InterstitialOptions
): InterstitialHandle {
  const KakaoAds = NativeModules.KakaoAdsModule;
  const supported = !!KakaoAds && Platform.OS === 'android';

  const emitter = useMemo(() => {
    if (!supported) return null;
    return new NativeEventEmitter(KakaoAds);
  }, [supported, KakaoAds]);

  const [isLoaded, setLoaded] = useState(false);
  const [isClosed, setClosed] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const loadedRef = useRef(false);
  const unitRef = useRef(unitId);
  unitRef.current = unitId;

  useEffect(() => {
    if (!supported) {
      if (__DEV__) console.info(LINK_TIP);
      return;
    }

    const subs = [
      emitter!.addListener('kakao_interstitial_loaded', () => {
        loadedRef.current = true;
        setLoaded(true);
      }),
      emitter!.addListener('kakao_interstitial_failed', (msg) => {
        setError(new Error(String(msg)));
        setLoaded(false);
      }),
      emitter!.addListener('kakao_interstitial_closed', () => {
        setClosed(true);
        setLoaded(false);
      }),
    ];

    return () => subs.forEach((s) => s.remove());
  }, [supported, emitter]);

  const load = () => {
    setClosed(false);
    setError(null);
    setLoaded(false);
    if (!supported) return;
    KakaoAds.loadInterstitial(unitRef.current);
  };

  const show = async () => {
    if (!supported) {
      throw new Error('Kakao interstitial is not supported on this build.');
    }
    if (!loadedRef.current) {
      throw new Error('Kakao interstitial is not loaded yet.');
    }
    await KakaoAds.showInterstitial();
  };

  return {
    isSupported: supported,
    isLoaded,
    isClosed,
    error,
    load,
    show,
  };
}
