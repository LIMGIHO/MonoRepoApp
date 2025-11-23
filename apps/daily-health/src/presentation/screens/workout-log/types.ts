export type SetCircleLayout = {
  columns: number;
  gap: number;
  circleSize: number;
};

export type RestTimerState = {
  exerciseId: string;
  exerciseName: string;
  setId: string;
  duration: number;
  secondsRemaining: number;
  expiresAt: number;
};

export type EditingSetState = { exerciseId: string; setId: string } | null;
