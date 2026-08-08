import { EXERCISE_PRESETS } from './exerciseCatalog';

export type ExerciseDetail = {
  primaryTargets: string[];
  secondaryTargets: string[];
  purpose: string;
  safetyCue: string;
};

const detailsByPresetId: Record<string, ExerciseDetail> = {
  running: {
    primaryTargets: ['심폐 지구력'],
    secondaryTargets: ['종아리근', '대퇴사두근', '둔근'],
    purpose: '지속적인 유산소 능력과 하체 지구력을 기르는 운동입니다.',
    safetyCue: '속도와 경사는 천천히 올리고, 관절 통증이 느껴지면 멈추세요.',
  },
  squat: {
    primaryTargets: ['대퇴사두근', '대둔근'],
    secondaryTargets: ['내전근', '척추기립근', '코어'],
    purpose: '무릎과 엉덩관절을 함께 펴는 하체 복합 운동입니다.',
    safetyCue: '발 전체로 지면을 누르고, 허리를 중립으로 유지한 채 무릎이 발끝 방향을 따르게 하세요.',
  },
  'front-squat': {
    primaryTargets: ['대퇴사두근', '대둔근'],
    secondaryTargets: ['상부 등', '코어', '내전근'],
    purpose: '앞쪽에 든 바벨을 지지하며 하체와 몸통 안정성을 기르는 스쿼트입니다.',
    safetyCue: '팔꿈치를 높게 유지하고 가슴이 무너지지 않게 하며, 허리는 중립으로 유지하세요.',
  },
  'bench-press': {
    primaryTargets: ['대흉근'],
    secondaryTargets: ['삼두근', '전면 삼각근'],
    purpose: '수평 밀기 힘과 상체 프레스 능력을 기르는 복합 운동입니다.',
    safetyCue: '견갑을 벤치에 안정적으로 고정하고, 바는 통제된 궤도로 내리세요.',
  },
  'incline-bench': {
    primaryTargets: ['대흉근 상부'],
    secondaryTargets: ['전면 삼각근', '삼두근'],
    purpose: '기울어진 각도에서 상체의 수평 밀기 힘을 기르는 프레스 운동입니다.',
    safetyCue: '어깨가 과하게 앞으로 말리지 않게 견갑을 고정하고, 통증 없는 범위에서 움직이세요.',
  },
  deadlift: {
    primaryTargets: ['대둔근', '햄스트링'],
    secondaryTargets: ['대퇴사두근', '척추기립근', '전완'],
    purpose: '바닥에서 중량을 들어 올리며 후면 사슬과 전신 힘을 기르는 힙 힌지 운동입니다.',
    safetyCue: '복압을 유지해 척추를 중립으로 만들고, 바벨을 몸 가까이에서 움직이세요.',
  },
  'overhead-press': {
    primaryTargets: ['전면 삼각근', '측면 삼각근'],
    secondaryTargets: ['삼두근', '상부 승모근', '코어'],
    purpose: '머리 위로 미는 힘과 어깨 안정성을 기르는 수직 프레스 운동입니다.',
    safetyCue: '갈비뼈가 들리지 않게 몸통에 힘을 주고, 어깨 통증이 있으면 범위를 줄이세요.',
  },
  'pull-up': {
    primaryTargets: ['광배근'],
    secondaryTargets: ['상완이두근', '중부·하부 승모근', '전완'],
    purpose: '자기 체중을 당기며 수직 당기기 힘을 기르는 운동입니다.',
    safetyCue: '반동 대신 어깨를 아래로 안정시킨 뒤 당기고, 목을 앞으로 빼지 마세요.',
  },
  'barbell-row': {
    primaryTargets: ['광배근', '중부 등'],
    secondaryTargets: ['후면 삼각근', '상완이두근', '척추기립근'],
    purpose: '몸통을 지지하며 수평 당기기 힘과 등 두께를 기르는 운동입니다.',
    safetyCue: '허리를 중립으로 고정하고, 상체 반동이 아니라 팔꿈치를 뒤로 보내며 당기세요.',
  },
  'lat-pulldown': {
    primaryTargets: ['광배근'],
    secondaryTargets: ['상완이두근', '중부·하부 승모근', '후면 삼각근'],
    purpose: '수직 당기기 패턴과 등 근육 사용을 익히는 머신 운동입니다.',
    safetyCue: '바를 목 뒤가 아닌 윗가슴 쪽으로 당기고, 몸통을 과하게 젖히지 마세요.',
  },
  'romanian-deadlift': {
    primaryTargets: ['햄스트링', '대둔근'],
    secondaryTargets: ['척추기립근', '내전근'],
    purpose: '엉덩관절을 접고 펴며 후면 사슬을 강화하는 힙 힌지 운동입니다.',
    safetyCue: '무릎은 살짝 굽힌 채 엉덩이를 뒤로 보내고, 허리 굽힘으로 범위를 늘리지 마세요.',
  },
  'hip-thrust': {
    primaryTargets: ['대둔근'],
    secondaryTargets: ['햄스트링', '대퇴사두근', '코어'],
    purpose: '엉덩관절 폄 힘을 집중적으로 기르는 둔근 중심 운동입니다.',
    safetyCue: '정점에서 갈비뼈와 골반을 과하게 벌리지 말고, 허리 과신전을 피하세요.',
  },
  'dumbbell-bench': {
    primaryTargets: ['대흉근'],
    secondaryTargets: ['삼두근', '전면 삼각근'],
    purpose: '각 팔을 독립적으로 밀며 가슴과 프레스 안정성을 기르는 운동입니다.',
    safetyCue: '덤벨을 천천히 내리고, 어깨 앞쪽 통증이 없는 범위에서 움직이세요.',
  },
  'shoulder-lateral-raise': {
    primaryTargets: ['측면 삼각근'],
    secondaryTargets: ['극상근', '상부 승모근'],
    purpose: '어깨를 옆으로 드는 힘과 어깨 폭을 기르는 보조 운동입니다.',
    safetyCue: '팔꿈치를 살짝 굽히고 반동이나 과도한 으쓱임 없이 가볍게 들어 올리세요.',
  },
  'bicep-curl': {
    primaryTargets: ['상완이두근'],
    secondaryTargets: ['상완근', '전완근'],
    purpose: '팔꿈치 굽힘 힘을 기르는 이두근 보조 운동입니다.',
    safetyCue: '팔꿈치를 몸통 옆에 두고, 허리 반동으로 바벨을 들어 올리지 마세요.',
  },
  'tricep-pushdown': {
    primaryTargets: ['상완삼두근'],
    secondaryTargets: ['전완근'],
    purpose: '팔꿈치를 펴는 힘을 기르는 삼두근 케이블 운동입니다.',
    safetyCue: '팔꿈치를 옆구리에 고정하고, 어깨를 앞으로 내밀지 않은 채 팔꿈치만 펴세요.',
  },
  plank: {
    primaryTargets: ['복횡근', '복직근'],
    secondaryTargets: ['복사근', '둔근', '어깨 안정근'],
    purpose: '몸통이 흔들리지 않도록 버티는 코어 안정성 운동입니다.',
    safetyCue: '머리부터 골반까지 일직선을 유지하고, 허리가 처지거나 엉덩이가 들리면 시간을 줄이세요.',
  },
  'leg-raise': {
    primaryTargets: ['복직근'],
    secondaryTargets: ['엉덩관절 굽힘근', '복사근'],
    purpose: '골반을 통제하며 복부 앞쪽의 긴장을 기르는 코어 운동입니다.',
    safetyCue: '허리가 바닥에서 뜨지 않게 범위를 조절하고, 반동으로 다리를 올리지 마세요.',
  },
  'farmer-walk': {
    primaryTargets: ['전완·악력', '승모근'],
    secondaryTargets: ['코어', '둔근', '종아리근'],
    purpose: '중량을 들고 걷으며 악력, 자세, 전신 안정성을 기르는 운반 운동입니다.',
    safetyCue: '몸을 곧게 세우고 짧고 안정적으로 걸으며, 한쪽으로 기울지 않게 하세요.',
  },
};

const presetIdByName = new Map(EXERCISE_PRESETS.map((exercise) => [exercise.name, exercise.id]));

const getPresetIdFromDisplayName = (name?: string | null): string | undefined => {
  const normalizedName = name?.trim();
  if (!normalizedName) {
    return undefined;
  }

  const exactPresetId = presetIdByName.get(normalizedName);
  if (exactPresetId) {
    return exactPresetId;
  }

  // 기존 운동 기록은 FSL을 별도 운동명으로 저장했으므로, 원본 리프트 이름으로 되돌려 설명을 찾는다.
  const baseLiftName = normalizedName.replace(/\s+(?:FSL|첫\s*세트\s*보충)\s+5(?:×|x|X)\s*5\s*$/, '');
  return presetIdByName.get(baseLiftName);
};

export const getExerciseDetail = (input: {
  presetId?: string | null;
  name?: string | null;
}): ExerciseDetail | null => {
  if (input.presetId && detailsByPresetId[input.presetId]) {
    return detailsByPresetId[input.presetId];
  }

  const presetId = getPresetIdFromDisplayName(input.name);
  return presetId ? detailsByPresetId[presetId] ?? null : null;
};
