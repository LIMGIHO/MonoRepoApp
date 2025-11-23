import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';

import type { WorkoutExerciseLog, WorkoutSetLog } from '../../../../domain/entities/workoutLog';
import styles from '../styles';

type Props = {
  data: { exercise: WorkoutExerciseLog; setLog: WorkoutSetLog } | null;
  onAdjust: (field: 'actualWeightKg' | 'actualReps', delta: number) => void;
  onChangeValue: (field: 'actualWeightKg' | 'actualReps', value: number) => void;
  onReset: () => void;
  onDismiss: () => void;
};

export const SetAdjustModal: React.FC<Props> = ({ data, onAdjust, onChangeValue, onReset, onDismiss }) => {
  const [weightInput, setWeightInput] = useState(() => data?.setLog.actualWeightKg.toFixed(1) ?? '0.0');
  const [repsInput, setRepsInput] = useState(() => String(data?.setLog.actualReps ?? 0));

  useEffect(() => {
    if (!data) {
      return;
    }
    setWeightInput(data.setLog.actualWeightKg.toFixed(1));
    setRepsInput(String(data.setLog.actualReps));
  }, [data?.setLog.actualWeightKg, data?.setLog.actualReps]);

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
    const parsed = Number.parseInt(repsInput, 10);
    if (Number.isFinite(parsed) && parsed >= 0) {
      onChangeValue('actualReps', parsed);
      setRepsInput(String(parsed));
    } else {
      setRepsInput(String(data.setLog.actualReps));
    }
  };

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onDismiss}>
      <View style={styles.setModalOverlay}>
        <Pressable style={styles.setModalBackdrop} onPress={onDismiss} />
        <View style={styles.setModalCard}>
          <View style={styles.setModalHeader}>
            <View>
              <Text style={styles.setModalEyebrow}>{data.exercise.name}</Text>
              <Text style={styles.setModalTitle}>세트 {data.setLog.setNumber}</Text>
            </View>
          </View>
          <Text style={styles.setModalSubtitle}>
            목표 {data.setLog.targetWeightKg.toFixed(1)}kg · {data.setLog.targetReps}회
          </Text>
          <View style={styles.setModalMetricRow}>
            <View style={styles.setModalMetric}>
              <Text style={styles.setModalMetricLabel}>중량 (kg)</Text>
              <View style={styles.setModalControls}>
                <Pressable style={styles.setModalButton} onPress={() => onAdjust('actualWeightKg', -1)}>
                  <Text style={styles.setModalButtonText}>-</Text>
                </Pressable>
                <TextInput
                  style={styles.setModalValueInput}
                  keyboardType="decimal-pad"
                  value={weightInput}
                  onChangeText={setWeightInput}
                  onSubmitEditing={handleCommitWeight}
                  onBlur={handleCommitWeight}
                />
                <Pressable style={styles.setModalButton} onPress={() => onAdjust('actualWeightKg', 1)}>
                  <Text style={styles.setModalButtonText}>+</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.setModalMetric}>
              <Text style={styles.setModalMetricLabel}>반복 (회)</Text>
              <View style={styles.setModalControls}>
                <Pressable style={styles.setModalButton} onPress={() => onAdjust('actualReps', -1)}>
                  <Text style={styles.setModalButtonText}>-</Text>
                </Pressable>
                <TextInput
                  style={styles.setModalValueInput}
                  keyboardType="number-pad"
                  value={repsInput}
                  onChangeText={setRepsInput}
                  onSubmitEditing={handleCommitReps}
                  onBlur={handleCommitReps}
                />
                <Pressable style={styles.setModalButton} onPress={() => onAdjust('actualReps', 1)}>
                  <Text style={styles.setModalButtonText}>+</Text>
                </Pressable>
              </View>
            </View>
          </View>
          <View style={styles.setModalActionRow}>
            <Pressable style={[styles.setModalActionButton, styles.setModalResetButton]} onPress={onReset}>
              <Text style={styles.setModalActionText}>진행 회수 초기화</Text>
            </Pressable>
            <Pressable style={[styles.setModalActionButton, styles.setModalCloseButton]} onPress={onDismiss}>
              <Text style={styles.setModalActionText}>닫기</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default SetAdjustModal;
