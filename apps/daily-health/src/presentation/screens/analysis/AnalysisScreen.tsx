import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useWorkoutLogContext } from '../../../application/contexts/WorkoutLogContext';
import SwipeableTabContainer from '../../components/SwipeableTabContainer';
import WeeklyVolumeBars from './components/WeeklyVolumeBars';
import ConsistencyHeatmap from './components/ConsistencyHeatmap';
import TrendChart from './components/TrendChart';
import { analysisStyles as styles } from './styles';
import { computeAnalysisMetrics, formatKg, formatVolume, type ChartPoint } from './useAnalysisMetrics';

const PERIOD_OPTIONS: Array<{ id: string; label: string; days: number }> = [
  { id: '3M', label: '3개월', days: 90 },
  { id: '6M', label: '6개월', days: 180 },
  { id: '1Y', label: '1년', days: 365 },
  { id: '3Y', label: '3년', days: 365 * 3 },
  { id: '5Y', label: '5년', days: 365 * 5 },
];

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

const SectionWrapper: React.FC<{ title: string; helper?: string; children: React.ReactNode }> = ({ title, helper, children }) => (
  <View style={styles.section}>
    <Text style={styles.sectionTitle}>{title}</Text>
    {children}
    {helper ? <Text style={styles.chartHelperText}>{helper}</Text> : null}
  </View>
);

export const AnalysisScreen: React.FC = () => {
  const { sessions } = useWorkoutLogContext();
  const navigation = useNavigation();
  const [period, setPeriod] = useState('3M');
  const selectedPeriod = PERIOD_OPTIONS.find((option) => option.id === period) ?? PERIOD_OPTIONS[0]!;
  const metrics = useMemo(
    () => computeAnalysisMetrics(sessions, selectedPeriod.days),
    [sessions, selectedPeriod.days]
  );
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
              <SectionWrapper title="주간 볼륨">
                <WeeklyVolumeBars data={metrics.weeklyVolume as ChartPoint[]} maxValue={metrics.weeklyVolumeMax} />
              </SectionWrapper>

              <SectionWrapper title="운동 일관성" helper="색상이 밝을수록 운동 강도가 높았습니다.">
                <ConsistencyHeatmap data={metrics.consistency} days={metrics.recentWindowDays} />
              </SectionWrapper>

              <SectionWrapper title="일별 볼륨 추세" helper="운동을 수행한 날짜들의 총 볼륨 변화입니다. (휴식일 제외)">
                <TrendChart data={metrics.dailyVolumeTrend} formatValue={formatVolume} />
              </SectionWrapper>

              <SectionWrapper title="3대 중량 추세" helper="주간 3대 중량 합계 추이입니다. (각 주차별 최고 기록 합산, 1RM은 Epley 공식 적용)">
                <TrendChart data={metrics.dailyThreeLiftTrend} formatValue={formatKg} yMaxHeadroomRatio={0.15} yMaxRoundStep="auto" />
              </SectionWrapper>

              <SectionWrapper title="스쿼트 1RM 추세" helper="주간 최고 1RM을 표시합니다. (Epley 공식)">
                <TrendChart data={metrics.dailyThreeLiftByType.squat} formatValue={formatKg} yMaxHeadroomRatio={0.15} yMaxRoundStep="auto" />
              </SectionWrapper>

              <SectionWrapper title="벤치프레스 1RM 추세" helper="주간 최고 1RM을 표시합니다. (Epley 공식)">
                <TrendChart data={metrics.dailyThreeLiftByType.bench} formatValue={formatKg} yMaxHeadroomRatio={0.15} yMaxRoundStep="auto" />
              </SectionWrapper>

              <SectionWrapper title="데드리프트 1RM 추세" helper="주간 최고 1RM을 표시합니다. (Epley 공식)">
                <TrendChart data={metrics.dailyThreeLiftByType.deadlift} formatValue={formatKg} yMaxHeadroomRatio={0.15} yMaxRoundStep="auto" />
              </SectionWrapper>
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

export default AnalysisScreen;
