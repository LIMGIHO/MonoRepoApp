const WORKOUT_CONTENT_GUTTER = 8;

export type WorkoutCardLayoutInput = {
  oneHandEnabled: boolean;
  primaryHand: 'left' | 'right';
};

export function getWorkoutCardMargins({
  oneHandEnabled: _oneHandEnabled,
  primaryHand: _primaryHand,
}: WorkoutCardLayoutInput): { marginLeft: number; marginRight: number } {
  return { marginLeft: 0, marginRight: 0 };
}

export function getWorkoutContentPadding(): { paddingLeft: number; paddingRight: number } {
  return { paddingLeft: WORKOUT_CONTENT_GUTTER, paddingRight: WORKOUT_CONTENT_GUTTER };
}
