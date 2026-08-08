const { withAndroidManifest, withMainActivity } = require('@expo/config-plugins');

// PiP 진입/종료 콜백은 Activity 콜백(onUserLeaveHint, onPictureInPictureModeChanged 등)이라
// Expo 모듈에서 직접 가로챌 수 없어, MainActivity가 PipOverlayController로 넘겨줘야 한다.
// prebuild가 MainActivity를 재생성해도 이 배선이 유지되도록 config plugin에서 주입한다.
const PIP_MARKER = 'PipOverlayController';

const PIP_IMPORTS = [
  'import android.Manifest',
  'import android.content.pm.PackageManager',
  'import android.content.res.Configuration',
  'import androidx.core.app.ActivityCompat',
  'import androidx.core.content.ContextCompat',
  'import expo.modules.pipandroid.PipOverlayController',
].join('\n');

const PIP_OVERRIDES = `
  override fun onUserLeaveHint() {
    super.onUserLeaveHint()
    PipOverlayController.onUserLeaveHint(this)
  }

  override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode)
    PipOverlayController.onPipModeChanged(isInPictureInPictureMode)
    PipOverlayController.refreshRootLayout()
  }

  override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
    PipOverlayController.onPipModeChanged(isInPictureInPictureMode)
    PipOverlayController.refreshRootLayout()
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    PipOverlayController.refreshRootLayout()
  }

  // PiP 중 활성 세션을 유지하는 포그라운드 서비스(WorkoutKeepAliveService)의 알림을
  // 실제로 보여주려면 API 33+에서 런타임 권한이 필요하다.
  private fun requestNotificationPermissionIfNeeded() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
    if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
      != PackageManager.PERMISSION_GRANTED
    ) {
      ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1001)
    }
  }
`;

// 순수 문자열 변환(테스트 가능). 이미 주입돼 있으면 그대로 반환(멱등).
const injectPipIntoMainActivity = (contents) => {
  if (contents.includes(PIP_MARKER)) {
    return contents;
  }
  let next = contents;

  // 1) import 추가: package 선언 바로 다음에 삽입.
  next = next.replace(/^(package .*\n)/m, `$1\n${PIP_IMPORTS}\n`);

  // 2) onCreate에서 액티비티 연결: super.onCreate(...) 직후.
  next = next.replace(
    /(super\.onCreate\([^)]*\)[ \t]*\n)/,
    `$1    PipOverlayController.attachActivity(this)\n    requestNotificationPermissionIfNeeded()\n`
  );

  // 3) 오버라이드 메서드들을 클래스 마지막 닫는 중괄호 앞에 삽입.
  next = next.replace(/\}\s*$/, `${PIP_OVERRIDES}}\n`);

  return next;
};

const withPipMainActivity = (config) =>
  withMainActivity(config, (config) => {
    if (config.modResults.language !== 'kt') {
      throw new Error('[pip-android] Expected a Kotlin MainActivity; got ' + config.modResults.language);
    }
    config.modResults.contents = injectPipIntoMainActivity(config.modResults.contents);
    return config;
  });

const withAndroidPip = (config) => {
  config = withAndroidManifest(config, (config) => {
    const activities = config.modResults.manifest.application[0].activity;
    const mainActivity = activities.find((activity) => activity['intent-filter']) || activities[0];
    mainActivity.$['android:supportsPictureInPicture'] = 'true';
    // PiP 크기 변경 시 액티비티가 재생성되지 않고 콜백만 받도록 구성 변경을 직접 처리한다.
    const existing = mainActivity.$['android:configChanges'] || '';
    if (!existing.includes('screenLayout')) {
      mainActivity.$['android:configChanges'] = existing
        ? `${existing}|screenLayout|smallestScreenSize`
        : 'keyboard|keyboardHidden|orientation|screenSize|screenLayout|smallestScreenSize|uiMode';
    }
    return config;
  });

  config = withPipMainActivity(config);
  return config;
};

module.exports = withAndroidPip;
module.exports.injectPipIntoMainActivity = injectPipIntoMainActivity;
