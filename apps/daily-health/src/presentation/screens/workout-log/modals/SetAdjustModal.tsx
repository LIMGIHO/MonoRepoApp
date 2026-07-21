import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';

import type { WorkoutExerciseLog, WorkoutSetLog } from '../../../../domain/entities/workoutLog';
import { formatSecondsAsClock, parseClockToSeconds } from '../../../../domain/timeFormat';
import styles from '../styles';

type Props = {
  data: { exercise: WorkoutExerciseLog; setLog: WorkoutSetLog } | null;
  onChangeValue: (field: 'actualWeightKg' | 'actualReps', value: number) => void;
  onReset: () => void;
  onDismiss: () => void;
};

export const SetAdjustModal: React.FC<Props> = ({ data, onChangeValue, onReset, onDismiss }) => {
  // 시간 기반 운동은 actualReps에 초가 담기므로, 사용자에게는 분:초로 보여주고 입력받는다.
  const isTime = data?.exercise.metricType === 'time';
  const formatRepsValue = (value: number) => (isTime ? formatSecondsAsClock(value) : String(value));

  const [weightInput, setWeightInput] = useState(() => data?.setLog.actualWeightKg.toFixed(1) ?? '0.0');
  const [repsInput, setRepsInput] = useState(() => formatRepsValue(data?.setLog.actualReps ?? 0));

  const weightStep = useMemo(() => {
    if (!data) return 1;
    const increment = data.exercise.weightIncrementKg ?? null;
    return increment && increment > 0 ? increment : 1;
  }, [data]);

  useEffect(() => {
    if (!data) {
      return;
    }
    setWeightInput(data.setLog.actualWeightKg.toFixed(1));
    setRepsInput(formatRepsValue(data.setLog.actualReps));
  }, [data?.setLog.actualWeightKg, data?.setLog.actualReps, isTime]);

  if (!data) {
    return null;
  }

  const handleCommitWeight = () => {
    const parsed = Number.parseFloat(weightInput.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed >= 0) {
      const normalized = Math.round(parsed * 10) / 10;
      onChangeValue('actualWeightKg', normalized);
      setWeightInput(normalized.toFixed(1));
    } else {
      setWeightInput(data.setLog.actualWeightKg.toFixed(1));
    }
  };

  const handleCommitReps = () => {
    const parsed = isTime ? parseClockToSeconds(repsInput) : Number.parseInt(repsInput, 10);
    if (parsed != null && Number.isFinite(parsed) && parsed >= 0) {
      onChangeValue('actualReps', parsed);
      setRepsInput(formatRepsValue(parsed));
    } else {
      setRepsInput(formatRepsValue(data.setLog.actualReps));
    }
  };

  const handleAdjustLocalWeight = (delta: number) => {
    const parsed = Number.parseFloat(weightInput.replace(',', '.'));
    const base = Number.isFinite(parsed) ? parsed : data?.setLog.actualWeightKg ?? 0;
    const next = Math.max(0, Math.round((base + weightStep * delta) * 10) / 10);
    setWeightInput(next.toFixed(1));
  };

  const handleAdjustLocalReps = (delta: number) => {
    // 시간 운동은 1초씩 조절하면 번거로우니 5초 단위로 움직인다.
    const step = isTime ? 5 : 1;
    const parsed = isTime ? parseClockToSeconds(repsInput) : Number.parseInt(repsInput, 10);
    const base = parsed != null && Number.isFinite(parsed) ? parsed : data?.setLog.actualReps ?? 0;
    const next = Math.max(0, base + step * delta);
    setRepsInput(formatRepsValue(next));
  };

  const handleCommitAndClose = () => {
    handleCommitWeight();
    handleCommitReps();
    onDismiss();
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={handleCommitAndClose}>
      <View style={styles.setModalOverlay}>
        <Pressable style={styles.setModalBackdrop} onPress={handleCommitAndClose} />
        <View style={styles.setModalCard}>
          <View style={styles.setModalHeader}>
            <View>
              <Text style={styles.setModalEyebrow}>{data.exercise.name}</Text>
              <Text style={styles.setModalTitle}>세트 {data.setLog.setNumber}</Text>
            </View>
          </View>
          <Text style={styles.setModalSubtitle}>
            목표 {data.setLog.targetWeightKg.toFixed(1)}kg ·{' '}
            {isTime ? formatSecondsAsClock(data.setLog.targetReps) : `${data.setLog.targetReps}회`} · 휴식{' '}
            {formatSecondsAsClock(data.exercise.restSeconds)}
          </Text>
          <View style={styles.setModalMetricRow}>
            <View style={styles.setModalMetric}>
              <Text style={styles.setModalMetricLabel}>중량 (kg)</Text>
              <View style={styles.setModalControls}>
                <Pressable style={styles.setModalButton} onPress={() => handleAdjustLocalWeight(-1)}>
                  <Text style={styles.setModalButtonText}>-</Text>
                </Pressable>
                <TextInput
                  style={styles.setModalValueInput}
                  keyboardType="decimal-pad"
                  value={weightInput}
                  selectTextOnFocus
                  onChangeText={setWeightInput}
                  onSubmitEditing={handleCommitWeight}
                  onBlur={handleCommitWeight}
                />
                <Pressable style={styles.setModalButton} onPress={() => handleAdjustLocalWeight(1)}>
                  <Text style={styles.setModalButtonText}>+</Text>
                </Pressable>
              </View>
            </View>
      <View style={styles.setModalMetric}>
        <Text style={styles.setModalMetricLabel}>{isTime ? '시간 (분:초)' : '반복 (회)'}</Text>
        <View style={styles.setModalControls}>
          <Pressable style={styles.setModalButton} onPress={() => handleAdjustLocalReps(-1)}>
            <Text style={styles.setModalButtonText}>-</Text>
          </Pressable>
          <TextInput
            style={styles.setModalValueInput}
            keyboardType={isTime ? 'numbers-and-punctuation' : 'number-pad'}
            value={repsInput}
            selectTextOnFocus
            onChangeText={setRepsInput}
            onSubmitEditing={handleCommitReps}
            onBlur={handleCommitReps}
          />
          <Pressable style={styles.setModalButton} onPress={() => handleAdjustLocalReps(1)}>
            <Text style={styles.setModalButtonText}>+</Text>
          </Pressable>
        </View>
      </View>
          </View>
          <View style={styles.setModalActionRow}>
            <Pressable style={[styles.setModalActionButton, styles.setModalResetButton]} onPress={onReset}>
              <Text style={styles.setModalActionText}>진행 회수 초기화</Text>
            </Pressable>
            <Pressable style={[styles.setModalActionButton, styles.setModalCloseButton]} onPress={handleCommitAndClose}>
              <Text style={styles.setModalActionText}>닫기</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default SetAdjustModal;
