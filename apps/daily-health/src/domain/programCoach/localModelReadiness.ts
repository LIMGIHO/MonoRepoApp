import type { CoachModelBlockReason, CoachModelState } from '../../application/ports/CoachModelGateway';

export type DeviceCapability = {
  abiSupported: boolean;
  androidSupported: boolean;
  ramSupported: boolean;
  storageSupported: boolean;
};

export const getCapabilityReasons = (capability: DeviceCapability): CoachModelBlockReason[] => {
  const reasons: CoachModelBlockReason[] = [];
  if (!capability.abiSupported) reasons.push('ABI');
  if (!capability.androidSupported) reasons.push('ANDROID_VERSION');
  if (!capability.ramSupported) reasons.push('RAM');
  if (!capability.storageSupported) reasons.push('STORAGE');
  return reasons;
};

export const toCoachEntryState = (
  capability: DeviceCapability,
  modelState: 'ready' | 'missing',
): CoachModelState => {
  const reasons = getCapabilityReasons(capability);
  if (reasons.length > 0) return { kind: 'blocked', reasons };
  if (modelState === 'ready') return { kind: 'ready' };

  return {
    kind: 'missing',
    modelName: 'Gemma 3n E2B',
    bytesTotal: 2_965_000_000,
    noticeUrl: 'https://ai.google.dev/gemma/terms',
  };
};

export const shouldShowCoachEntry = (_state: CoachModelState | undefined): boolean => true;
