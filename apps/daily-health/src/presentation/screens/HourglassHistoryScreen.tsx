import React, { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { HourglassRun } from '../../domain/hourglass/history';
import { isRunCompleted, summarizeRuns } from '../../domain/hourglass/history';
import { appStorageHourglassRepository } from '../../infrastructure/storage/appStorageHourglassRepository';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'HourglassHistory'>;
type CalendarMode = 'month' | 'week';

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const startOfDay = (date: Date): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const addDays = (date: Date, days: number): Date => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const dateKey = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const formatDuration = (durationMs: number): string => {
  const seconds = Math.max(0, Math.round(durationMs / 1_000));
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = seconds % 60;
  return hours > 0
    ? `${hours}시간 ${minutes}분 ${remainingSeconds}초`
    : `${minutes}분 ${remainingSeconds}초`;
};

const periodFor = (visibleDate: Date, mode: CalendarMode): { start: Date; end: Date } => {
  if (mode === 'week') {
    const start = addDays(startOfDay(visibleDate), -visibleDate.getDay());
    return { start, end: addDays(start, 7) };
  }
  const first = new Date(visibleDate.getFullYear(), visibleDate.getMonth(), 1);
  const start = addDays(first, -first.getDay());
  return { start, end: addDays(start, 42) };
};

export const HourglassHistoryScreen: React.FC<Props> = ({ navigation }) => {
  const today = useMemo(() => startOfDay(new Date()), []);
  const [mode, setMode] = useState<CalendarMode>('month');
  const [visibleDate, setVisibleDate] = useState(today);
  const [selectedDate, setSelectedDate] = useState(today);
  const [runs, setRuns] = useState<HourglassRun[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const period = useMemo(() => periodFor(visibleDate, mode), [mode, visibleDate]);

  const loadRuns = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      appStorageHourglassRepository.initialize();
      setRuns(await appStorageHourglassRepository.getRunsBetween(period.start.getTime(), period.end.getTime()));
    } catch (cause) {
      console.warn('[HourglassHistoryScreen] history load failed', cause);
      setError('기록을 불러오지 못했어요. 다시 시도해 주세요.');
    } finally {
      setLoading(false);
    }
  }, [period.end, period.start]);

  useFocusEffect(useCallback(() => { void loadRuns(); }, [loadRuns]));


  const runsByDate = useMemo(() => runs.reduce<Record<string, HourglassRun[]>>((result, run) => {
    const key = dateKey(new Date(run.startedAt));
    (result[key] ??= []).push(run);
    return result;
  }, {}), [runs]);
  const selectedRuns = runsByDate[dateKey(selectedDate)] ?? [];
  // 아직 끝나지 않은 회차를 지우면 타이머는 계속 도는데 기록만 사라져 어긋난다.
  const deletableRuns = selectedRuns.filter((run) => run.endedAt !== null);
  const selectedSummary = summarizeRuns(selectedRuns);
  const cells = useMemo(() => {
    const count = mode === 'month' ? 42 : 7;
    return Array.from({ length: count }, (_, index) => addDays(period.start, index));
  }, [mode, period.start]);

  const deleteSelectedDate = useCallback(async (targets: HourglassRun[]) => {
    try {
      setError(null);
      appStorageHourglassRepository.initialize();
      for (const run of targets) {
        await appStorageHourglassRepository.deleteRun(run.id);
      }
      await loadRuns();
    } catch (cause) {
      console.warn('[HourglassHistoryScreen] history delete failed', cause);
      setError('기록을 지우지 못했어요. 다시 시도해 주세요.');
    }
  }, [loadRuns]);

  // 되돌릴 수 없는 동작이라 어느 날짜의 몇 개가 지워지는지 밝히고 한 번 더 묻는다.
  const confirmDeleteSelectedDate = useCallback(() => {
    if (deletableRuns.length === 0) return;
    const label = selectedDate.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
    const targets = deletableRuns;
    Alert.alert(
      `${label} 기록 삭제`,
      `이 날짜의 모래시계 기록 ${targets.length}개를 지웁니다. 되돌릴 수 없어요.`,
      [
        { text: '취소', style: 'cancel' },
        { text: '삭제', style: 'destructive', onPress: () => { void deleteSelectedDate(targets); } },
      ],
    );
  }, [deletableRuns, deleteSelectedDate, selectedDate]);

  const movePeriod = (direction: -1 | 1) => {
    const days = mode === 'month'
      ? new Date(visibleDate.getFullYear(), visibleDate.getMonth() + direction, 1)
      : addDays(visibleDate, direction * 7);
    setVisibleDate(days);
    setSelectedDate(days);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.toolbar}>
          <Pressable accessibilityLabel="이전 기간" onPress={() => movePeriod(-1)}><Text style={styles.navigation}>‹</Text></Pressable>
          <Text style={styles.title}>{mode === 'month'
            ? `${visibleDate.getFullYear()}년 ${visibleDate.getMonth() + 1}월`
            : `${period.start.getMonth() + 1}/${period.start.getDate()} – ${addDays(period.end, -1).getMonth() + 1}/${addDays(period.end, -1).getDate()}`}</Text>
          <Pressable accessibilityLabel="다음 기간" onPress={() => movePeriod(1)}><Text style={styles.navigation}>›</Text></Pressable>
        </View>
        <View style={styles.modeControls}>
          {(['month', 'week'] as const).map((nextMode) => (
            <Pressable key={nextMode} onPress={() => setMode(nextMode)} style={[styles.modeButton, mode === nextMode && styles.modeButtonActive]}>
              <Text style={[styles.modeButtonText, mode === nextMode && styles.modeButtonTextActive]}>{nextMode === 'month' ? '월간' : '주간'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.weekLabels}>{DAY_LABELS.map((label) => <Text key={label} style={styles.weekLabel}>{label}</Text>)}</View>
        <View style={styles.grid}>
          {cells.map((date) => {
            const key = dateKey(date);
            const dayRuns = runsByDate[key] ?? [];
            const selected = key === dateKey(selectedDate);
            const outsideMonth = mode === 'month' && date.getMonth() !== visibleDate.getMonth();
            return (
              <Pressable key={key} onPress={() => setSelectedDate(date)} style={[styles.dayCell, selected && styles.dayCellSelected]}>
                <Text style={[styles.dayNumber, outsideMonth && styles.dayNumberMuted]}>{date.getDate()}</Text>
                {dayRuns.length > 0 && <View style={styles.dotRow}>{dayRuns.slice(0, 3).map((run) => <View key={run.id} style={[styles.dot, isRunCompleted(run) ? styles.dotCompleted : styles.dotStopped]} />)}</View>}
              </Pressable>
            );
          })}
        </View>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>{selectedDate.toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' })}</Text>
          <Text style={styles.summaryText}>알람 {selectedSummary.roundCount} · 완료 {selectedSummary.completedCount} · 물리 뒤집기 {selectedSummary.physicalFlipCount}</Text>
          <Text style={styles.summaryText}>총 진행 {formatDuration(selectedSummary.activeElapsedMs)}</Text>
        </View>
        {loading && <Text style={styles.empty}>기록을 불러오는 중입니다.</Text>}
        {error && <Pressable onPress={() => void loadRuns()}><Text style={styles.error}>{error}</Text></Pressable>}
        {!loading && !error && selectedRuns.length === 0 && <Text style={styles.empty}>이 날짜에는 모래시계 기록이 없어요.</Text>}
        {selectedRuns.map((run) => (
          <Pressable key={run.id} style={styles.runCard} onPress={() => navigation.navigate('HourglassRunDetail', { runId: run.id })}>
            <View>
              <Text style={styles.runTitle}>{isRunCompleted(run) ? '완료' : '중단'} · 목표 {formatDuration(run.plannedDurationMs)}</Text>
              <Text style={styles.runText}>{new Date(run.startedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 시작 · 실제 {formatDuration(run.activeElapsedMs)}</Text>
            </View>
            <Text style={styles.detailArrow}>›</Text>
          </Pressable>
        ))}
        {deletableRuns.length > 0 && (
          <Pressable
            accessibilityLabel="이 날짜 기록 삭제"
            onPress={confirmDeleteSelectedDate}
            style={styles.dangerButton}
          >
            <Text style={styles.dangerButtonText}>이 날짜 기록 삭제</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#050607' },
  content: { padding: 20, paddingBottom: 36 },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  navigation: { color: '#B7F7D0', fontSize: 38, lineHeight: 42, paddingHorizontal: 8 },
  modeControls: { flexDirection: 'row', alignSelf: 'center', marginVertical: 14, borderRadius: 10, backgroundColor: '#111827', padding: 3 },
  modeButton: { paddingHorizontal: 18, paddingVertical: 8, borderRadius: 8 },
  modeButtonActive: { backgroundColor: '#27AE60' },
  modeButtonText: { color: '#9CA3AF', fontWeight: '600' },
  modeButtonTextActive: { color: '#04140A' },
  weekLabels: { flexDirection: 'row' },
  weekLabel: { width: '14.285%', textAlign: 'center', color: '#6B7280', fontSize: 12, marginBottom: 6 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', borderTopWidth: 1, borderLeftWidth: 1, borderColor: '#1F2937' },
  dayCell: { width: '14.285%', height: 57, borderRightWidth: 1, borderBottomWidth: 1, borderColor: '#1F2937', alignItems: 'center', paddingTop: 6 },
  dayCellSelected: { backgroundColor: '#17452C' },
  dayNumber: { color: '#F3FFF8', fontSize: 14 },
  dayNumberMuted: { color: '#4B5563' },
  dotRow: { flexDirection: 'row', gap: 3, marginTop: 7 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  dotCompleted: { backgroundColor: '#27AE60' },
  dotStopped: { backgroundColor: '#F59E0B' },
  summaryCard: { backgroundColor: '#111827', borderRadius: 14, padding: 16, marginTop: 18 },
  summaryTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '700', marginBottom: 8 },
  summaryText: { color: '#D1D5DB', fontSize: 14, lineHeight: 21 },
  empty: { color: '#9CA3AF', textAlign: 'center', marginVertical: 28 },
  error: { color: '#FCA5A5', textAlign: 'center', marginVertical: 28 },
  runCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#111827', borderRadius: 14, padding: 16, marginTop: 10 },
  runTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  runText: { color: '#9CA3AF', fontSize: 13, marginTop: 6 },
  detailArrow: { color: '#B7F7D0', fontSize: 30 },
  dangerButton: { marginTop: 28, borderWidth: 1, borderColor: '#7F1D1D', borderRadius: 12, alignItems: 'center', paddingVertical: 14 },
  dangerButtonText: { color: '#FCA5A5', fontSize: 15, fontWeight: '700' },
});
