import type { ImageSourcePropType } from 'react-native';

const sources: Record<string, ImageSourcePropType> = {
  default: require('../../../assets/exercises/default.png'),
  push: require('../../../assets/exercises/push.png'),
  pull: require('../../../assets/exercises/pull.png'),
  legs: require('../../../assets/exercises/legs.png'),
  custom: require('../../../assets/exercises/custom.png'),
};

export const getExerciseImageSource = (key?: string): ImageSourcePropType => {
  if (!key) {
    return sources.default;
  }
  return sources[key] ?? sources.default;
};
