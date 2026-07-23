import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View, StyleSheet } from 'react-native';

import type { ProgramExercise } from '../../domain/entities/program';
import { suggestSetWeights } from '../../domain/oneRepMax';

type Props = {
  exercise: ProgramExercise | null;
  minPlateWeight?: number;
  onApply: (setWeights: number[]) => void;
  onDismiss: () => void;
};

const resolveRepsPerSet = (exercise: ProgramExercise): number[] => {
  if (exercise.setTargets && exercise.setTargets.length === exercise.sets) {
    return exercise.setTargets;
  }
  return Array.from({ length: exercise.sets }, () => exercise.reps);
};

const formatWeight = (value: number): string => (Number.isInteger(value) ? String(value) : value.toFixed(1));

/**
 * 1RM(추정 최고 중량)을 입력하면 각 세트의 목표 반복 수에 맞춰 무게를 제안한다.
 * 적용 후에도 세트별 무게는 기존 입력칸에서 그대로 개별 수정할 수 있다.
 */
export const OneRepMaxSuggestModal: React.FC<Props> = ({ exercise, minPlateWeight, onApply, onDismiss }) => {
  const [oneRepMaxInput, setOneRepMaxInput] = useState('');

  const repsPerSet = useMemo(() => (exercise ? resolveRepsPerSet(exercise) : []), [exercise]);
  const oneRepMax = Number.parseFloat(oneRepMaxInput.replace(',', '.'));
  const hasValidOneRepMax = Number.isFinite(oneRepMax) && oneRepMax > 0;
  const step = minPlateWeight && minPlateWeight > 0 ? minPlateWeight : 0.5;
  const suggested = hasValidOneRepMax ? suggestSetWeights(oneRepMax, repsPerSet, step) : [];

  if (!exercise) {
    return null;
  }

  const handleApply = () => {
    if (!hasValidOneRepMax) {
      return;
    }
    onApply(suggested);
    setOneRepMaxInput('');
  };

  const handleDismiss = () => {
    setOneRepMaxInput('');
    onDismiss();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleDismiss}>
      <Pressable style={styles.backdrop} onPress={handleDismiss}>
        <Pressable style={styles.content} onPress={(event) => event.stopPropagation()}>
          <Text style={styles.eyebrow}>{exercise.name}</Text>
          <Text style={styles.title}>1RM로 세트 중량 제안</Text>
          <Text style={styles.subtitle}>
            1RM(1회 최고 중량)을 입력하면 각 세트의 목표 반복에 맞춰 무게를 제안해요. 적용한 뒤에도 세트별로 따로
            수정할 수 있어요.
          </Text>
          <TextInput
            style={styles.input}
            value={oneRepMaxInput}
            onChangeText={setOneRepMaxInput}
            keyboardType="decimal-pad"
            placeholder="예: 100"
            placeholderTextColor="#6B7280"
            autoFocus
            selectTextOnFocus
          />

          {hasValidOneRepMax ? (
            <ScrollView style={styles.preview} contentContainerStyle={{ gap: 6 }}>
              {repsPerSet.map((reps, index) => (
                <View key={index} style={styles.previewRow}>
                  <Text style={styles.previewLabel}>
                    {index + 1}세트 · 목표 {reps}회
                  </Text>
                  <Text style={styles.previewValue}>{formatWeight(suggested[index])}kg</Text>
                </View>
              ))}
            </ScrollView>
          ) : null}

          <View style={styles.actions}>
            <Pressable style={styles.button} onPress={handleDismiss}>
              <Text style={styles.buttonText}>취소</Text>
            </Pressable>
            <Pressable
              style={[styles.button, styles.buttonPrimary, !hasValidOneRepMax && styles.buttonDisabled]}
              onPress={handleApply}
              disabled={!hasValidOneRepMax}
            >
              <Text style={styles.buttonText}>적용</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  content: {
    width: '100%',
    maxHeight: '80%',
    backgroundColor: '#0F172A',
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  eyebrow: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '600',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  subtitle: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 18,
  },
  input: {
    backgroundColor: '#111827',
    color: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
  },
  preview: {
    maxHeight: 220,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111827',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  previewLabel: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  previewValue: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#1F2937',
  },
  buttonPrimary: {
    backgroundColor: '#FF6B35',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});

export default OneRepMaxSuggestModal;
