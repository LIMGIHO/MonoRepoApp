const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

// 네이티브(Kotlin) PiP 알람은 res/raw 리소스로 사운드를 재생하는데, prebuild가 android/를
// 재생성하면 이 파일들이 사라진다. assets/의 휴식 알람 wav를 매번 res/raw로 복사해 넣는다.
// res/raw 리소스 이름은 하이픈을 쓸 수 없어 언더스코어 이름으로 바꿔 복사한다.
const SOUND_FILES = [
  ['rest-alarm-whistle.wav', 'rest_alarm_whistle.wav'],
  ['rest-alarm.wav', 'rest_alarm.wav'],
  ['rest-alarm-backup.wav', 'rest_alarm_backup.wav'],
];

const withRestAlarmSounds = (config) =>
  withDangerousMod(config, [
    'android',
    async (config) => {
      const rawDir = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res/raw');
      const assetsDir = path.join(config.modRequest.projectRoot, 'assets');
      fs.mkdirSync(rawDir, { recursive: true });
      for (const [source, dest] of SOUND_FILES) {
        fs.copyFileSync(path.join(assetsDir, source), path.join(rawDir, dest));
      }
      return config;
    },
  ]);

module.exports = withRestAlarmSounds;
