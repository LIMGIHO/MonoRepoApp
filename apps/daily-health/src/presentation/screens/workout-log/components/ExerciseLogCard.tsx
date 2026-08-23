import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import type { WorkoutExerciseLog, WorkoutSetLog } from '../../../../domain/entities/workoutLog';
import type { PreviousSetRecord } from '../../../../domain/previousRecords';
import { SetCircleLayout } from '../types';
import styles from '../styles';
import { makeSetKey, formatCountdown } from '../utils/helpers';
import { getExerciseImageSource } from '../../../assets/exerciseImages';
import { calculatePlates } from '../../../../utils/plateCalculator';
import { resolveCurrentSetIndex } from './setPlateDisplay';
import { diffPlateCounts, formatPlateDiffLabel } from './platesDiff';
import { ExerciseImage } from '../../../components/ExerciseImage';
import { getExerciseCardMenuActions } from './exerciseCardMenu';
import { ExerciseCardActionSheet } from './ExerciseCardActionSheet';
import { formatSetTargetLabel } from './fiveThreeOneLabel';

type ExerciseLogCardProps = {
  exercise: WorkoutExerciseLog;
  layout: SetCircleLayout;
  onPressSet: (exerciseId: string, setId: string) => void;
  onLongPressSet: (exerciseId: string, setId: string) => void;
  onPressWeight?: (exerciseId: string, setId: string) => void;
  onApplyProgression?: (exerciseId: string) => void;
  registerSetRef: (key: string, node: View | null) => void;
  editingSetKey: string | null;
  activeSetKey: string | null;
  activeTimeSet?: {
    exerciseId: string;
    setId: string;
    remaining: number;
    duration: number;
  } | null;
  alignment: 'left' | 'right' | 'center';
  showHint?: boolean;
  previousRecords?: PreviousSetRecord[];
  onShowPreviousRecords?: (programExerciseId: string) => void;
  onRemoveExercise?: (exerciseId: string) => void;
  barbellWeight?: number;
  availablePlates?: number[];
  firstSetButtonRef?: React.Ref<View>;
  firstSetWeightRef?: React.Ref<View>;
};

