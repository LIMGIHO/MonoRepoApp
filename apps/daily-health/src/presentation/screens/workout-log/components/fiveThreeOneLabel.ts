export const formatSetTargetLabel = (input: { targetReps: number; isAmrap?: boolean | null }): string =>
  `${input.targetReps}${input.isAmrap ? '+' : ''}`;
