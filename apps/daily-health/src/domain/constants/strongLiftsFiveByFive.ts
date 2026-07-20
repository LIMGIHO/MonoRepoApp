import type { WorkoutProgram } from '../entities/program';

const DEFAULT_PROGRAM_NAMES = new Set(['StrongLifts 5x5', '5x5 베이식 프로그램']);

export const STRONGLIFTS_FIVE_BY_FIVE_NOTES: Record<string, string> = {
  squat:
    '스쿼트 5x5: 발 전체로 바닥을 밀고 무릎은 발끝 방향으로 보냅니다. 허리 중립을 유지해 평행 이하까지 앉았다가 일어납니다. 모든 세트를 성공하면 다음 세션 +2.5kg.',
  'bench-press':
    '벤치 프레스 5x5: 견갑을 모아 벤치에 고정하고 발은 바닥에 둡니다. 바를 중간 가슴까지 내린 뒤 엉덩이를 들지 말고 어깨 위로 밀어 올립니다. 성공 시 다음 세션 +2.5kg.',
  'barbell-row':
    '바벨 로우 5x5: 엉덩이를 뒤로 빼고 등을 중립으로 고정합니다. 바를 바닥에서 매회 멈춘 뒤 하복부 쪽으로 당기고, 허리가 말리면 중량을 낮춥니다. 성공 시 다음 세션 +2.5kg.',
  'overhead-press':
    '오버헤드 프레스 5x5: 엉덩이와 복부를 단단히 조여 허리가 꺾이지 않게 합니다. 바를 얼굴 가까이 수직으로 밀고 머리를 바 아래로 넣어 팔꿈치를 잠급니다. 성공 시 다음 세션 +2.5kg.',
  deadlift:
    '데드리프트 1x5: 바는 발 중앙 위에 두고 정강이가 닿을 때까지 무릎을 굽힙니다. 가슴을 들고 허리 중립을 유지한 채 바를 몸에 가깝게 당기며, 매 반복 바닥에서 다시 시작합니다. 성공 시 다음 세션 +5kg.',
};

const LEGACY_STRONGLIFTS_FIVE_BY_FIVE_NOTES: Record<string, string> = {
  squat: '스쿼트 5x5. 세션마다 2.5kg 증량.',
  'bench-press': '벤치프레스 5x5. 세션마다 2.5kg 증량.',
  'barbell-row': '바벨 로우 5x5. 세션마다 2.5kg 증량.',
  'overhead-press': '오버헤드 프레스 5x5. 세션마다 2.5kg 증량.',
  deadlift: '데드리프트 1x5. 세션마다 5kg 증량.',
};

export const refreshStrongLiftsFiveByFiveNotes = (program: WorkoutProgram): WorkoutProgram => {
  if (!program.isDefault || !DEFAULT_PROGRAM_NAMES.has(program.name)) {
    return program;
  }

  let changed = false;
  const days = program.days.map((day) => ({
    ...day,
    exercises: day.exercises.map((exercise) => {
      const presetId = exercise.presetId;
      const note = presetId ? STRONGLIFTS_FIVE_BY_FIVE_NOTES[presetId] : undefined;
      const legacyNote = presetId ? LEGACY_STRONGLIFTS_FIVE_BY_FIVE_NOTES[presetId] : undefined;
      if (!note || !legacyNote || exercise.notes !== legacyNote) {
        return exercise;
      }

      changed = true;
      return { ...exercise, notes: note };
    }),
  }));

  return changed ? { ...program, days } : program;
};
