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
  'bicep-curl': 'pull',
  'hanging-leg-raise': 'hanging-leg-raise',
  'hanging_leg_raise': 'hanging-leg-raise',
};

export const resolveImageKeyFromPreset = (presetId?: string | null): string => {
  if (!presetId) {
    return 'custom';
  }
  return PRESET_IMAGE_KEYS[presetId] ?? 'default';
};

export const resolveExerciseImageKey = (params: { imageKey?: string; presetId?: string; customId?: string }): string => {
  if (params.imageKey) {
    return params.imageKey;
  }
  if (params.presetId) {
    return resolveImageKeyFromPreset(params.presetId);
  }
  return params.customId ? 'custom' : 'default';
};
