import { getCoachExerciseCatalog } from '../constants/coachExerciseCatalog';
import type { ProgramDay, ProgramSettings, WorkoutProgram } from '../entities/program';
import { createId } from '../../utils/id';
import type { CoachChangeRequest } from './changeRequest';

export type EditingProgramInput = {
  /** 아직 저장하지 않은 새 프로그램이면 null. */
  id: string | null;
  name: string;
  splitCount: number;
  days: ProgramDay[];
  settings: ProgramSettings;
};

const DRAFT_PROGRAM_ID = 'editing-draft';

/**
 * 편집 화면의 작업 상태를 코치가 읽을 수 있는 프로그램 형태로 만든다.
 *
 * 코치는 저장된 프로그램이 아니라 "지금 화면에 있는 내용"을 근거로 답해야 하므로,
 * 저장 여부와 무관하게 현재 편집 상태를 그대로 실어 보낸다.
 */
export const buildEditingProgram = ({
  id,
  name,
  splitCount,
  days,
  settings,
}: EditingProgramInput): WorkoutProgram => {
  const now = Date.now();
  return {
    id: id ?? DRAFT_PROGRAM_ID,
    name: name.trim() || '새 프로그램',
    splitCount,
    days,
    settings,
    createdAt: now,
    updatedAt: now,
  };
};

/**
 * 코치 제안을 편집 중인 분할 목록에 반영한다.
 *
 * 저장된 프로그램을 고치는 게 아니라 편집 상태만 바꾸므로, 사용자는 저장하기 전까지
 * 얼마든지 되돌릴 수 있다.
 */
export const applyCoachChangeToDays = (
  days: ProgramDay[],
  change: CoachChangeRequest,
  createExerciseId: () => string = () => createId('exercise'),
): ProgramDay[] => {
  if (change.type === 'question' || change.type === 'template') {
    throw new Error('이 제안은 편집 중인 프로그램에 바로 반영할 수 없습니다.');
  }

  if (change.type === 'add') {
    const targetDay = days.find((day) => day.title === change.dayTitle);
    if (!targetDay) {
      throw new Error('운동을 추가할 요일을 찾지 못했습니다.');
    }
    const addition = getCoachExerciseCatalog().find((item) => item.presetId === change.presetId);
    if (!addition) {
      throw new Error('추가할 운동을 찾지 못했습니다.');
    }
    // AI는 사용자의 실제 작업 중량을 알 수 없으므로, 추가 운동의 시작 중량을 추측하지 않는다.
    const weightKg = 0;
    const restSeconds = change.restSeconds ?? (addition.primaryMuscle === '전신' ? 150 : 90);
    return days.map((day) =>
      day.id !== targetDay.id
        ? day
        : {
          ...day,
          exercises: [
            ...day.exercises,
            {
              id: createExerciseId(),
              presetId: addition.presetId,
              name: addition.name,
              sets: change.sets,
              reps: change.reps,
              setTargets: Array.from({ length: change.sets }, () => change.reps),
              setWeights: Array.from({ length: change.sets }, () => weightKg),
              restSeconds,
              weightKg,
              imageKey: addition.imageKey,
              notes: null,
              offlineNotes: null,
              referenceResources: [],
              autoIncrementKg: addition.equipment === 'bodyweight' ? 0 : 2.5,
              metricType: 'weight',
            },
          ],
        }
    );
  }

  const targetPresetId = change.type === 'partial' ? change.presetId : change.fromPresetId;
  let changed = false;

  const nextDays = days.map((day) => ({
    ...day,
    exercises: day.exercises.map((exercise) => {
      if (exercise.presetId !== targetPresetId) {
        return exercise;
      }
      changed = true;

      if (change.type === 'partial') {
        const previousWeights = exercise.setWeights ?? [];
        const fallbackWeight = previousWeights[previousWeights.length - 1] ?? exercise.weightKg ?? 0;
        return {
          ...exercise,
          sets: change.sets,
          reps: change.reps,
          setTargets: Array.from({ length: change.sets }, () => change.reps),
          // 이미 정해둔 세트별 중량은 살리고, 늘어난 세트만 마지막 중량으로 잇는다.
          setWeights: Array.from({ length: change.sets }, (_, index) => previousWeights[index] ?? fallbackWeight),
          // 요청에 없던 항목은 건드리지 않는다. 반복만 바꿔달라고 했는데 휴식이 초기화되면 안 된다.
          restSeconds: change.restSeconds ?? exercise.restSeconds,
          autoIncrementKg: change.autoIncrementKg ?? exercise.autoIncrementKg,
        };
      }

      const replacement = getCoachExerciseCatalog().find((item) => item.presetId === change.toPresetId);
      if (!replacement) {
        throw new Error('바꿀 운동을 찾지 못했습니다.');
      }
      // 움직임만 바꾸고 세트·반복·휴식 같은 프로그래밍은 그대로 이어간다.
      return {
        ...exercise,
        presetId: replacement.presetId,
        name: replacement.name,
        imageKey: replacement.imageKey,
      };
    }),
  }));

  if (!changed) {
    throw new Error('현재 프로그램에서 변경할 운동을 찾지 못했습니다.');
  }
  return nextDays;
};
