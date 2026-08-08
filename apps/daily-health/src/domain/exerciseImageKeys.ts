export const PRESET_IMAGE_KEYS: Record<string, string> = {
  running: 'running',
  squat: 'squat',
  'front-squat': 'squat',
  deadlift: 'deadlift',
  'romanian-deadlift': 'romanian-deadlift',
  'leg-press': 'legs',
  lunge: 'lunge',
  'hip-thrust': 'hip-thrust',
  'farmer-walk': 'legs',
  'bench-press': 'bench-press',
  'incline-bench': 'incline-bench-press',
  'overhead-press': 'overhead-press',
  'close-grip-bench-press': 'close-grip-bench-press',
  'shoulder-lateral-raise': 'side-lateral-raise',
  'side-lateral-raise': 'side-lateral-raise',
  'tricep-pushdown': 'push',
  plank: 'plank',
  'leg-raise': 'hanging-leg-raise',
  'pull-up': 'pull-up',
  'barbell-row': 'barbell-row',
  'lat-pulldown': 'lat-pull-down',
  'dumbbell-bench': 'dumbbell-bench-press',
  'bicep-curl': 'barbell-curl',
  'hanging-leg-raise': 'hanging-leg-raise',
  'hanging-wiper': 'hanging-wiper',
};

const LEGACY_FALLBACK_IMAGE_KEYS = new Set(['default', 'custom', 'push', 'pull', 'legs']);

export const resolveImageKeyFromPreset = (presetId?: string | null): string => {
  if (!presetId) {
    return 'custom';
  }
  return PRESET_IMAGE_KEYS[presetId] ?? 'default';
};

export const resolveExerciseImageKey = (params: {
  imageKey?: string;
  presetId?: string;
  customId?: string;
  name?: string;
}): string => {
  const storedImageKey = params.imageKey?.replace(/_/g, '-').trim();
  const presetImageKey = params.presetId ? resolveImageKeyFromPreset(params.presetId) : null;

  // 이전 프로그램의 단색 카테고리 이미지는 현재 운동별 이미지로 보정한다.
  if (
    storedImageKey &&
    params.presetId &&
    LEGACY_FALLBACK_IMAGE_KEYS.has(storedImageKey) &&
    presetImageKey !== null &&
    presetImageKey !== 'default'
  ) {
    return presetImageKey;
  }

  if (storedImageKey && storedImageKey !== 'default' && storedImageKey !== 'custom') {
    return storedImageKey;
  }

  // 이름 기반 매핑 (커스텀 운동 등 키가 명확하지 않을 때)
  const name = params.name?.toLowerCase() || '';
  const cleanName = name.replace(/\s/g, '');
  if (cleanName.includes('행잉와이퍼') || cleanName.includes('hangingwiper')) {
    return 'hanging-wiper';
  }
  if (cleanName.includes('레그레이즈') || cleanName.includes('legraise')) {
    return 'hanging-leg-raise';
  }

  if (params.presetId) {
    return resolveImageKeyFromPreset(params.presetId);
  }
  return params.customId ? 'custom' : 'default';
};
