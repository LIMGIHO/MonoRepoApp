import type { ImageSourcePropType } from 'react-native';

import { PRESET_IMAGE_KEYS } from '../../domain/exerciseImageKeys';

const sources: Record<string, ImageSourcePropType> = {
  default: require('../../../assets/exercises/default.png'),
  push: require('../../../assets/exercises/push.png'),
  pull: require('../../../assets/exercises/pull.png'),
  legs: require('../../../assets/exercises/legs.png'),
  custom: require('../../../assets/exercises/custom.png'),
  running: require('../../../assets/exercises/running.png'),
  squat: require('../../../assets/exercises/squat.png'),
  deadlift: require('../../../assets/exercises/deadlift.png'),
  'bench-press': require('../../../assets/exercises/bench_press.png'),
  'overhead-press': require('../../../assets/exercises/overhead_press.png'),
  dips: require('../../../assets/exercises/dips.png'),
  'close-grip-bench-press': require('../../../assets/exercises/close_grip_bench_press.png'),
  'cable-pushdown': require('../../../assets/exercises/cable_pushdown.png'),
  'side-lateral-raise': require('../../../assets/exercises/side_lateral_raise.png'),
  'shoulder-lateral-raise': require('../../../assets/exercises/side_lateral_raise.png'),
  side_lateral_raise: require('../../../assets/exercises/side_lateral_raise.png'),
  'barbell-row': require('../../../assets/exercises/barbell_row.png'),
  'lat-pull-down': require('../../../assets/exercises/lat-pull-down.png'),
  'dumbbell-bench-press': require('../../../assets/exercises/dumbbell-bench-press.png'),
  'barbell-curl': require('../../../assets/exercises/barbell_curl.png'),
  'pull-up': require('../../../assets/exercises/pull_up.png'),
  plank: require('../../../assets/exercises/plank.png'),
  lunge: require('../../../assets/exercises/lunge.png'),
  'incline-bench-press': require('../../../assets/exercises/incline_bench_press.png'),
  'romanian-deadlift': require('../../../assets/exercises/romanian_deadlift.png'),
  'hip-thrust': require('../../../assets/exercises/hip_thrust.png'),
  'hanging-leg-raise': require('../../../assets/exercises/hanging_leg_raise.png'),
  'hanging-wiper': require('../../../assets/exercises/hanging_wiper.png'),
};

export const getExerciseImageSource = (key?: string): ImageSourcePropType => {
  if (!key) {
    return sources.default;
  }
  const normalizedKey = key.replace(/_/g, '-').trim();
  if (sources[normalizedKey]) {
    return sources[normalizedKey];
  }
  // Fallback: when a preset id is stored instead of image category
  const presetFallback = PRESET_IMAGE_KEYS[normalizedKey];
  if (presetFallback && sources[presetFallback]) {
    return sources[presetFallback];
  }
  return sources.default;
};
