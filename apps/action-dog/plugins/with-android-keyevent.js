const { withMainActivity } = require('@expo/config-plugins');

const KEY_EVENT_IMPORT = 'import android.view.KeyEvent';
const MODULE_IMPORT = 'import com.github.kevinejohn.keyevent.KeyEventModule';
const KEY_DOWN_METHOD = `
  override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
    KeyEventModule.getInstance().onKeyDownEvent(keyCode, event)
    return super.onKeyDown(keyCode, event)
  }
`;
const KEY_UP_METHOD = `
  override fun onKeyUp(keyCode: Int, event: KeyEvent): Boolean {
    KeyEventModule.getInstance().onKeyUpEvent(keyCode, event)
    return super.onKeyUp(keyCode, event)
  }
`;

const withAndroidKeyEvent = (config) =>
  withMainActivity(config, (config) => {
    if (config.modResults.language !== 'kt') {
      return config;
    }

    let src = config.modResults.contents;

    if (!src.includes(KEY_EVENT_IMPORT)) {
      src = src.replace('import android.os.Bundle', `import android.os.Bundle\n${KEY_EVENT_IMPORT}`);
    }

    if (!src.includes(MODULE_IMPORT)) {
      src = src.replace('import com.facebook.react.ReactActivity', `${MODULE_IMPORT}\nimport com.facebook.react.ReactActivity`);
    }

    if (!src.includes('override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean')) {
      src = src.replace(/\n}\s*$/, `${KEY_DOWN_METHOD}\n}`);
    }

    if (!src.includes('override fun onKeyUp(keyCode: Int, event: KeyEvent): Boolean')) {
      src = src.replace(/\n}\s*$/, `${KEY_UP_METHOD}\n}`);
    }

    config.modResults.contents = src;
    return config;
  });

module.exports = withAndroidKeyEvent;
