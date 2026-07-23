export const PRESET_IMAGE_KEYS: Record<string, string> = {
  running: 'running',
  squat: 'squat',
  'front-squat': 'legs',
  deadlift: 'deadlift',
  'romanian-deadlift': 'legs',
  'leg-press': 'legs',
  lunge: 'legs',
  'hip-thrust': 'legs',
  'farmer-walk': 'legs',
  'bench-press': 'bench-press',
  'incline-bench': 'push',
  'overhead-press': 'overhead-press',
  'close-grip-bench-press': 'close-grip-bench-press',
  'shoulder-lateral-raise': 'side-lateral-raise',
  'side-lateral-raise': 'side-lateral-raise',
  'tricep-pushdown': 'push',
  plank: 'plank',
  'leg-raise': 'custom',
  'pull-up': 'pull-up',
  'barbell-row': 'barbell-row',
  'lat-pulldown': 'lat-pull-down',
  'dumbbell-bench': 'dumbbell-bench-press',
  'bicep-curl': 'barbell-curl',
  'hanging-leg-raise': 'hanging-leg-raise',
  'hanging-wiper': 'hanging-wiper',
};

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
  if (params.imageKey && params.imageKey !== 'default' && params.imageKey !== 'custom') {
    return params.imageKey;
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
