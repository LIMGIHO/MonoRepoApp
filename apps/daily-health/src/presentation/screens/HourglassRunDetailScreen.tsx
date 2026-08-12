import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { HourglassEvent, HourglassRun } from '../../domain/hourglass/history';
import { getRunEndReason, isRunCompleted } from '../../domain/hourglass/history';
import { appStorageHourglassRepository } from '../../infrastructure/storage/appStorageHourglassRepository';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'HourglassRunDetail'>;

const eventLabel: Record<HourglassEvent['type'], string> = {
  start: '시작', pause: '일시정지', resume: '재개', complete: '완료', reset: '초기화', restart: '재시작', exit: '나가기',
};
const triggerLabel: Record<HourglassEvent['trigger'], string> = {
  button: '버튼', face_flip: '앞뒤 뒤집기', vertical_inversion: '상하 반전', system: '시스템',
};
const formatDuration = (durationMs: number): string => {
  const seconds = Math.round(Math.max(0, durationMs) / 1_000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}분 ${seconds % 60}초`;
};

export const HourglassRunDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const [run, setRun] = useState<HourglassRun | null>(null);
  const [events, setEvents] = useState<HourglassEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const [storedRun, storedEvents] = await Promise.all([
        appStorageHourglassRepository.getRun(route.params.runId),
        appStorageHourglassRepository.getEvents(route.params.runId),
      ]);
      setRun(storedRun);
      setEvents(storedEvents);
    } catch (cause) {
      console.warn('[HourglassRunDetailScreen] detail load failed', cause);
      setError('기록 상세를 불러오지 못했어요.');
    }
  }, [route.params.runId]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const deleteRun = () => {
    if (run && run.endedAt === null) {
      Alert.alert('아직 진행 중이에요', '끝나지 않은 알람은 지울 수 없어요. 먼저 초기화하거나 끝내주세요.');
      return;
    }
    Alert.alert('알람 기록 삭제', '이 모래시계 기록과 이벤트를 기기에서 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제', style: 'destructive', onPress: () => {
          appStorageHourglassRepository.deleteRun(route.params.runId)
            .then(() => navigation.goBack())
            .catch((cause) => {
              console.warn('[HourglassRunDetailScreen] delete failed', cause);
              setError('삭제하지 못했어요. 다시 시도해 주세요.');
            });
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        {error && <Text style={styles.error}>{error}</Text>}
        {!error && !run && <Text style={styles.empty}>기록을 찾을 수 없어요.</Text>}
        {run && <>
          <View style={styles.summary}>
            <Text style={styles.result}>{isRunCompleted(run) ? '완료한 알람' : '중단한 알람'}</Text>
            <Text style={styles.duration}>목표 {formatDuration(run.plannedDurationMs)}</Text>
            <Text style={styles.meta}>실제 진행 {formatDuration(run.activeElapsedMs)} · {new Date(run.startedAt).toLocaleString('ko-KR')}</Text>
            <Text style={styles.meta}>시작 방법: {triggerLabel[run.startTrigger]}{getRunEndReason(events) ? ` · 종료: ${eventLabel[getRunEndReason(events)!]}` : ''}</Text>
          </View>
          <Text style={styles.timelineTitle}>이벤트 기록</Text>
          {events.map((event) => (
            <View key={event.id} style={styles.eventRow}>
              <View style={styles.eventDot} />
              <View style={styles.eventContent}>
                <Text style={styles.eventTitle}>{eventLabel[event.type]} · {triggerLabel[event.trigger]}</Text>
                <Text style={styles.eventMeta}>{new Date(event.occurredAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} · 남은 시간 {formatDuration(event.remainingMs)}</Text>
              </View>
            </View>
          ))}
          <Pressable onPress={deleteRun} style={styles.deleteButton}><Text style={styles.deleteText}>이 기록 삭제</Text></Pressable>
        </>}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#050607' },
  content: { padding: 20, paddingBottom: 36 },
  summary: { padding: 18, backgroundColor: '#111827', borderRadius: 16 },
  result: { color: '#B7F7D0', fontSize: 17, fontWeight: '700' },
  duration: { color: '#FFFFFF', fontSize: 25, fontWeight: '800', marginTop: 6 },
  meta: { color: '#9CA3AF', fontSize: 13, lineHeight: 20, marginTop: 9 },
  timelineTitle: { color: '#FFFFFF', fontSize: 19, fontWeight: '700', marginTop: 28, marginBottom: 10 },
  eventRow: { flexDirection: 'row', minHeight: 62 },
  eventDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#27AE60', marginTop: 5, marginRight: 14 },
  eventContent: { flex: 1, borderBottomWidth: 1, borderBottomColor: '#1F2937', paddingBottom: 13 },
  eventTitle: { color: '#F3FFF8', fontSize: 15, fontWeight: '600' },
  eventMeta: { color: '#9CA3AF', fontSize: 12, marginTop: 5 },
  deleteButton: { marginTop: 28, borderWidth: 1, borderColor: '#B91C1C', padding: 15, borderRadius: 12, alignItems: 'center' },
  deleteText: { color: '#FCA5A5', fontWeight: '700' },
  empty: { color: '#9CA3AF', textAlign: 'center', marginTop: 36 },
  error: { color: '#FCA5A5', textAlign: 'center', marginTop: 36 },
});
