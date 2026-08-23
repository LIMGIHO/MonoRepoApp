import { Asset } from 'expo-asset';
import { Audio } from 'expo-av';

// 웹 빌드 전용 오디오 매니저. Metro가 web 플랫폼에서
// `../../infrastructure/audio/ActionDogAudioManager`를 이 파일로 해석한다.
//
// 네이티브 구현과 갈라지는 지점은 warmup 하나다.
// 네이티브 warmup은 첫 재생 지연을 없애려고 각 효과음을 볼륨 0으로 실제 재생했다가
// 즉시 멈추는 prime 과정을 거친다. 브라우저는 사용자 제스처 이전의 재생을
// NotAllowedError로 거부하므로 이 과정이 웹에서는 반드시 실패한다.
//
// App.tsx는 warmup 성공 여부로 audioReady를 정하고, 시작 버튼은
// `startLoading = ... || !audioReady`로 잠긴다. 즉 네이티브 warmup을 그대로 웹에서
// 돌리면 시작 버튼이 "준비 중..."에서 영구히 풀리지 않는다.
//
// 그래서 웹 warmup은 에셋 다운로드까지만 하고 재생 프라이밍은 건너뛴다.
// 효과음 자체는 playSfx에서 그대로 난다 — 그 시점에는 이미 사용자가 시작 버튼을
// 눌렀으므로 브라우저의 자동재생 정책을 통과한다.

export type ActionDogSfx = 'land' | 'clear' | 'combo' | 'game_over';

const SOURCES: Record<ActionDogSfx, number> = {
  land: require('../../../assets/audio/sfx_land.wav'),
  clear: require('../../../assets/audio/sfx_clear.wav'),
  combo: require('../../../assets/audio/sfx_combo.wav'),
  game_over: require('../../../assets/audio/sfx_game_over.wav'),
};

class ActionDogWebAudioManager {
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
    // 웹에는 setAudioModeAsync에 대응하는 개념(무음 스위치/오디오 포커스)이 없다.
  }

  async warmup(): Promise<void> {
    // 에셋 다운로드 실패로 게임 시작을 막지 않는다. 소리가 안 나는 것보다
    // 시작 버튼이 안 풀리는 쪽이 훨씬 치명적이다.
    await this.prime().catch(() => undefined);
  }

  async playSfx(type: ActionDogSfx): Promise<void> {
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
      const volume =
        type === 'clear' ? 0.54 : type === 'combo' ? 0.58 : type === 'land' ? 0.28 : 0.58;
      await sound.loadAsync(SOURCES[type], { volume: this.getBaseVolume(type) }, false);
      await sound.setVolumeAsync(volume);
      await sound.replayAsync();
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded || !status.didJustFinish) {
          return;
        }
        sound.unloadAsync().catch(() => undefined);
      });
    } catch {
      // 자동재생 차단 등으로 실패해도 게임 진행에는 영향이 없어야 하므로 삼킨다.
      // (네이티브 구현은 throw하지만, 호출부가 모두 .catch로 감싸고 있다.)
      try {
        await sound.unloadAsync();
      } catch {
        // ignore
      }
    }
  }

  async release(): Promise<void> {
    this.priming = null;
  }
}

export const actionDogAudioManager = new ActionDogWebAudioManager();

actionDogAudioManager.prime().catch(() => undefined);
