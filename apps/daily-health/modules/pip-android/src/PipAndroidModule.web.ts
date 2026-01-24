import { registerWebModule, NativeModule } from 'expo';

import { PipActionEventPayload } from './PipAndroid.types';

type PipAndroidModuleEvents = {
  onPipAction: (params: PipActionEventPayload) => void;
};

class PipAndroidModule extends NativeModule<PipAndroidModuleEvents> {
  enterPipMode(_width: number, _height: number): boolean {
    return false;
  }

  setAutoEnterEnabled(_enabled: boolean): boolean {
    return false;
  }

  isInPipMode(): boolean {
    return false;
  }

  setSessionActive(_enabled: boolean): void {}

  updatePipState(_nextSetLabel: string, _remainingSeconds: number | null, _hasPendingSets: boolean): void {}

  setPipActionsEnabled(_enabled: boolean): void {}
}

export default registerWebModule(PipAndroidModule, 'PipAndroid');
