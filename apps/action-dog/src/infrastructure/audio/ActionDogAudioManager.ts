import { Asset } from 'expo-asset';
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
  private warming: Promise<void> | null = null;
  private priming: Promise<void> | null = null;
  private lastPlayedAt: Partial<Record<ActionDogSfx, number>> = {};
  private lastAnyPlayedAt = 0;

  private getBaseVolume(type: ActionDogSfx): number {
    return type === 'land' ? 0.4 : 0.58;
  }

  private getMinIntervalMs(type: ActionDogSfx): number {
    if (type === 'land') {
      return 150;
    }
    if (type === 'clear') {
      return 100;
    }
    if (type === 'combo') {
      return 140;
    }
    return 0;
  }

  private getGlobalMinIntervalMs(): number {
    return 45;
  }

  private async primePlayback(sound: Audio.Sound, restoreVolume: number): Promise<void> {
    try {
      await sound.setVolumeAsync(0);
      await sound.setPositionAsync(0);
      await sound.playAsync();
      await sound.pauseAsync();
      await sound.setPositionAsync(0);
    } finally {
      await sound.setVolumeAsync(restoreVolume);
    }
  }

  prime(): Promise<void> {
    if (this.priming) {
      return this.priming;
    }

    this.priming = Promise.all(
      (Object.keys(SOURCES) as ActionDogSfx[]).map(async (type) => {
        const asset = Asset.fromModule(SOURCES[type]);
        if (!asset.localUri) {
          await asset.downloadAsync();
        }
      }),
    ).then(() => undefined);

    return this.priming;
  }

  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    if (this.initializing) {
      await this.initializing;
      return;
    }

    this.initializing = (async () => {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
          interruptionModeIOS: InterruptionModeIOS.DuckOthers,
          shouldDuckAndroid: true,
          staysActiveInBackground: false,
        });
      } catch (error) {
        if (__DEV__) {
          console.warn('[ActionDogAudioManager] initialize failed', error);
        }
        throw error;
      }
      this.initialized = true;
    })();

    try {
      await this.initializing;
    } finally {
      this.initializing = null;
    }
  }

  async warmup(): Promise<void> {
    if (this.warming) {
      await this.warming;
      return;
    }

    this.warming = (async () => {
      await this.prime();
      await this.initialize();

      await Promise.all(
        (Object.keys(SOURCES) as ActionDogSfx[]).map(async (type) => {
          const sound = new Audio.Sound();
          try {
            const baseVolume = this.getBaseVolume(type);
            await sound.loadAsync(SOURCES[type], { volume: baseVolume }, false);
            await this.primePlayback(sound, baseVolume);
          } catch (error) {
            if (__DEV__) {
              console.warn('[ActionDogAudioManager] warmup load failed', { type, error });
            }
            throw error;
          } finally {
            try {
              await sound.unloadAsync();
            } catch {
              // ignore unload failure during warmup cleanup
            }
          }
        }),
      );
    })();

    try {
      await this.warming;
    } finally {
      this.warming = null;
    }
  }

  async playSfx(type: ActionDogSfx): Promise<void> {
    await this.warmup();
    const now = Date.now();
    if (now - this.lastAnyPlayedAt < this.getGlobalMinIntervalMs()) {
      return;
    }
    const lastPlayedAt = this.lastPlayedAt[type] ?? 0;
    if (now - lastPlayedAt < this.getMinIntervalMs(type)) {
      return;
    }
    this.lastAnyPlayedAt = now;
    this.lastPlayedAt[type] = now;
    const sound = new Audio.Sound();

    try {
      const baseVolume = this.getBaseVolume(type);
      await sound.loadAsync(SOURCES[type], { volume: baseVolume }, false);

      const playbackRate =
        type === 'clear'
          ? 1.01 + Math.random() * 0.03
          : type === 'combo'
            ? 1.03 + Math.random() * 0.03
            : 1;
      const volume = type === 'clear' ? 0.54 + Math.random() * 0.03 : type === 'combo' ? 0.58 : type === 'land' ? 0.28 : 0.58;
      await sound.setVolumeAsync(volume);
      if (type === 'clear' || type === 'combo') {
        await sound.setRateAsync(playbackRate, true);
      } else {
        await sound.setRateAsync(1, true);
      }
      await sound.replayAsync();
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded || !status.didJustFinish) {
          return;
        }
        sound.unloadAsync().catch(() => undefined);
      });
    } catch (error) {
      if (__DEV__) {
        console.warn('[ActionDogAudioManager] play failed', { type, error });
      }
      try {
        await sound.unloadAsync();
      } catch {
        // ignore unload failure after play failure
      }
      throw error;
    }
  }

  async release(): Promise<void> {
    this.initializing = null;
    this.warming = null;
    this.initialized = false;
  }
}

export const actionDogAudioManager = new ActionDogAudioManager();

actionDogAudioManager.prime().catch(() => undefined);
