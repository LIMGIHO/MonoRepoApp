export type ExerciseCardMenuAction = {
  id: 'progression' | 'remove';
  label: string;
};

type ExerciseCardMenuOptions = {
  hasProgression: boolean;
  progressionApplied: boolean;
  progressionMode?: 'tm' | 'hold';
  canRemove: boolean;
};

export const getExerciseCardMenuActions = ({
  hasProgression,
  progressionApplied,
  progressionMode,
  canRemove,
}: ExerciseCardMenuOptions): ExerciseCardMenuAction[] => {
  const actions: ExerciseCardMenuAction[] = [];

  if (hasProgression) {
    const label = progressionMode
      ? progressionMode === 'tm' ? '증량 해제' : '증량 설정'
      : progressionApplied ? '증량 취소' : '증량 적용';
    actions.push({ id: 'progression', label });
  }

  if (canRemove) {
    actions.push({ id: 'remove', label: '운동 삭제' });
  }

  return actions;
};
