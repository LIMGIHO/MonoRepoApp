import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';

export type ActionDogSfx = 'land' | 'clear' | 'combo' | 'game_over';

const SOURCES: Record<ActionDogSfx, number> = {
  land: require('../../../assets/audio/sfx_land.wav'),
  clear: require('../../../assets/audio/sfx_clear.wav'),
  combo: require('../../../assets/audio/sfx_combo.wav'),
  game_over: require('../../../assets/audio/sfx_game_over.wav'),
};

class ActionDogAudioManager {
  private initialized = false;
  private initializing: Promise<void> | null = null;
  private sfx: Partial<Record<ActionDogSfx, Audio.Sound>> = {};

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    if (this.initializing) {
      await this.initializing;
      return;
    }

    this.initializing = (async () => {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
        interruptionModeIOS: InterruptionModeIOS.DuckOthers,
        shouldDuckAndroid: true,
        staysActiveInBackground: false,
      });
      this.initialized = true;
    })();

    try {
      await this.initializing;
    } finally {
      this.initializing = null;
    }
  }

  async playSfx(type: ActionDogSfx): Promise<void> {
    await this.initialize();

    let sound = this.sfx[type];
    if (!sound) {
      sound = new Audio.Sound();
      await sound.loadAsync(SOURCES[type], { volume: type === 'land' ? 0.4 : 0.58 }, false);
      this.sfx[type] = sound;
    }

    const status = await sound.getStatusAsync();
    if (!status.isLoaded) {
      return;
    }

    await sound.setPositionAsync(0);
    await sound.playAsync();
  }

  async release(): Promise<void> {
    const entries = Object.entries(this.sfx) as Array<[ActionDogSfx, Audio.Sound]>;
    for (const [, sound] of entries) {
      await sound.unloadAsync();
    }
    this.sfx = {};
    this.initializing = null;
    this.initialized = false;
  }
}

export const actionDogAudioManager = new ActionDogAudioManager();