export const ExerciseLogCard = React.forwardRef<View, ExerciseLogCardProps>((props, ref) => {
  const {
    exercise,
    layout,
    onPressSet,
    onLongPressSet,
    onPressWeight,
    onApplyProgression,
    registerSetRef,
    editingSetKey,
    activeSetKey,
    activeTimeSet,
    alignment,
    showHint = false,
    previousRecords,
    onShowPreviousRecords,
    onRemoveExercise,
    barbellWeight = 20,
    availablePlates,
    firstSetButtonRef,
    firstSetWeightRef,
  } = props;

  const hasPreviousRecords = Boolean(previousRecords && previousRecords.length > 0);
  const metricType = exercise.metricType ?? 'weight';
  const weightEditable = metricType !== 'time';

  // Find the next pending set to show plate calculation
  const resolveWeightForPlates = (set: WorkoutSetLog): number => {
    if (set.actualWeightKg && set.actualWeightKg > 0) {
      return set.actualWeightKg;
    }
    if (set.targetWeightKg && set.targetWeightKg > 0) {
      return set.targetWeightKg;
    }
    return 0;
  };

  // 원판은 지금 수행할 세트에만 표시한다. 모든 세트에 붙이면 글자를 키울 자리가 없다.
  const currentSetIndex = resolveCurrentSetIndex(exercise.setLogs);

  const currentSet = currentSetIndex >= 0 ? exercise.setLogs[currentSetIndex] : null;
  const currentWeight = currentSet ? resolveWeightForPlates(currentSet) : 0;
  const currentPlateCalculation =
    currentSet && metricType !== 'time' && currentWeight > 0
      ? calculatePlates(currentWeight, barbellWeight, availablePlates)
      : null;

  const previousSet = currentSetIndex > 0 ? exercise.setLogs[currentSetIndex - 1] : null;
  const previousWeight = previousSet ? resolveWeightForPlates(previousSet) : 0;
  const previousPlates =
    currentPlateCalculation && previousSet && previousWeight > 0
      ? calculatePlates(previousWeight, barbellWeight, availablePlates).plates
      : null;
  const currentPlateDiff = currentPlateCalculation
    ? diffPlateCounts(previousPlates, currentPlateCalculation.plates)
    : null;
  const currentLoadedWeightLabel =
    currentPlateCalculation && currentPlateCalculation.difference > 0
      ? `${currentPlateCalculation.loadedWeight.toFixed(1)}kg 세팅`
      : null;

  const progression = exercise.progression;
  const weightDelta = (progression?.weightDelta ?? 0) || (exercise.weightIncrementKg ?? 0);
  const repsDelta = (progression?.repsDelta ?? 0) || (exercise.repsIncrement ?? 0);
  const timeDelta = (progression?.timeDelta ?? 0) || (exercise.timeIncrementSeconds ?? 0);
  const hasProgression = weightDelta > 0 || repsDelta > 0 || timeDelta > 0;
  const progressionApplied = progression?.applied ?? false;
  // 세트 완료로 원판 안내 영역이 사라져도 원형 버튼 크기는 고정한다.
  const circleLayout = layout;

  const [menuVisible, setMenuVisible] = useState(false);
  const menuActions = getExerciseCardMenuActions({
    hasProgression,
    progressionApplied,
    progressionMode: progression?.assistanceMode,
    canRemove: Boolean(onRemoveExercise),
  });

  const handleMenuAction = (actionId: 'progression' | 'remove') => {
    setMenuVisible(false);
    if (actionId === 'progression') {
      onApplyProgression?.(exercise.id);
      return;
    }
    onRemoveExercise?.(exercise.id);
  };

  return (
    <View
      ref={ref}
      style={[
        styles.exerciseCard,
        alignment === 'left' && styles.exerciseCardAlignLeft,
        alignment === 'right' && styles.exerciseCardAlignRight,
      ]}
    >
      <View style={styles.exerciseHeader}>
        <View style={styles.exerciseHeaderLeft}>
          <ExerciseImage
            source={getExerciseImageSource(exercise.imageKey ?? undefined)}
            size={32}
            presetId={exercise.presetId}
            exerciseName={exercise.name}
          />
          <View style={styles.exerciseTitleBlock}>
            <Text style={styles.exerciseTitle}>{exercise.name}</Text>
            <Text style={styles.exerciseMeta}>{`${exercise.setLogs.length}세트`}</Text>
          </View>
        </View>
        {hasPreviousRecords || menuActions.length > 0 ? (
          <View style={styles.exerciseHeaderActions}>
            {hasPreviousRecords && onShowPreviousRecords ? (
              <Pressable
                style={styles.previousRecordsButton}
                onPress={() => onShowPreviousRecords(exercise.programExerciseId)}
                hitSlop={6}
              >
                <Text style={styles.previousRecordsButtonText}>직전 기록</Text>
              </Pressable>
            ) : null}
            {menuActions.length > 0 ? (
              <Pressable style={styles.exerciseMenuButton} onPress={() => setMenuVisible(true)} hitSlop={8}>
                <Text style={styles.exerciseMenuButtonText}>···</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      <View
        style={[
          styles.setArea,
          // 세트가 몰린 반대쪽(빈 공간)에 원판을 둔다.
          alignment === 'left' ? styles.setAreaPlatesRight : styles.setAreaPlatesLeft,
        ]}
      >
        {currentPlateDiff ? (
          <View style={styles.platePanel}>
            <Text style={styles.platePanelLabel}>{`세트 ${currentSet?.setNumber ?? ''} 원판`}</Text>
            {currentPlateDiff.length > 0 ? (
              currentPlateDiff.map((entry) => (
                <View key={entry.weight} style={styles.plateDiffRow}>
                  {entry.status !== 'same' ? (
                    <View
                      style={[
                        styles.plateDiffBadge,
                        entry.status === 'added' ? styles.plateDiffBadgeAdded : styles.plateDiffBadgeRemoved,
                      ]}
                    >
                      <Text style={styles.plateDiffBadgeText}>{entry.status === 'added' ? '+' : '−'}</Text>
                    </View>
                  ) : (
                    <View style={styles.plateDiffBadgeSpacer} />
                  )}
                  <Text
                    style={[
                      styles.setCirclePlateText,
                      entry.status === 'added' && styles.setPlateAdded,
                      entry.status === 'removed' && styles.setPlateRemoved,
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {formatPlateDiffLabel(entry)}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.setCirclePlateText}>빈 봉</Text>
            )}
            {currentLoadedWeightLabel ? (
              <Text style={styles.setCirclePlateAdjustmentText}>{currentLoadedWeightLabel}</Text>
            ) : null}
          </View>
        ) : null}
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
          const isTimerActive = activeTimeSet?.exerciseId === exercise.id && activeTimeSet?.setId === set.id;


          // Gauge calculation
          const strokeWidth = 4;
          const radius = (circleLayout.circleSize - strokeWidth) / 2;
          const circumference = 2 * Math.PI * radius;
          const progress = isTimerActive && activeTimeSet.duration > 0
            ? activeTimeSet.remaining / activeTimeSet.duration
            : 0;
          const strokeDashoffset = circumference * (1 - progress);

          return (
            <View
              key={set.id}
              ref={(node) => registerSetRef(key, node)}
              style={[
                styles.setCircleWrapper,
                {
                  width: circleLayout.circleSize + circleLayout.gap,
                  paddingHorizontal: circleLayout.gap / 2,
                  marginBottom: circleLayout.gap,
                },
              ]}
            >
              <Text style={styles.setCircleLabel}>
                {`세트 ${set.setNumber} · ${formatSetTargetLabel({ targetReps: set.targetReps, isAmrap: set.isAmrap })}`}
              </Text>
              <View style={{ position: 'relative', width: circleLayout.circleSize, height: circleLayout.circleSize }}>
                {isTimerActive ? (
                  <View style={{ position: 'absolute', top: 0, left: 0, transform: [{ rotate: '-90deg' }] }}>
                    <Svg width={circleLayout.circleSize} height={circleLayout.circleSize}>
                      <Circle
                        cx={circleLayout.circleSize / 2}
                        cy={circleLayout.circleSize / 2}
                        r={radius}
                        stroke="#E5E7EB" // Background track color
                        strokeWidth={strokeWidth}
                        fill="transparent"
                      />
                      <Circle
                        cx={circleLayout.circleSize / 2}
                        cy={circleLayout.circleSize / 2}
                        r={radius}
                        stroke="#3B82F6" // Active gauge color (blue)
                        strokeWidth={strokeWidth}
                        fill="transparent"
                        strokeDasharray={circumference}
                        strokeDashoffset={strokeDashoffset}
                        strokeLinecap="round"
                      />
                    </Svg>
                  </View>
                ) : null}

                <Pressable
                  ref={setIndex === 0 ? firstSetButtonRef : undefined}
                  style={[
                    styles.setCircleButton,
                    {
                      width: circleLayout.circleSize,
                      height: circleLayout.circleSize,
                      borderRadius: circleLayout.circleSize / 2,
                      // 타이머 동작 중일 때는 배경색을 투명하게 하거나 조정할 수 있음.
                      // 여기서는 기존 스타일 유지하되, 게이지가 위에 덮이므로 zIndex 조정 필요할 수 있음.
                      // 하지만 SVG를 absolute로 깔았으므로 버튼이 그 위에 올라오면 가려질 수 있음.
                      // SVG를 버튼 위로 올리거나(터치 문제 발생 가능), 버튼 배경을 투명하게 해야 함.
                      // 현재 구조: View(Wrapper) -> [SVG(Absolute), Pressable]
                      // Pressable이 SVG 위에 올라오면 SVG가 가려질 수 있음 (Pressable 배경색 때문).
                      // 타이머 동작 중일 때는 Pressable 배경을 투명하게 하고 내부 텍스트만 보이게 하거나,
                      // SVG를 Pressable 내부로 넣거나 해야 함.
                      // 가장 쉬운 방법: SVG를 Pressable 뒤에 두고, Pressable 배경을 투명하게(또는 반투명) 처리.
                      backgroundColor: isTimerActive ? 'transparent' : undefined,
                      borderWidth: isTimerActive ? 0 : 1, // 타이머 중일 때는 기본 테두리 제거
                    },
                    !isTimerActive && isCompleted && set.actualReps >= set.targetReps && styles.setCircleButtonCompleted,
                    !isTimerActive && isCompleted && set.actualReps < set.targetReps && styles.setCircleButtonFailed,
                    !isTimerActive && set.status === 'skipped' && styles.setCircleButtonSkipped,
                    !isTimerActive && isActive && styles.setCircleButtonActive,
                    !isTimerActive && isEditing && styles.setCircleButtonEditing,
                  ]}
                  onPress={() => onPressSet(exercise.id, set.id)}
                  onLongPress={() => onLongPressSet(exercise.id, set.id)}
                >
                  <Text
                    style={[
                      styles.setCircleReps,
                      (set.status === 'failed' || (isCompleted && set.actualReps < set.targetReps)) &&
                      styles.setCircleRepsFailed,
                      isTimerActive && { color: '#3B82F6', fontWeight: 'bold' },
                      metricType === 'time' && { fontSize: 12 }
                    ]}
                  >
                    {metricType === 'time'
                      ? isTimerActive
                        ? formatCountdown(activeTimeSet!.remaining)
                        : formatCountdown(set.actualReps)
                      : set.actualReps}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                ref={setIndex === 0 ? firstSetWeightRef : undefined}
                style={[
                  styles.setCircleWeightPill,
                  weightEditable ? styles.setCircleWeightEditable : styles.setCircleWeightStatic,
                ]}
                onPress={() => {
                  if (weightEditable) {
                    onPressWeight?.(exercise.id, set.id);
                  } else {
                    // 시간형 세트에서도 상세 설정을 열 수 있도록 지원
                    onLongPressSet?.(exercise.id, set.id);
                  }
                }}
              >
                <Text
                  style={[
                    styles.setCircleWeight,
                    !weightEditable && styles.setCircleWeightDisabled,
                  ]}
                >
                  {weightEditable ? `${set.actualWeightKg.toFixed(1)}kg` : '타이머'}
                </Text>
              </Pressable>
              {isEditing ? <View style={styles.editBadge} /> : null}
            </View>
          );
        })}
      </View>
      </View>
      {exercise.setLogs.some((set) => set.isAmrap) ? (
        <Text style={styles.setHintText}>+ 세트는 실패하지 말고 1~2회 여유를 남긴 채 가능한 만큼 수행하세요.</Text>
      ) : null}
      {showHint ? <Text style={styles.setHintText}>세트 버튼을 길게 누르면 상세 설정을 열 수 있어요.</Text> : null}
      <ExerciseCardActionSheet
        visible={menuVisible}
        exerciseName={exercise.name}
        description={exercise.notes}
        actions={menuActions}
        onAction={handleMenuAction}
        onClose={() => setMenuVisible(false)}
      />
    </View>
  );
});

export default ExerciseLogCard;
