import type { ImageSourcePropType } from 'react-native';

const sources: Record<string, ImageSourcePropType> = {
  default: require('../../../assets/exercises/default.png'),
  push: require('../../../assets/exercises/push.png'),
  pull: require('../../../assets/exercises/pull.png'),
  legs: require('../../../assets/exercises/legs.png'),
  custom: require('../../../assets/exercises/custom.png'),
  'bench-press': require('../../../assets/exercises/bench_press.png'),
  'overhead-press': require('../../../assets/exercises/overhead_press.png'),
  dips: require('../../../assets/exercises/dips.png'),
  'close-grip-bench-press': require('../../../assets/exercises/close_grip_bench_press.png'),
  'cable-pushdown': require('../../../assets/exercises/cable_pushdown.png'),
  'side-lateral-raise': require('../../../assets/exercises/side_lateral_raise.png'),
  'barbell-row': require('../../../assets/exercises/barbell_row.png'),
};

export const getExerciseImageSource = (key?: string): ImageSourcePropType => {
  if (!key) {
    return sources.default;
  }
  return sources[key] ?? sources.default;
};
