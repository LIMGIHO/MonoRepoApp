import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import type { WorkoutSessionLog } from '../../../../domain/entities/workoutLog';
import { formatSecondsAsClock } from '../../../../domain/timeFormat';
import { findPreviousExerciseRecords } from '../../../../domain/previousRecords';
import { formatDisplayDate } from '../utils/helpers';
import styles from '../styles';

type Props = {
  session: WorkoutSessionLog | null;
  /** 이 운동을 먼저 보여준다(운동 카드에서 열었을 때). */
  focusProgramExerciseId?: string | null;
  onDismiss: () => void;
};

const formatWeight = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

export const PreviousSessionModal: React.FC<Props> = ({ session, focusProgramExerciseId, onDismiss }) => {
  if (!session) {
    return null;
  }

  const durationSeconds =
    session.endedAt != null ? Math.max(0, Math.round((session.endedAt - session.startedAt) / 1000)) : 0;

  // 방금 보던 운동을 맨 위로 올려 바로 비교할 수 있게 한다.
  const exercises = [...session.exerciseLogs].sort((left, right) => {
    if (!focusProgramExerciseId) return 0;
    const leftFocused = left.programExerciseId === focusProgramExerciseId ? -1 : 0;
    const rightFocused = right.programExerciseId === focusProgramExerciseId ? -1 : 0;
    return leftFocused - rightFocused;
  });

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onDismiss}>
      <View style={styles.setModalOverlay}>
        <Pressable style={styles.setModalBackdrop} onPress={onDismiss} />
        <View style={[styles.setModalCard, { maxHeight: '80%' }]}>
          <View style={styles.setModalHeader}>
            <View>
              <Text style={styles.setModalEyebrow}>직전 운동 기록</Text>
              <Text style={styles.setModalTitle}>{formatDisplayDate(session.date)}</Text>
            </View>
          </View>
          <Text style={styles.setModalSubtitle}>
            {session.dayTitle} · 수행 {durationSeconds > 0 ? formatSecondsAsClock(durationSeconds) : '-'} · 볼륨{' '}
            {Math.round(session.stats.totalVolumeKg)}kg · 세트 {session.stats.completedSets}/{session.stats.totalSets}
          </Text>

          <ScrollView style={{ marginTop: 12 }} contentContainerStyle={{ paddingBottom: 4 }}>
            {exercises.map((exercise) => {
              const records = findPreviousExerciseRecords(session, exercise.programExerciseId);
              const isTime = exercise.metricType === 'time';
              const isFocused = focusProgramExerciseId === exercise.programExerciseId;
              return (
                <View
                  key={exercise.id}
                  style={{
                    marginBottom: 10,
                    padding: 10,
                    borderRadius: 12,
                    backgroundColor: isFocused ? '#0B1220' : 'transparent',
                    borderWidth: 1,
                    borderColor: isFocused ? '#2563EB' : '#1F2937',
                  }}
                >
                  <Text style={{ color: '#F9FAFB', fontSize: 13, fontWeight: '700', marginBottom: 6 }}>
                    {exercise.name}
                  </Text>
                  {records.length === 0 ? (
                    <Text style={{ color: '#6B7280', fontSize: 11 }}>수행한 세트가 없어요.</Text>
                  ) : (
                    records.map((record) => (
                      <View
                        key={record.setNumber}
                        style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 3 }}
                      >
                        <Text style={{ color: '#9CA3AF', fontSize: 11, width: 44 }}>{record.setNumber}세트</Text>
                        <Text style={{ color: '#E5E7EB', fontSize: 12, fontWeight: '700' }}>
                          {isTime
                            ? formatSecondsAsClock(record.reps)
                            : `${formatWeight(record.weightKg)}kg × ${record.reps}`}
                        </Text>
                        {record.status === 'failed' ? (
                          <Text style={{ color: '#F87171', fontSize: 11, marginLeft: 8, fontWeight: '700' }}>실패</Text>
                        ) : null}
                      </View>
                    ))
                  )}
                </View>
              );
            })}
          </ScrollView>

          <View style={styles.setModalActionRow}>
            <Pressable style={[styles.setModalActionButton, styles.setModalCloseButton]} onPress={onDismiss}>
              <Text style={styles.setModalActionText}>닫기</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default PreviousSessionModal;
