const { withAppBuildGradle } = require('@expo/config-plugins');

// 디버그 빌드를 `com.healthdog.app.debug`로 분리해 프로덕션 앱과 동시 설치가 가능하게 한다.
// 원래 android/app/build.gradle을 수동 편집해 넣던 값인데, prebuild가 android/를
// 재생성하면 유실되므로 config plugin으로 매번 자동 주입한다.
const SUFFIX_LINE = 'applicationIdSuffix ".debug"';

// 순수 문자열 변환(테스트 가능). 이미 주입돼 있으면 그대로 반환(멱등).
// buildTypes 안의 debug 블록(= signingConfig 한 줄만 있는 블록)에만 접미사를 넣는다.
// release 블록도 같은 signingConfig 줄을 갖지만 뒤에 여러 줄이 더 있어 이 정규식엔 안 걸린다.
const injectDebugSuffix = (contents) => {
  if (contents.includes(SUFFIX_LINE)) {
    return contents;
  }
  const next = contents.replace(
    /(debug\s*\{\s*\n)(\s*)(signingConfig signingConfigs\.debug\s*\n\s*\})/,
    `$1$2${SUFFIX_LINE}\n$2$3`
  );
  if (next === contents) {
    throw new Error('[withDebugApplicationIdSuffix] Could not find the debug buildType block to patch');
  }
  return next;
};

const withDebugApplicationIdSuffix = (config) =>
  withAppBuildGradle(config, (config) => {
    if (config.modResults.language !== 'groovy') {
      throw new Error('[withDebugApplicationIdSuffix] Expected a Groovy build.gradle');
    }
    config.modResults.contents = injectDebugSuffix(config.modResults.contents);
    return config;
  });

module.exports = withDebugApplicationIdSuffix;
module.exports.injectDebugSuffix = injectDebugSuffix;
