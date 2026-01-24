import { EXERCISE_PRESETS } from '../../../domain/constants/exerciseCatalog';
import type { WorkoutSessionLog } from '../../../domain/entities/workoutLog';

const createUtcDate = (year: number, month: number, day: number): Date => new Date(Date.UTC(year, month, day));
const parseDateKey = (value: string): Date => {
  const [year, month, day] = value.split('-').map((token) => Number.parseInt(token, 10));
  return createUtcDate(year, (month ?? 1) - 1, day ?? 1);
};
const startOfWeek = (date: Date): Date => {
  const weekday = (date.getUTCDay() + 6) % 7;
  return createUtcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - weekday);
};
const formatDateKey = (date: Date): string => date.toISOString().slice(0, 10);
const safeNumber = (value?: number | null): number => (Number.isFinite(value) ? (value as number) : 0);
// Epley formula: 1RM = weight * (1 + reps / 30)
const estimateOneRepMax = (weightKg: number, reps: number): number => {
  const safeWeight = safeNumber(weightKg);
  const safeReps = Math.max(1, Math.round(reps));
  if (safeWeight <= 0) {
    return 0;
  }
  return safeWeight * (1 + safeReps / 30);
};

const normalizeExerciseName = (value: string): string =>
  value.toLowerCase().replace(/[\s\-_./()]+/g, '');

const LIFT_KEYWORDS: Record<'squat' | 'bench' | 'deadlift', string[]> = {
  squat: ['squat', 'backsquat', 'frontsquat', 'barbellsquat', '스쿼트', '백스쿼트', '프론트스쿼트', '바벨스쿼트'],
  bench: ['benchpress', 'barbellbench', 'bench', '벤치프레스', '벤치', '바벨벤치'],
  deadlift: ['deadlift', 'barbelldeadlift', '데드리프트', '데드'],
};

const resolveLiftKey = (exerciseName: string): keyof typeof LIFT_KEYWORDS | null => {
  const normalized = normalizeExerciseName(exerciseName);
  for (const [key, keywords] of Object.entries(LIFT_KEYWORDS)) {
    if (keywords.some((keyword) => normalized.includes(normalizeExerciseName(keyword)))) {
      return key as keyof typeof LIFT_KEYWORDS;
    }
  }
  return null;
};

const intensityScoreMap: Record<string, number> = {
  easy: 4,
  normal: 6,
  hard: 8,
  extreme: 9,
};

type ChartPoint = { label: string; value: number; key?: string };
type LiftHighlight = { name: string; weight: number };

type AnalysisMetrics = {
  recentWindowDays: number;
  totalRecentVolume: number;
  weeklyVolume: ChartPoint[];
  weeklyVolumeMax: number;
  threeLiftTotal: number;
  liftBreakdown: Array<{ label: string; value: number }>;
  topLifts: LiftHighlight[];
  avgIntensityLabel: string;
  dailyVolumeTrend: ChartPoint[];
  dailyThreeLiftTrend: ChartPoint[];
  dailyThreeLiftByType: {
    squat: ChartPoint[];
    bench: ChartPoint[];
    deadlift: ChartPoint[];
  };
  muscleSplit: Record<string, number>;
  consistency: Record<string, number>; // dateKey -> intensity (0-4)
};

const MUSCLE_GROUPS = ['가슴', '등', '하체', '어깨', '팔', '코어'] as const;
const MUSCLE_MAPPING: Record<string, string> = {
  '대흉근': '가슴', '가슴': '가슴',
  '광배근': '등', '등': '등',
  '대퇴사두': '하체', '햄스트링': '하체', '둔근': '하체', '하체': '하체',
  '삼각근': '어깨', '어깨': '어깨',
  '이두': '팔', '삼두': '팔', '팔': '팔',
  '복근': '코어', '코어': '코어',
};

const getMuscleGroup = (exerciseName: string): string => {
  const preset = EXERCISE_PRESETS.find(p => p.name === exerciseName || exerciseName.includes(p.name));
  if (preset) {
    return MUSCLE_MAPPING[preset.primaryMuscle] || '기타';
  }
  for (const [key, group] of Object.entries(MUSCLE_MAPPING)) {
    if (exerciseName.includes(key)) return group;
  }
  return '기타';
};

const formatKg = (value: number): string => `${Math.round(value * 10) / 10}kg`;
const formatVolume = (value: number): string => `${Math.round(value / 100) / 10}k`;

const describeIntensity = (score: number): string => {
  if (score >= 8) {
    return '강하게 진행';
  }
  if (score >= 6) {
    return '적정 강도';
  }
  if (score > 0) {
    return '가벼운 세션';
  }
  return '데이터 없음';
};

const computeSetWork = (metricType: string, weightKg: number, repsOrSeconds: number): number => {
  const weight = safeNumber(weightKg);
  const reps = safeNumber(repsOrSeconds);
  if (metricType === 'weight') {
    return weight * reps;
  }

  // 기록 방식이 reps/time인 세션도 "방금 완료한 세션"이 분석에 반영되도록
  // 중량이 0이면 reps/seconds를 기반으로 대략적인 작업량을 계산한다.
  if (weight > 0) {
    return weight * reps;
  }
  // Scale factor: kg*reps 볼륨과 스케일을 맞추기 위한 보정치(차트/일관성 계산용)
  return reps * 10;
};

