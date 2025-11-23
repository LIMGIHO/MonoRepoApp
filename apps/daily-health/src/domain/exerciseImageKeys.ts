export const PRESET_IMAGE_KEYS: Record<string, string> = {
  squat: 'legs',
  'front-squat': 'legs',
  deadlift: 'legs',
  'romanian-deadlift': 'legs',
  'leg-press': 'legs',
  lunge: 'legs',
  'hip-thrust': 'legs',
  'farmer-walk': 'legs',
  'bench-press': 'push',
  'incline-bench': 'push',
  'overhead-press': 'push',
  'shoulder-lateral-raise': 'push',
  'tricep-pushdown': 'push',
  plank: 'custom',
  'leg-raise': 'custom',
  'pull-up': 'pull',
  'barbell-row': 'pull',
  'bicep-curl': 'pull',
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
