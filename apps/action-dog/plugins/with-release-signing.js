const { withAppBuildGradle } = require('@expo/config-plugins');

// expo prebuild는 android/를 재생성하므로, 수동으로 넣은 release 서명 설정이 매번 사라진다.
// (특히 --clean은 폴더째 지운다.) 그래서 서명 설정을 플러그인으로 만들어 prebuild 후에도
// 항상 복원되게 한다. 같은 모노레포의 daily-health / comment-filter와 동일한 규칙이다.
//
// 비밀번호 등 실제 값은 이 파일에 두지 않는다. android/gradle.properties(=git 추적 대상 아님)
// 또는 ~/.gradle/gradle.properties에 아래 4개를 정의해야 release 서명이 적용된다:
//   MYAPP_UPLOAD_STORE_FILE=../../../../keystores/my-release-key.jks
//   MYAPP_UPLOAD_KEY_ALIAS=upload
//   MYAPP_UPLOAD_STORE_PASSWORD=...
//   MYAPP_UPLOAD_KEY_PASSWORD=...
// 값이 없으면 signingConfigs.release가 비어 있어 Gradle이 서명 없이 처리하므로,
// 디버그 키로 조용히 서명된 AAB가 스토어에 올라가는 사고를 막을 수 있다.

// Expo 기본 템플릿의 debug signingConfig 블록. 이 뒤에 release 블록을 끼워 넣는다.
const DEBUG_SIGNING_ANCHOR = `        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }`;

const RELEASE_SIGNING_CONFIG = `
        release {
            if (project.hasProperty('MYAPP_UPLOAD_STORE_FILE')) {
                storeFile file(MYAPP_UPLOAD_STORE_FILE)
                storePassword MYAPP_UPLOAD_STORE_PASSWORD
                keyAlias MYAPP_UPLOAD_KEY_ALIAS
                keyPassword MYAPP_UPLOAD_KEY_PASSWORD
            }
        }`;

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (gradleConfig) => {
    let contents = gradleConfig.modResults.contents;

    // 1) signingConfigs 안에 release 블록을 추가한다.
    //    멱등성 판단은 MYAPP_UPLOAD_STORE_FILE 존재 여부로 한다. buildTypes에도
    //    "release {" 블록이 같은 들여쓰기로 있어서, 단순히 release 블록을 찾는 방식은
    //    buildTypes 쪽을 오탐해 signingConfig을 만들지 않는 사고가 난다.
    if (!contents.includes('MYAPP_UPLOAD_STORE_FILE')) {
      if (!contents.includes(DEBUG_SIGNING_ANCHOR)) {
        throw new Error(
          '[with-release-signing] debug signingConfig 블록을 찾지 못했습니다. ' +
            'Expo 템플릿이 바뀌었을 수 있으니 플러그인의 앵커를 갱신하세요.',
        );
      }
      contents = contents.replace(DEBUG_SIGNING_ANCHOR, DEBUG_SIGNING_ANCHOR + RELEASE_SIGNING_CONFIG);
    }

    // 2) buildTypes.release가 debug 키가 아니라 release 서명을 쓰도록 바꾼다.
    //    Expo 기본 템플릿은 release에도 signingConfigs.debug를 넣어둔다.
    contents = contents.replace(
      /(buildTypes\s*\{[\s\S]*?\n {8}release\s*\{[\s\S]*?)signingConfig signingConfigs\.debug/,
      '$1signingConfig signingConfigs.release',
    );

    if (!/signingConfigs\s*\{[\s\S]*?MYAPP_UPLOAD_STORE_FILE/.test(contents)) {
      throw new Error('[with-release-signing] release signingConfig 주입에 실패했습니다.');
    }

    gradleConfig.modResults.contents = contents;
    return gradleConfig;
  });
}

module.exports = withReleaseSigning;
