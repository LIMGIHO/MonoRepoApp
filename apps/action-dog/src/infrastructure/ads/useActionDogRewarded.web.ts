import { useCallback } from 'react';

// 웹 빌드 전용 대체 구현. Metro는 web 플랫폼에서 `./useActionDogRewarded`를
// 이 파일로 먼저 해석하므로, 네이티브 전용인 react-native-google-mobile-ads가
// (그리고 이를 정적 import하는 @packages/lib/ads가) 웹 번들에 아예 들어오지 않는다.
//
// 이 방식을 택한 이유: @packages/lib/ads 쪽에 웹 분기를 넣으면 같은 패키지를 쓰는
// 다른 앱까지 영향 범위가 넓어진다. 액션독의 웹 빌드는 "링크 클릭 즉시 플레이"가
// 목적이라 광고 자체가 없어도 되므로, 앱 경계 안에서 끊는 편이 안전하다.
//
// 네이티브 구현과 반환 형태를 동일하게 유지해야 App.tsx가 플랫폼 분기 없이 돌아간다.

type ShowResult = {
  shown: boolean;
  earned: boolean;
  reason?: 'unsupported' | 'busy' | 'not_loaded' | 'error';
};

export function useActionDogRewarded() {
  // 웹에서는 광고를 재생할 수 없으므로 항상 unsupported로 응답한다.
  // App.tsx의 startRun은 shown:false를 받으면 광고 없이 그대로 게임을 시작한다.
  const showIfEligible = useCallback(
    async (): Promise<ShowResult> => ({ shown: false, earned: false, reason: 'unsupported' }),
    [],
  );

  const preload = useCallback(async () => {}, []);

  return {
    showIfEligible,
    preload,
    isAdSupported: false,
    isAdLoaded: false,
  };
}
