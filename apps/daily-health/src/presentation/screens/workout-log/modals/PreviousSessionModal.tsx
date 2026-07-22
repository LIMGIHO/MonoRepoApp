import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import type { WorkoutSessionLog, WorkoutSetLog } from '../../../../domain/entities/workoutLog';
import { formatSecondsAsClock } from '../../../../domain/timeFormat';
import { getPreviousSetVisualState } from '../../../../domain/previousRecords';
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

const PREVIOUS_SET_CIRCLE_SIZE = 32;

const PreviousSetCircle: React.FC<{ set: WorkoutSetLog; isTime: boolean }> = ({ set, isTime }) => {
  const visualState = getPreviousSetVisualState(set);
  const isFailed = visualState === 'failed';

  return (
    <View style={[styles.setCircleWrapper, { width: 40, paddingHorizontal: 0, marginBottom: 0 }]}>
      <View
        style={[
          styles.setCircleButton,
          {
            width: PREVIOUS_SET_CIRCLE_SIZE,
            height: PREVIOUS_SET_CIRCLE_SIZE,
            borderRadius: PREVIOUS_SET_CIRCLE_SIZE / 2,
          },
          visualState === 'completed' && styles.setCircleButtonCompleted,
          visualState === 'failed' && styles.setCircleButtonFailed,
          visualState === 'skipped' && styles.setCircleButtonSkipped,
        ]}
      >
        <Text style={[styles.setCircleReps, isFailed && styles.setCircleRepsFailed, isTime && { fontSize: 12 }]}>
          {isTime ? formatSecondsAsClock(set.actualReps) : set.actualReps}
        </Text>
      </View>
      <Text style={[styles.setCircleWeight, isTime && styles.setCircleWeightDisabled, { marginTop: 3, fontSize: 9 }]}>
        {isTime ? '타이머' : `${formatWeight(set.actualWeightKg)}kg`}
      </Text>
    </View>
  );
};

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
        <View style={[styles.setModalCard, { maxHeight: '75%', padding: 16 }]}>
          <View style={styles.setModalHeader}>
            <View>
              <Text style={styles.setModalEyebrow}>직전 운동 기록</Text>
              <Text style={styles.setModalTitle}>{formatDisplayDate(session.date)}</Text>
            </View>
          </View>
          <Text style={[styles.setModalSubtitle, { marginTop: 4, marginBottom: 8, fontSize: 12 }]}>
            {session.dayTitle} · 수행 {durationSeconds > 0 ? formatSecondsAsClock(durationSeconds) : '-'} · 볼륨{' '}
            {Math.round(session.stats.totalVolumeKg)}kg · 세트 {session.stats.completedSets}/{session.stats.totalSets}
          </Text>

          <ScrollView style={{ marginTop: 4 }} contentContainerStyle={{ paddingBottom: 4 }}>
            {exercises.map((exercise) => {
              const isTime = exercise.metricType === 'time';
              const isFocused = focusProgramExerciseId === exercise.programExerciseId;
              return (
                <View
                  key={exercise.id}
                  style={{
                    marginBottom: 2,
                    paddingVertical: 9,
                    paddingHorizontal: 8,
                    borderLeftWidth: isFocused ? 2 : 0,
                    borderLeftColor: '#2563EB',
                    borderBottomWidth: 1,
                    borderBottomColor: '#1F2937',
                    backgroundColor: isFocused ? '#0D1728' : 'transparent',
                  }}
                >
                  <View style={[styles.exerciseHeader, { marginBottom: 6 }]}>
                    <Text style={styles.exerciseTitle}>{exercise.name}</Text>
                    <Text style={styles.exerciseMeta}>{`${exercise.setLogs.length}세트`}</Text>
                  </View>
                  <View style={[styles.setCircleGrid, { gap: 7 }]}>
                    {exercise.setLogs.map((set) => (
                      <PreviousSetCircle key={set.id} set={set} isTime={isTime} />
                    ))}
                  </View>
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
