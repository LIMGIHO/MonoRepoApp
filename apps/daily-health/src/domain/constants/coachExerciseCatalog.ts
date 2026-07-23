import type { TrainingEquipment } from '../entities/trainingProfile';
import { PRESET_IMAGE_KEYS } from '../exerciseImageKeys';
import { EXERCISE_PRESETS } from './exerciseCatalog';

export type CoachExerciseDefinition = {
  presetId: string;
  name: string;
  primaryMuscle: string;
  equipment: TrainingEquipment;
  imageKey: string;
};

const isSupportedEquipment = (equipment: string): equipment is TrainingEquipment =>
  ['barbell', 'machine', 'dumbbell', 'cable', 'kettlebell', 'bodyweight'].includes(equipment);

export const getCoachExerciseCatalog = (): CoachExerciseDefinition[] =>
  EXERCISE_PRESETS.flatMap((exercise) => {
    const imageKey = PRESET_IMAGE_KEYS[exercise.id];
    if (!imageKey || !isSupportedEquipment(exercise.equipment)) {
      return [];
    }

    return [{
      presetId: exercise.id,
      name: exercise.name,
      primaryMuscle: exercise.primaryMuscle,
      equipment: exercise.equipment,
      imageKey,
    }];
  });

export const getMissingCoachExerciseImages = (): Array<Pick<CoachExerciseDefinition, 'presetId' | 'name'>> =>
  EXERCISE_PRESETS.flatMap((exercise) => {
    if (PRESET_IMAGE_KEYS[exercise.id] || !isSupportedEquipment(exercise.equipment)) {
      return [];
    }
    return [{ presetId: exercise.id, name: exercise.name }];
  });
