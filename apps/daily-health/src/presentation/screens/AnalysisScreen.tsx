import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Polyline } from 'react-native-svg';
import { useNavigation } from '@react-navigation/native';

import { useWorkoutLogContext } from '../../application/contexts/WorkoutLogContext';
import type { WorkoutSessionLog } from '../../domain/entities/workoutLog';
import SwipeableTabContainer from '../components/SwipeableTabContainer';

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
const estimateOneRepMax = (weightKg: number, reps: number): number => {
  const safeWeight = safeNumber(weightKg);
  const safeReps = Math.max(1, Math.round(reps));
  if (safeWeight <= 0) {
    return 0;
  }
  return safeWeight * (1 + safeReps / 30);
};

const LIFT_KEYWORDS: Record<'squat' | 'bench' | 'deadlift', RegExp> = {
  squat: /(squat|스쿼트)/i,
  bench: /(bench|벤치)/i,
  deadlift: /(deadlift|데드)/i,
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

const computeSessionVolume = (session: WorkoutSessionLog): number =>
  session.exerciseLogs?.reduce((exerciseSum, exercise) => {
    const setVolume =
      exercise.setLogs?.reduce((setSum, set) => {
        const weight = safeNumber(set.actualWeightKg ?? set.targetWeightKg);
        const reps = safeNumber(set.actualReps ?? set.targetReps);
        return setSum + weight * reps;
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
          const reps = safeNumber(set.actualReps ?? set.targetReps);
          const weight = safeNumber(set.actualWeightKg ?? set.targetWeightKg);
          if (weight <= 0 || reps <= 0) {
            return max;
          }
          return Math.max(max, estimateOneRepMax(weight, reps));
        }, 0) ?? 0;
      if (bestEstimate <= 0) {
        return;
      }
      Object.entries(LIFT_KEYWORDS).forEach(([key, pattern]) => {
        if (pattern.test(exercise.name)) {
          liftMax[key as keyof typeof liftMax] = Math.max(liftMax[key as keyof typeof liftMax], bestEstimate);
          sessionLiftBest[key as keyof typeof liftMax] = Math.max(
            sessionLiftBest[key as keyof typeof liftMax],
            bestEstimate
          );
        }
      });
      if (bestEstimate > (topLiftsMap.get(exercise.name) ?? 0)) {
        topLiftsMap.set(exercise.name, bestEstimate);
      }
    });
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
  // Calculate Weekly 3-Lift Total with carry-over
  const sortedAllSessions = [...sessions].sort((a, b) => {
    const timeA = a.startedAt ?? parseDateKey(a.date).getTime();
    const timeB = b.startedAt ?? parseDateKey(b.date).getTime();
    return timeA - timeB;
  });
  const weeklyBests = new Map<string, { squat: number; bench: number; deadlift: number }>();
  const allWeeks: string[] = [];

  // 1. Group by week and find max for that week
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
          const reps = safeNumber(set.actualReps ?? set.targetReps);
          const weight = safeNumber(set.actualWeightKg ?? set.targetWeightKg);
          if (weight <= 0 || reps <= 0) {
            return max;
          }
          return Math.max(max, estimateOneRepMax(weight, reps));
        }, 0) ?? 0;

      if (bestEstimate > 0) {
        Object.entries(LIFT_KEYWORDS).forEach(([key, pattern]) => {
          if (pattern.test(exercise.name)) {
            weekBest[key as keyof typeof weekBest] = Math.max(
              weekBest[key as keyof typeof weekBest],
              bestEstimate
            );
          }
        });
      }
    });
  });

  // 2. Generate trend points with carry-over
  const currentCapacity = { squat: 0, bench: 0, deadlift: 0 };
  const dailyThreeLiftTrend: ChartPoint[] = [];

  // Sort weeks chronologically
  allWeeks.sort();

  allWeeks.forEach((weekKey) => {
    const weekBest = weeklyBests.get(weekKey)!;
    const weekDate = parseDateKey(weekKey); // Use parseDateKey to get a Date object from weekKey
    const timestamp = weekDate.getTime();

    // Update capacity if performed in this week
    if (weekBest.squat > 0) currentCapacity.squat = weekBest.squat;
    if (weekBest.bench > 0) currentCapacity.bench = weekBest.bench;
    if (weekBest.deadlift > 0) currentCapacity.deadlift = weekBest.deadlift;

    // Only add to trend if within window
    if (timestamp >= cutoff) {
      const total = currentCapacity.squat + currentCapacity.bench + currentCapacity.deadlift;
      if (total > 0) {
        const label = weekKey.slice(5).replace('-', '/');
        dailyThreeLiftTrend.push({ label, value: total, key: weekKey });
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
  };
};

const PERIOD_OPTIONS: Array<{ id: string; label: string; days: number }> = [
  { id: '1M', label: '1개월', days: 30 },
  { id: '3M', label: '3개월', days: 90 },
  { id: '6M', label: '6개월', days: 180 },
];

type TrendChartProps = {
  data: ChartPoint[];
  formatValue?: (value: number) => string;
};

const TrendChart: React.FC<TrendChartProps> = ({ data, formatValue }) => {
  if (data.length === 0) {
    return <Text style={styles.emptyHint}>표시할 데이터가 부족합니다.</Text>;
  }
  const chartWidth = 260;
  const chartHeight = 120;
  const maxValue = data.reduce((max, point) => Math.max(max, point.value), 1);
  const horizontalStep = data.length > 1 ? chartWidth / (data.length - 1) : chartWidth;
  const points = data
    .map((point, index) => {
      const x = index * horizontalStep;
      const y = chartHeight - (point.value / maxValue) * chartHeight;
      return `${x},${y}`;
    })
    .join(' ');
  const topLabel = formatValue ? formatValue(maxValue) : `${Math.round(maxValue)}`;
  const midLabel = formatValue ? formatValue(maxValue / 2) : `${Math.round(maxValue / 2)}`;

  // Show representative labels (divide into 6 parts -> 7 labels)
  const labels: string[] = [];
  if (data.length <= 7) {
    data.forEach((d) => labels.push(d.label));
  } else {
    const parts = 6;
    for (let i = 0; i <= parts; i++) {
      const index = Math.round((i / parts) * (data.length - 1));
      const label = data[index].label;
      if (labels[labels.length - 1] !== label) {
        labels.push(label);
      }
    }
  }

  return (
    <View style={styles.trendChartWrapper}>
      <View style={styles.trendChartInner}>
        <View style={styles.trendAxis}>
          <Text style={styles.trendAxisLabel}>{topLabel}</Text>
          <Text style={styles.trendAxisLabel}>{midLabel}</Text>
          <Text style={styles.trendAxisLabel}>{formatValue ? formatValue(0) : '0'}</Text>
        </View>
        <View style={styles.trendPlot}>
          <Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>
            <Polyline points={points} fill="none" stroke="#60A5FA" strokeWidth={3} strokeLinejoin="round" />
          </Svg>
        </View>
      </View>
      <View style={styles.trendLabelRow}>
        {labels.map((label, index) => (
          <Text key={`${label}-${index}`} style={styles.trendLabel}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
};

export const AnalysisScreen: React.FC = () => {
  const { sessions } = useWorkoutLogContext();
  const navigation = useNavigation();
  const [period, setPeriod] = useState('1M');
  const selectedPeriod = PERIOD_OPTIONS.find((option) => option.id === period) ?? PERIOD_OPTIONS[0];
  const metrics = useMemo(
    () => computeAnalysisMetrics(sessions, selectedPeriod.days),
    [sessions, selectedPeriod.days]
  );
  const resolveTabNavigation = (nav: any) => {
    let cursor = nav;
    for (let i = 0; i < 3; i += 1) {
      const routeNames = cursor?.getState?.()?.routeNames;
      if (Array.isArray(routeNames) && routeNames.includes('Home')) {
        return cursor;
      }
      cursor = cursor?.getParent?.();
    }
    return nav;
  };
  const tabNavigation = resolveTabNavigation(navigation as any);

  return (
    <SwipeableTabContainer currentTab="Analysis" navigation={tabNavigation}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.screenTitle}>운동 분석</Text>
              <Text style={styles.screenSubtitle}>최근 {metrics?.recentWindowDays ?? 0}일 기록 요약</Text>
            </View>
            <View style={styles.periodRow}>
              {PERIOD_OPTIONS.map((option) => (
                <Pressable
                  key={option.id}
                  style={[styles.periodChip, period === option.id && styles.periodChipActive]}
                  onPress={() => setPeriod(option.id)}
                >
                  <Text style={[styles.periodChipLabel, period === option.id && styles.periodChipLabelActive]}>
                    {option.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          {metrics ? (
            <>
              <View style={styles.section}>
                <Text style={styles.sectionTitle}>주간 볼륨</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.volumeChartRow}>
                    {metrics.weeklyVolume.length === 0 ? (
                      <Text style={styles.emptyHint}>최근 기록이 부족해요.</Text>
                    ) : (
                      metrics.weeklyVolume.map((point) => (
                        <View key={point.key ?? point.label} style={styles.volumeBarWrapper}>
                          <View style={styles.volumeBarBackground}>
                            <View
                              style={[
                                styles.volumeBarFill,
                                { height: `${Math.max(8, (point.value / metrics.weeklyVolumeMax) * 100)}%` },
                              ]}
                            />
                          </View>
                          <Text style={styles.volumeBarValue}>{formatVolume(point.value)}</Text>
                          <Text style={styles.volumeBarLabel}>{point.label}</Text>
                        </View>
                      ))
                    )}
                  </View>
                </ScrollView>
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>일별 볼륨 추세</Text>
                <TrendChart data={metrics.dailyVolumeTrend} formatValue={formatVolume} />
                <Text style={styles.chartHelperText}>운동을 수행한 날짜들의 총 볼륨 변화입니다. (휴식일 제외)</Text>
              </View>

              <View style={styles.section}>
                <Text style={styles.sectionTitle}>3대 중량 추세</Text>
                <TrendChart data={metrics.dailyThreeLiftTrend} formatValue={formatKg} />
                <Text style={styles.chartHelperText}>주간 3대 중량 합계 추이입니다. (각 주차별 최고 기록 합산)</Text>
              </View>
            </>
          ) : (
            <View style={styles.placeholderCard}>
              <Text style={styles.placeholderTitle}>아직 분석할 데이터가 없어요</Text>
              <Text style={styles.placeholderSubtitle}>운동을 기록하면 지표와 그래프가 자동으로 생성됩니다.</Text>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </SwipeableTabContainer>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050607',
  },
  scrollContent: {
    paddingBottom: 32,
  },
  headerRow: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderColor: '#0D1424',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  screenTitle: {
    color: '#F9FAFB',
    fontSize: 22,
    fontWeight: '700',
  },
  screenSubtitle: {
    marginTop: 4,
    color: '#94A3B8',
    fontSize: 13,
  },
  periodRow: {
    flexDirection: 'row',
    gap: 6,
  },
  periodChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  periodChipActive: {
    borderColor: '#3B82F6',
    backgroundColor: '#1E3A8A66',
  },
  periodChipLabel: {
    color: '#94A3B8',
    fontSize: 12,
  },
  periodChipLabelActive: {
    color: '#F9FAFB',
    fontWeight: '600',
  },
  section: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 12,
  },
  sectionTitle: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
  },
  volumeChartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    minHeight: 90,
    paddingBottom: 8,
  },
  volumeBarWrapper: {
    width: 32,
    marginRight: 6,
    alignItems: 'center',
  },
  volumeBarBackground: {
    width: '100%',
    height: 70,
    borderRadius: 4,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1F2937',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  volumeBarFill: {
    width: '100%',
    borderRadius: 4,
    backgroundColor: '#3B82F6',
  },
  volumeBarValue: {
    marginTop: 6,
    color: '#F9FAFB',
    fontSize: 10,
    fontWeight: '600',
  },
  volumeBarLabel: {
    marginTop: 2,
    fontSize: 10,
    color: '#94A3B8',
  },
  emptyHint: {
    color: '#94A3B8',
    fontSize: 13,
  },
  trendChartWrapper: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#0B1220',
  },
  trendChartInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trendAxis: {
    alignItems: 'flex-end',
    gap: 32,
  },
  trendAxisLabel: {
    color: '#9CA3AF',
    fontSize: 11,
  },
  trendPlot: {
    flex: 1,
  },
  trendLabelRow: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  trendLabel: {
    color: '#9CA3AF',
    fontSize: 11,
  },
  chartHelperText: {
    marginTop: 6,
    color: '#94A3B8',
    fontSize: 12,
  },
  placeholderCard: {
    margin: 24,
    padding: 20,
    borderRadius: 20,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  placeholderTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 6,
  },
  placeholderSubtitle: {
    color: '#94A3B8',
    fontSize: 14,
  },
});