const computeSessionVolume = (session: WorkoutSessionLog): number =>
  session.exerciseLogs?.reduce((exerciseSum, exercise) => {
    const metricType = exercise.metricType ?? 'weight';
    const setVolume =
      exercise.setLogs?.reduce((setSum, set) => {
        // 분석 그래프는 "실제로 수행한 세트" 기준으로 계산 (pending/skip 제외)
        if (set.status !== 'completed') {
          return setSum;
        }
        return setSum + computeSetWork(metricType, set.actualWeightKg, set.actualReps);
      }, 0) ?? 0;
    return exerciseSum + setVolume;
  }, 0) ?? 0;

const computeAnalysisMetrics = (sessions: WorkoutSessionLog[], windowDays: number): AnalysisMetrics | null => {
  if (!sessions.length) {
    return null;
  }
  const recentWindowDays = windowDays;
  const cutoff = Date.now() - recentWindowDays * 24 * 60 * 60 * 1000;
  const recentSessions = sessions.filter((session) => {
    const timestamp = session.startedAt ?? parseDateKey(session.date).getTime();
    return timestamp >= cutoff;
  });
  if (recentSessions.length === 0) {
    return null;
  }

  let totalRecentVolume = 0;
  const weeklyVolume = new Map<string, number>();
  const dailyVolume = new Map<string, number>();
  const dailyThreeLift = new Map<string, { squat: number; bench: number; deadlift: number }>();
  const liftMax: Record<'squat' | 'bench' | 'deadlift', number> = {
    squat: 0,
    bench: 0,
    deadlift: 0,
  };
  const topLiftsMap = new Map<string, number>();
  const muscleVolumeMap = new Map<string, number>();
  const consistencyMap: Record<string, number> = {};

  let intensityTotal = 0;
  let intensityCount = 0;

  recentSessions.forEach((session) => {
    const volume = computeSessionVolume(session);
    totalRecentVolume += volume;
    const sessionDate = parseDateKey(session.date);
    const weekKey = formatDateKey(startOfWeek(sessionDate));
    weeklyVolume.set(weekKey, (weeklyVolume.get(weekKey) ?? 0) + volume);
    const dateKey = formatDateKey(sessionDate);
    dailyVolume.set(dateKey, (dailyVolume.get(dateKey) ?? 0) + volume);
    const currentLiftTotals =
      dailyThreeLift.get(dateKey) ?? { squat: 0, bench: 0, deadlift: 0 };
    const sessionLiftBest: { squat: number; bench: number; deadlift: number } = {
      squat: 0,
      bench: 0,
      deadlift: 0,
    };

    if (session.perceivedIntensity) {
      const score = intensityScoreMap[session.perceivedIntensity];
      if (score) {
        intensityTotal += score;
        intensityCount += 1;
      }
    }

    session.exerciseLogs?.forEach((exercise) => {
      const bestEstimate =
        exercise.setLogs?.reduce((max, set) => {
          if (set.status !== 'completed') {
            return max;
          }
          const reps = safeNumber(set.actualReps);
          const weight = safeNumber(set.actualWeightKg);
          if (weight <= 0 || reps <= 0) {
            return max;
          }
          return Math.max(max, estimateOneRepMax(weight, reps));
        }, 0) ?? 0;
      if (bestEstimate <= 0) {
        return;
      }
      const liftKey = resolveLiftKey(exercise.name);
      if (liftKey) {
        liftMax[liftKey] = Math.max(liftMax[liftKey], bestEstimate);
        sessionLiftBest[liftKey] = Math.max(sessionLiftBest[liftKey], bestEstimate);
      }
      if (bestEstimate > (topLiftsMap.get(exercise.name) ?? 0)) {
        topLiftsMap.set(exercise.name, bestEstimate);
      }

      const exerciseVolume = exercise.setLogs?.reduce((sum, set) => {
        if (set.status !== 'completed') {
          return sum;
        }
        return sum + computeSetWork(exercise.metricType ?? 'weight', set.actualWeightKg, set.actualReps);
      }, 0) ?? 0;
      const muscle = getMuscleGroup(exercise.name);
      if (MUSCLE_GROUPS.includes(muscle as any)) {
        muscleVolumeMap.set(muscle, (muscleVolumeMap.get(muscle) ?? 0) + exerciseVolume);
      }
    });

    let level = 0;
    if (volume > 20000) level = 4;
    else if (volume > 10000) level = 3;
    else if (volume > 5000) level = 2;
    else if (volume > 0) level = 1;
    consistencyMap[dateKey] = Math.max(consistencyMap[dateKey] ?? 0, level);

    dailyThreeLift.set(dateKey, {
      squat: Math.max(currentLiftTotals.squat, sessionLiftBest.squat),
      bench: Math.max(currentLiftTotals.bench, sessionLiftBest.bench),
      deadlift: Math.max(currentLiftTotals.deadlift, sessionLiftBest.deadlift),
    });
  });

  const weeklyVolumePoints = [...weeklyVolume.entries()]
    .sort((a, b) => (a[0] > b[0] ? 1 : -1))
    .map(([dateKey, value]) => ({ label: dateKey.slice(5).replace('-', '/'), value, key: dateKey }));
  const weeklyVolumeMax = weeklyVolumePoints.reduce((max, point) => Math.max(max, point.value), 1);

  const dailyVolumeTrend = [...dailyVolume.entries()]
    .sort((a, b) => (a[0] > b[0] ? 1 : -1))
    .map(([dateKey, value]) => ({ label: dateKey.slice(5).replace('-', '/'), value, key: dateKey }))
    .filter((item) => item.value > 0);

  const sortedAllSessions = [...sessions].sort((a, b) => {
    const timeA = a.startedAt ?? parseDateKey(a.date).getTime();
    const timeB = b.startedAt ?? parseDateKey(b.date).getTime();
    return timeA - timeB;
  });
  const weeklyBests = new Map<string, { squat: number; bench: number; deadlift: number }>();
  const allWeeks: string[] = [];

  sortedAllSessions.forEach((session) => {
    const sessionDate = parseDateKey(session.date);
    const weekKey = formatDateKey(startOfWeek(sessionDate));

    if (!weeklyBests.has(weekKey)) {
      weeklyBests.set(weekKey, { squat: 0, bench: 0, deadlift: 0 });
      allWeeks.push(weekKey);
    }
    const weekBest = weeklyBests.get(weekKey)!;

    session.exerciseLogs?.forEach((exercise) => {
      const bestEstimate =
        exercise.setLogs?.reduce((max, set) => {
          if (set.status !== 'completed') {
            return max;
          }
          const reps = safeNumber(set.actualReps);
          const weight = safeNumber(set.actualWeightKg);
          if (weight <= 0 || reps <= 0) {
            return max;
          }
          return Math.max(max, estimateOneRepMax(weight, reps));
        }, 0) ?? 0;

      if (bestEstimate > 0) {
        const liftKey = resolveLiftKey(exercise.name);
        if (liftKey) {
          weekBest[liftKey] = Math.max(weekBest[liftKey], bestEstimate);
        }
      }
    });
  });

  const currentCapacity = { squat: 0, bench: 0, deadlift: 0 };
  const dailyThreeLiftTrend: ChartPoint[] = [];
  const dailyThreeLiftByType = {
    squat: [] as ChartPoint[],
    bench: [] as ChartPoint[],
    deadlift: [] as ChartPoint[],
  };

  allWeeks.sort();

  allWeeks.forEach((weekKey) => {
    const weekBest = weeklyBests.get(weekKey)!;
    const weekDate = parseDateKey(weekKey);
    const timestamp = weekDate.getTime();

    if (weekBest.squat > 0) currentCapacity.squat = weekBest.squat;
    if (weekBest.bench > 0) currentCapacity.bench = weekBest.bench;
    if (weekBest.deadlift > 0) currentCapacity.deadlift = weekBest.deadlift;

    if (timestamp >= cutoff) {
      const total = currentCapacity.squat + currentCapacity.bench + currentCapacity.deadlift;
      if (total > 0) {
        const label = weekKey.slice(5).replace('-', '/');
        dailyThreeLiftTrend.push({ label, value: total, key: weekKey });
        if (currentCapacity.squat > 0) {
          dailyThreeLiftByType.squat.push({ label, value: currentCapacity.squat, key: weekKey });
        }
        if (currentCapacity.bench > 0) {
          dailyThreeLiftByType.bench.push({ label, value: currentCapacity.bench, key: weekKey });
        }
        if (currentCapacity.deadlift > 0) {
          dailyThreeLiftByType.deadlift.push({ label, value: currentCapacity.deadlift, key: weekKey });
        }
      }
    }
  });

  return {
    recentWindowDays,
    totalRecentVolume,
    weeklyVolume: weeklyVolumePoints,
    weeklyVolumeMax,
    threeLiftTotal: liftMax.squat + liftMax.bench + liftMax.deadlift,
    liftBreakdown: [
      { label: '스쿼트', value: liftMax.squat },
      { label: '벤치', value: liftMax.bench },
      { label: '데드', value: liftMax.deadlift },
    ],
    topLifts: [...topLiftsMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, weight]) => ({ name, weight })),
    avgIntensityLabel: describeIntensity(intensityCount ? intensityTotal / intensityCount : 0),
    dailyVolumeTrend,
    dailyThreeLiftTrend,
    dailyThreeLiftByType,
    muscleSplit: Object.fromEntries(muscleVolumeMap),
    consistency: consistencyMap,
  };
};

export {
  createUtcDate,
  parseDateKey,
  startOfWeek,
  formatDateKey,
  safeNumber,
  estimateOneRepMax,
  formatKg,
  formatVolume,
  describeIntensity,
  MUSCLE_GROUPS,
  computeAnalysisMetrics,
};
export type { AnalysisMetrics, ChartPoint };
