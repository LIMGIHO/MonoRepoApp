import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import type { WorkoutExerciseLog, WorkoutSetLog } from '../../../../domain/entities/workoutLog';
import { SetCircleLayout } from '../types';
import styles from '../styles';
import { makeSetKey } from '../utils/helpers';
import { getExerciseImageSource } from '../../../assets/exerciseImages';

type ExerciseLogCardProps = {
  exercise: WorkoutExerciseLog;
  layout: SetCircleLayout;
  onPressSet: (exerciseId: string, setId: string) => void;
  onLongPressSet: (exerciseId: string, setId: string) => void;
  onPressWeight?: (exerciseId: string, setId: string) => void;
  registerSetRef: (key: string, node: View | null) => void;
  editingSetKey: string | null;
  activeSetKey: string | null;
  alignment: 'left' | 'right' | 'center';
  showHint?: boolean;
  onRemoveExercise?: (exerciseId: string) => void;
};

export const ExerciseLogCard: React.FC<ExerciseLogCardProps> = (props) => {
  const {
    exercise,
    layout,
    onPressSet,
    onLongPressSet,
    onPressWeight,
    registerSetRef,
    editingSetKey,
    activeSetKey,
    alignment,
    showHint = false,
    onRemoveExercise,
  } = props;
  const metricType = exercise.metricType ?? 'weight';
  return (
  <View
    style={[
      styles.exerciseCard,
      alignment === 'left' && styles.exerciseCardAlignLeft,
      alignment === 'right' && styles.exerciseCardAlignRight,
    ]}
  >
    <View style={styles.exerciseHeader}>
      <View style={styles.exerciseHeaderLeft}>
        <Image source={getExerciseImageSource(exercise.imageKey ?? undefined)} style={styles.exerciseImage} />
        <Text style={styles.exerciseTitle}>{exercise.name}</Text>
      </View>
      <View style={styles.exerciseHeaderRight}>
        <Text style={styles.exerciseMeta}>기본 휴식 {exercise.restSeconds}s</Text>
        {onRemoveExercise ? (
          <Pressable style={styles.exerciseRemoveButton} onPress={() => onRemoveExercise(exercise.id)}>
            <Text style={styles.exerciseRemoveText}>삭제</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
    <View
      style={[
        styles.setCircleGrid,
        alignment === 'left' && styles.setCircleGridLeft,
        alignment === 'right' && styles.setCircleGridRight,
      ]}
    >
      {exercise.setLogs.map((set: WorkoutSetLog, setIndex: number) => {
        const key = makeSetKey(exercise.id, set.id);
        const isEditing = editingSetKey === key;
        const isActive = activeSetKey === key;
        const isCompleted = set.status === 'completed';
        return (
          <View
            key={set.id}
            ref={(node) => registerSetRef(key, node)}
            style={[
              styles.setCircleWrapper,
              {
                width: `${100 / layout.columns}%`,
                paddingHorizontal: layout.gap / 2,
                marginBottom: layout.gap,
              },
            ]}
          >
            <Text style={styles.setCircleLabel}>세트 {set.setNumber}</Text>
            <Pressable
              style={[
                styles.setCircleButton,
                {
                  width: layout.circleSize,
                  height: layout.circleSize,
                  borderRadius: layout.circleSize / 2,
                },
                isCompleted && set.actualReps >= set.targetReps && styles.setCircleButtonCompleted,
                isCompleted && set.actualReps < set.targetReps && styles.setCircleButtonFailed,
                set.status === 'skipped' && styles.setCircleButtonSkipped,
                isActive && styles.setCircleButtonActive,
                isEditing && styles.setCircleButtonEditing,
              ]}
              onPress={() => onPressSet(exercise.id, set.id)}
              onLongPress={() => onLongPressSet(exercise.id, set.id)}
            >
              <Text
                style={[
                  styles.setCircleReps,
                  (set.status === 'failed' || (isCompleted && set.actualReps < set.targetReps)) &&
                    styles.setCircleRepsFailed,
                ]}
              >
                {metricType === 'time'
                  ? `${set.actualReps}s`
                  : set.actualReps}
              </Text>
            </Pressable>
            <Pressable
              disabled={metricType !== 'weight'}
              style={[
                styles.setCircleWeightPill,
                metricType === 'weight' ? styles.setCircleWeightEditable : styles.setCircleWeightStatic,
              ]}
              onPress={() => {
                if (metricType === 'weight') {
                  onPressWeight?.(exercise.id, set.id);
                }
              }}
            >
              <Text
                style={[
                  styles.setCircleWeight,
                  metricType !== 'weight' && styles.setCircleWeightDisabled,
                ]}
              >
                {metricType === 'weight'
                  ? `${set.actualWeightKg.toFixed(1)}kg`
                  : metricType === 'reps'
                    ? '체중'
                    : '타이머'}
              </Text>
            </Pressable>
            {isEditing ? <View style={styles.editBadge} /> : null}
          </View>
        );
      })}
    </View>
    {showHint ? <Text style={styles.setHintText}>세트 버튼을 길게 누르면 상세 설정을 열 수 있어요.</Text> : null}
    {exercise.notes ? <Text style={styles.exerciseNote}>{exercise.notes}</Text> : null}
  </View>
  );
};

export default ExerciseLogCard;
