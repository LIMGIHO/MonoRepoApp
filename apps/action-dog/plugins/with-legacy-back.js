const { withAndroidManifest } = require('@expo/config-plugins');

// Android 16(API 36)부터는 targetSdk 36 앱에서 predictive back이 기본값이 되어
// android:enableOnBackInvokedCallback이 명시하지 않으면 true로 동작한다.
// 그러면 시스템이 OnBackInvokedCallback 경로를 쓰고 레거시 onBackPressed를 호출하지 않는데,
// React Native 0.79의 BackHandler는 아직 레거시 경로에만 연결되어 있다(RN 코어에
// OnBackInvokedCallback 배선이 없음). 그 결과 게임 화면의 BackHandler가 back을 가로채지 못하고
// 뒤로가기 한 번에 앱이 종료된다.
//
// RN이 predictive back을 지원하기 전까지는 명시적으로 false로 고정해 레거시 동작을 유지한다.
// RN 업그레이드로 predictive back이 지원되면 이 플러그인을 제거하면 된다.
function withLegacyBack(config) {
  return withAndroidManifest(config, (manifestConfig) => {
    const application = manifestConfig.modResults.manifest.application?.[0];
    if (application) {
      application.$['android:enableOnBackInvokedCallback'] = 'false';
    }

    return manifestConfig;
  });
}

module.exports = withLegacyBack;
