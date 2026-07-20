export type ExerciseCardMenuAction = {
  id: 'progression' | 'description' | 'remove';
  label: string;
};

type ExerciseCardMenuOptions = {
  hasProgression: boolean;
  progressionApplied: boolean;
  canRemove: boolean;
};

export const getExerciseCardMenuActions = ({
  hasProgression,
  progressionApplied,
  canRemove,
}: ExerciseCardMenuOptions): ExerciseCardMenuAction[] => {
  const actions: ExerciseCardMenuAction[] = [];

  if (hasProgression) {
    actions.push({ id: 'progression', label: progressionApplied ? '증량 취소' : '증량 적용' });
  }

  actions.push({ id: 'description', label: '운동 설명' });

  if (canRemove) {
    actions.push({ id: 'remove', label: '운동 삭제' });
  }

  return actions;
};
