import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import type { HourglassStartTrigger } from '../../domain/hourglass/history';
import type { HourglassRoundBoard, HourglassRoundStatus } from '../../domain/hourglass/recentRuns';
import { getEmptyHint } from './hourglassEmptyHint';

type Props = {
  board: HourglassRoundBoard;
  notice?: string | null;
  faceFlipEnabled: boolean;
  verticalInversionEnabled: boolean;
};

const TRIGGER_LABEL: Record<HourglassStartTrigger, string> = {
  button: '● 버튼',
  face_flip: '⟳ 앞뒤',
  vertical_inversion: '⟲ 상하',
};

const STATUS_LABEL: Record<HourglassRoundStatus, string> = {
  running: '진행 중',
  completed: '✓',
  stopped: '✗ 중단',
};

const formatClock = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const formatPlanned = (durationMs: number): string => {
  const seconds = Math.max(0, Math.round(durationMs / 1_000));
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = seconds % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}시간 ${minutes}분` : `${hours}시간`;
  }
  if (minutes > 0) {
    return remainingSeconds > 0 ? `${minutes}분 ${remainingSeconds}초` : `${minutes}분`;
  }
  return `${remainingSeconds}초`;
};

export const HourglassRecentRuns: React.FC<Props> = ({
  board,
  notice,
  faceFlipEnabled,
  verticalInversionEnabled,
}) => {
  const hint = getEmptyHint(faceFlipEnabled, verticalInversionEnabled);

  return (
  <View style={styles.container}>
    <Text style={styles.heading}>오늘 {board.totalRounds}번 완료</Text>
    {notice
      ? <Text style={styles.notice}>{notice}</Text>
      : board.entries.length === 0
        ? (
          <View>
            <Text style={styles.hintTitle}>{hint.title}</Text>
            {hint.detail && <Text style={styles.hintDetail}>{hint.detail}</Text>}
          </View>
        )
        : (
          <ScrollView showsVerticalScrollIndicator={false}>
            {board.entries.map((entry) => (
              <View key={entry.run.id} style={styles.row}>
                <Text style={styles.round}>{entry.roundNumber}번째</Text>
                <Text style={styles.clock}>{formatClock(entry.run.startedAt)}</Text>
                <Text style={styles.planned}>{formatPlanned(entry.run.plannedDurationMs)}</Text>
                <Text style={styles.trigger}>{TRIGGER_LABEL[entry.run.startTrigger]}</Text>
                <Text style={entry.status === 'completed' ? styles.statusDone : styles.status}>
                  {STATUS_LABEL[entry.status]}
                </Text>
              </View>
            ))}
          </ScrollView>
        )}
  </View>
  );
};

const styles = StyleSheet.create({
  // 화면 하단 고정 영역이라 기록이 많아도 타이머 UI를 밀어내지 않게 높이를 묶는다.
  container: {
    width: '100%',
    maxHeight: 168,
    borderTopWidth: 1,
    borderTopColor: '#1F2937',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 8,
  },
  heading: { color: '#F3FFF8', fontSize: 15, fontWeight: '700', marginBottom: 8 },
  hintTitle: { color: '#B7F7D0', fontSize: 13, fontWeight: '600', paddingTop: 2 },
  hintDetail: { color: '#9CA3AF', fontSize: 12, lineHeight: 18, marginTop: 4 },
  notice: { color: '#FDE68A', fontSize: 12, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  round: { color: '#9CA3AF', fontSize: 13, width: 52 },
  clock: { color: '#D1D5DB', fontSize: 13, fontVariant: ['tabular-nums'], width: 52 },
  planned: { color: '#D1D5DB', fontSize: 13, flex: 1 },
  trigger: { color: '#9CA3AF', fontSize: 12, width: 62 },
  status: { color: '#9CA3AF', fontSize: 12, textAlign: 'right', width: 52 },
  statusDone: { color: '#6EE7A8', fontSize: 12, textAlign: 'right', width: 52 },
});
