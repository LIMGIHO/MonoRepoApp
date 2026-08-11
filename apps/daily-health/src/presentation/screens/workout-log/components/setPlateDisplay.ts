import type { WorkoutSetLog } from '../../../../domain/entities/workoutLog';

/**
 * 지금 수행할 세트의 인덱스를 찾는다.
 * 완료·실패·건너뜀은 모두 "이미 지나간 세트"로 본다.
 */
export const resolveCurrentSetIndex = (setLogs: WorkoutSetLog[]): number =>
  setLogs.findIndex((set) => set.status === 'pending');
