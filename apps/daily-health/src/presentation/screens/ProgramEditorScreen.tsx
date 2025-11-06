import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useProgramContext } from '../../application/contexts/ProgramContext';
import type {
  ExerciseReference,
  PresetExercise,
  ProgramDay,
  ProgramExercise,
  ProgramSettings,
  WorkoutProgram,
} from '../../domain/entities/program';
import { createId } from '../../utils/id';
import { NumericStepper } from '../components/NumericStepper';
import { OptionPills } from '../components/OptionPills';
import { ToggleRow } from '../components/ToggleRow';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'ProgramEditor'>;

const AVAILABLE_EXTENSION_SECONDS = [30, 45, 60, 90, 120];

const cloneReference = (reference: ExerciseReference): ExerciseReference => ({
  ...reference,
});

const cloneExercise = (exercise: ProgramExercise): ProgramExercise => ({
  ...exercise,
  referenceResources: exercise.referenceResources.map(cloneReference),
});

const cloneDay = (day: ProgramDay, order: number): ProgramDay => ({
  id: createId('day'),
  title: day.title,
  order,
  exercises: day.exercises.map(cloneExercise),
});

const buildEmptyDay = (order: number): ProgramDay => ({
  id: createId('day'),
  title: `Day ${order + 1}`,
  order,
  exercises: [],
});

const ensureDays = (splitCount: number, current: ProgramDay[]): ProgramDay[] => {
  const normalized = current
    .slice(0, splitCount)
    .map((day, index) => ({
      ...day,
      order: index,
      title: day.title.trim().length > 0 ? day.title : `Day ${index + 1}`,
      exercises: day.exercises.map(cloneExercise),
    }));

  if (normalized.length === splitCount) {
    return normalized;
  }

  const result: ProgramDay[] = [...normalized];
  for (let i = normalized.length; i < splitCount; i += 1) {
    result.push(buildEmptyDay(i));
  }

  return result;
};

const createExerciseFromPreset = (preset: PresetExercise): ProgramExercise => ({
  id: createId('exercise'),
  presetId: preset.id,
  name: preset.name,
  sets: 3,
  reps: preset.primaryMuscle === '전신' ? 5 : 8,
  restSeconds: preset.primaryMuscle === '전신' ? 150 : 90,
  weightKg: preset.equipment === 'bodyweight' ? 0 : 20,
  notes: preset.description ?? null,
  offlineNotes: null,
  referenceResources: [],
  autoIncrementKg: preset.equipment === 'bodyweight' ? 0 : 2.5,
});

const createCustomExercise = (name: string): ProgramExercise => ({
  id: createId('exercise'),
  customId: createId('custom'),
  name,
  sets: 3,
  reps: 10,
  restSeconds: 90,
  weightKg: 0,
  notes: null,
  offlineNotes: '',
  referenceResources: [],
  autoIncrementKg: 0,
});

const cloneSettings = (settings: ProgramSettings): ProgramSettings => ({
  feedback: {
    voiceCues: settings.feedback.voiceCues,
    haptics: settings.feedback.haptics,
    hapticIntensity: settings.feedback.hapticIntensity,
  },
  rest: {
    autoStart: settings.rest.autoStart,
    defaultSeconds: settings.rest.defaultSeconds,
    backgroundNotifications: settings.rest.backgroundNotifications,
    extensionSeconds: [...settings.rest.extensionSeconds],
  },
  oneHand: {
    enabled: settings.oneHand.enabled,
    primaryHand: settings.oneHand.primaryHand,
  },
  autoProgressionEnabled: settings.autoProgressionEnabled,
});

const moveItem = <T,>(items: T[], from: number, to: number): T[] => {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) {
    return items;
  }
  const clone = [...items];
  const [removed] = clone.splice(from, 1);
  clone.splice(to, 0, removed);
  return clone;
};

export const ProgramEditorScreen: React.FC<Props> = ({ navigation, route }) => {
  const { programId } = route.params ?? {};
  const { programs, presets, createProgram, updateProgram, removeProgram, defaultSettings } = useProgramContext();

  const existingProgram = useMemo<WorkoutProgram | undefined>(
    () => programs.find((program) => program.id === programId),
    [programId, programs]
  );

  const baseSettings = useMemo(
    () => cloneSettings(existingProgram?.settings ?? defaultSettings),
    [defaultSettings, existingProgram]
  );

  const [name, setName] = useState(existingProgram?.name ?? '');
  const [splitCount, setSplitCount] = useState(existingProgram?.splitCount ?? 3);
  const [days, setDays] = useState<ProgramDay[]>(
    ensureDays(existingProgram?.splitCount ?? 3, existingProgram?.days ?? [])
  );
  const [settings, setSettings] = useState<ProgramSettings>(baseSettings);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [targetDayId, setTargetDayId] = useState<string | null>(null);
  const [customExerciseName, setCustomExerciseName] = useState('');
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [expandedExercises, setExpandedExercises] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setDays((prev) => ensureDays(splitCount, prev));
  }, [splitCount]);

  useEffect(() => {
    setSettings(cloneSettings(baseSettings));
  }, [baseSettings]);

  useEffect(() => {
    if (!selectedDayId && days.length > 0) {
      setSelectedDayId(days[0].id);
      return;
    }

    if (selectedDayId && !days.some((day) => day.id === selectedDayId)) {
      setSelectedDayId(days[0]?.id ?? null);
    }
  }, [days, selectedDayId]);

  useEffect(() => {
    setExpandedExercises((prev) => {
      const validIds = new Set<string>();
      days.forEach((day) => {
        day.exercises.forEach((exercise) => validIds.add(exercise.id));
      });

      const next: Record<string, boolean> = {};
      validIds.forEach((id) => {
        next[id] = prev[id] ?? false;
      });
      return next;
    });
  }, [days]);

  const updateDay = useCallback((dayId: string, updater: (day: ProgramDay) => ProgramDay) => {
    setDays((prev) =>
      prev.map((day) => {
        if (day.id !== dayId) {
          return day;
        }
        return updater(day);
      })
    );
  }, []);

  const handleChangeDayTitle = useCallback(
    (dayId: string, title: string) => {
      updateDay(dayId, (day) => ({
        ...day,
        title,
      }));
    },
    [updateDay]
  );

  const handleMoveDay = useCallback(
    (dayId: string, direction: -1 | 1) => {
      setDays((prev) => {
        const index = prev.findIndex((day) => day.id === dayId);
        if (index < 0) {
          return prev;
        }
        const nextIndex = index + direction;
        if (nextIndex < 0 || nextIndex >= prev.length) {
          return prev;
        }
        const moved = moveItem(prev, index, nextIndex).map((day, order) => ({ ...day, order }));
        return moved;
      });
      setSelectedDayId(dayId);
    },
    []
  );

  const handleDuplicateDay = useCallback((dayId: string) => {
    setDays((prev) => {
      const index = prev.findIndex((day) => day.id === dayId);
      if (index < 0) {
        return prev;
      }
      const duplicated = cloneDay(prev[index], index + 1);
      duplicated.title = `${duplicated.title} 복사`;
      const next = [...prev];
      next.splice(index + 1, 0, duplicated);
      const ordered = next.map((day, order) => ({ ...day, order }));
      setSplitCount((count) => Math.min(7, Math.max(count, ordered.length)));
      setSelectedDayId(duplicated.id);
      return ordered;
    });
  }, []);

  const handleAdjustExercise = useCallback(
    (
      dayId: string,
      exerciseId: string,
      field: keyof Pick<ProgramExercise, 'sets' | 'reps' | 'restSeconds' | 'weightKg' | 'autoIncrementKg'>,
      value: number
    ) => {
      updateDay(dayId, (day) => ({
        ...day,
        exercises: day.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) {
            return exercise;
          }
          return {
            ...exercise,
            [field]: value,
          };
        }),
      }));
    },
    [updateDay]
  );

  const handleMoveExercise = useCallback(
    (dayId: string, exerciseId: string, direction: -1 | 1) => {
      updateDay(dayId, (day) => {
        const index = day.exercises.findIndex((exercise) => exercise.id === exerciseId);
        if (index < 0) {
          return day;
        }
        const nextIndex = index + direction;
        if (nextIndex < 0 || nextIndex >= day.exercises.length) {
          return day;
        }
        return {
          ...day,
          exercises: moveItem(day.exercises, index, nextIndex),
        };
      });
    },
    [updateDay]
  );

  const handleDuplicateExercise = useCallback(
    (dayId: string, exerciseId: string) => {
      let duplicateExerciseId: string | null = null;
      updateDay(dayId, (day) => {
        const index = day.exercises.findIndex((exercise) => exercise.id === exerciseId);
        if (index < 0) {
          return day;
        }
        const duplicate = cloneExercise(day.exercises[index]);
        duplicate.id = createId('exercise');
        duplicate.customId = duplicate.customId ? createId('custom') : duplicate.customId;
        duplicate.name = `${duplicate.name} 복사`;
         duplicateExerciseId = duplicate.id;
        return {
          ...day,
          exercises: moveItem([...day.exercises], index, index + 1).map((exercise, idx) =>
            idx === index + 1 ? duplicate : exercise
          ),
        };
      });
      if (duplicateExerciseId) {
        setExpandedExercises((prev) => ({
          ...prev,
          [duplicateExerciseId!]: true,
        }));
      }
    },
    [updateDay]
  );

  const handleRemoveExercise = useCallback(
    (dayId: string, exerciseId: string) => {
      updateDay(dayId, (day) => ({
        ...day,
        exercises: day.exercises.filter((exercise) => exercise.id !== exerciseId),
      }));
      setExpandedExercises((prev) => {
        const next = { ...prev };
        delete next[exerciseId];
        return next;
      });
    },
    [updateDay]
  );

  const updateExercise = useCallback(
    (dayId: string, exerciseId: string, updater: (exercise: ProgramExercise) => ProgramExercise) => {
      updateDay(dayId, (day) => ({
        ...day,
        exercises: day.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) {
            return exercise;
          }
          return updater(exercise);
        }),
      }));
    },
    [updateDay]
  );

  const handleAddReference = useCallback(
    (dayId: string, exerciseId: string) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        referenceResources: [
          ...exercise.referenceResources,
          { id: createId('ref'), label: '', url: '' },
        ],
      }));
    },
    [updateExercise]
  );

  const handleUpdateReference = useCallback(
    (dayId: string, exerciseId: string, referenceId: string, patch: Partial<ExerciseReference>) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        referenceResources: exercise.referenceResources.map((reference) =>
          reference.id === referenceId ? { ...reference, ...patch } : reference
        ),
      }));
    },
    [updateExercise]
  );

  const handleRemoveReference = useCallback(
    (dayId: string, exerciseId: string, referenceId: string) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        referenceResources: exercise.referenceResources.filter((reference) => reference.id !== referenceId),
      }));
    },
    [updateExercise]
  );

  const handleUpdateOfflineNotes = useCallback(
    (dayId: string, exerciseId: string, notes: string) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        offlineNotes: notes,
      }));
    },
    [updateExercise]
  );

  const openPicker = useCallback((dayId: string) => {
    setTargetDayId(dayId);
    setPickerVisible(true);
    setCustomExerciseName('');
  }, []);

  const closePicker = useCallback(() => {
    setPickerVisible(false);
    setTargetDayId(null);
    setCustomExerciseName('');
  }, []);

  const appendExerciseToTarget = useCallback(
    (exercise: ProgramExercise) => {
      if (!targetDayId) {
        return;
      }
      updateDay(targetDayId, (day) => ({
        ...day,
        exercises: [...day.exercises, exercise],
      }));
      setExpandedExercises((prev) => ({
        ...prev,
        [exercise.id]: true,
      }));
      setSelectedDayId((current) => current ?? targetDayId);
      closePicker();
    },
    [closePicker, targetDayId, updateDay]
  );

  const handleSelectPreset = useCallback(
    (preset: PresetExercise) => {
      appendExerciseToTarget(createExerciseFromPreset(preset));
    },
    [appendExerciseToTarget]
  );

  const handleAddCustomExercise = useCallback(() => {
    const trimmed = customExerciseName.trim();
    if (!trimmed) {
      Alert.alert('운동 이름을 입력해주세요.');
      return;
    }
    appendExerciseToTarget(createCustomExercise(trimmed));
    setCustomExerciseName('');
  }, [appendExerciseToTarget, customExerciseName]);

  const updateSettings = useCallback((updater: (prev: ProgramSettings) => ProgramSettings) => {
    setSettings((prev) => updater(cloneSettings(prev)));
  }, []);

  const selectedDay = useMemo(() => {
    if (!selectedDayId) {
      return null;
    }
    return days.find((day) => day.id === selectedDayId) ?? null;
  }, [days, selectedDayId]);

  const selectedDayIndex = useMemo(
    () => (selectedDay ? days.findIndex((day) => day.id === selectedDay.id) : -1),
    [days, selectedDay]
  );

  const totalExercises = useMemo(
    () => days.reduce((count, day) => count + day.exercises.length, 0),
    [days]
  );

  const totalSets = useMemo(
    () =>
      days.reduce(
        (count, day) => count + day.exercises.reduce((sum, exercise) => sum + exercise.sets, 0),
        0
      ),
    [days]
  );

  const totalRestSeconds = useMemo(
    () =>
      days.reduce(
        (sum, day) =>
          sum + day.exercises.reduce((inner, exercise) => inner + exercise.restSeconds, 0),
        0
      ),
    [days]
  );

  const selectedDayStats = useMemo(() => {
    if (!selectedDay) {
      return { exerciseCount: 0, totalSets: 0, averageRest: 0 };
    }
    const exerciseCount = selectedDay.exercises.length;
    const totalDaySets = selectedDay.exercises.reduce((sum, exercise) => sum + exercise.sets, 0);
    const totalDayRest = selectedDay.exercises.reduce((sum, exercise) => sum + exercise.restSeconds, 0);
    const averageRest = exerciseCount > 0 ? Math.round(totalDayRest / exerciseCount) : 0;

    return {
      exerciseCount,
      totalSets: totalDaySets,
      averageRest,
    };
  }, [selectedDay]);

  const toggleExerciseExpansion = useCallback((exerciseId: string) => {
    setExpandedExercises((prev) => {
      const current = prev[exerciseId] ?? true;
      return {
        ...prev,
        [exerciseId]: !current,
      };
    });
  }, []);

  const handleSaveProgram = useCallback(() => {
    const sanitizedName = name.trim().length > 0 ? name.trim() : '새 운동 프로그램';
    const draft = {
      id: existingProgram?.id,
      name: sanitizedName,
      splitCount,
      days,
      settings,
    };

    if (existingProgram) {
      updateProgram(existingProgram.id, () => ({
        ...existingProgram,
        name: sanitizedName,
        splitCount,
        days,
        settings,
      }));
    } else {
      createProgram(draft);
    }

    navigation.goBack();
  }, [createProgram, days, existingProgram, name, navigation, settings, splitCount, updateProgram]);

  const handleDeleteProgram = useCallback(() => {
    if (!existingProgram) {
      return;
    }
    Alert.alert('프로그램 삭제', '정말로 이 프로그램을 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          removeProgram(existingProgram.id);
          navigation.goBack();
        },
      },
    ]);
  }, [existingProgram, navigation, removeProgram]);

  const renderExerciseReferences = (
    dayId: string,
    exercise: ProgramExercise
  ): React.ReactElement | null => {
    return (
      <View style={styles.referenceSection}>
        <View style={styles.referenceHeader}>
          <Text style={styles.referenceLabel}>참고 링크</Text>
          <Pressable style={styles.referenceAddButton} onPress={() => handleAddReference(dayId, exercise.id)}>
            <Text style={styles.referenceAddText}>링크 추가</Text>
          </Pressable>
        </View>
        {exercise.referenceResources.length === 0 ? (
          <Text style={styles.referenceHelper}>운동 참고 영상이나 글 링크를 추가하세요.</Text>
        ) : (
          exercise.referenceResources.map((reference) => (
            <View key={reference.id} style={styles.referenceRow}>
              <TextInput
                style={styles.referenceInput}
                value={reference.label}
                placeholder="설명 (예: 기본 자세)"
                placeholderTextColor="#94A3B8"
                onChangeText={(text) => handleUpdateReference(dayId, exercise.id, reference.id, { label: text })}
              />
              <TextInput
                style={styles.referenceInput}
                value={reference.url}
                placeholder="https://..."
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                keyboardType={Platform.select({ ios: 'url', android: 'default' })}
                onChangeText={(text) => handleUpdateReference(dayId, exercise.id, reference.id, { url: text })}
              />
              <Pressable
                style={styles.referenceDelete}
                onPress={() => handleRemoveReference(dayId, exercise.id, reference.id)}
              >
                <Text style={styles.referenceDeleteText}>삭제</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.summaryCard}>
          <Text style={styles.summaryTitle}>프로그램 개요</Text>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>분할 수</Text>
              <Text style={styles.summaryValue}>{splitCount}</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>전체 운동</Text>
              <Text style={styles.summaryValue}>{totalExercises}개</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>총 세트</Text>
              <Text style={styles.summaryValue}>{totalSets}세트</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>누적 휴식</Text>
              <Text style={styles.summaryValue}>{Math.round(totalRestSeconds / 60)}분</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>프로그램 이름</Text>
          <TextInput
            placeholder="예: 3분할 근력 강화 루틴"
            placeholderTextColor="#6B7280"
            value={name}
            onChangeText={setName}
            style={styles.textInput}
          />
        </View>

        <View style={[styles.section, styles.splitSection]}>
          <Text style={styles.label}>분할 구성</Text>
          <NumericStepper
            label="총 분할"
            value={splitCount}
            onChange={(value) => setSplitCount(Math.min(7, Math.max(1, Math.round(value))))}
            min={1}
            step={1}
          />
          <Pressable style={styles.duplicateDayButton} onPress={() => handleDuplicateDay(days[days.length - 1]?.id ?? '')}>
            <Text style={styles.duplicateDayText}>마지막 일자 복제해서 분할 늘리기</Text>
          </Pressable>
          <Text style={styles.helperText}>분할 수에 따라 일자 카드가 자동으로 생성됩니다.</Text>
        </View>

        <View style={styles.dayTabsContainer}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayTabsContent}
          >
            {days.map((day, index) => {
              const isActive = day.id === selectedDayId;
              return (
                <Pressable
                  key={day.id}
                  style={[styles.dayTabButton, isActive && styles.dayTabButtonActive]}
                  onPress={() => setSelectedDayId(day.id)}
                >
                  <Text style={[styles.dayTabLabel, isActive && styles.dayTabLabelActive]}>
                    {day.title.trim().length > 0 ? day.title : `Day ${index + 1}`}
                  </Text>
                  <Text style={[styles.dayTabMeta, isActive && styles.dayTabMetaActive]}>
                    {day.exercises.length}개 운동
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {selectedDay ? (
          <View style={styles.dayCard}>
            <View style={styles.dayHeader}>
              <TextInput
                value={selectedDay.title}
                onChangeText={(text) => handleChangeDayTitle(selectedDay.id, text)}
                style={styles.dayTitleInput}
              />
              <View style={styles.dayActions}>
                <Pressable
                  style={[styles.dayActionButton, selectedDayIndex <= 0 && styles.dayActionDisabled]}
                  onPress={() => handleMoveDay(selectedDay.id, -1)}
                  disabled={selectedDayIndex <= 0}
                >
                  <Text style={styles.dayActionText}>위로</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.dayActionButton,
                    selectedDayIndex === days.length - 1 && styles.dayActionDisabled,
                  ]}
                  onPress={() => handleMoveDay(selectedDay.id, 1)}
                  disabled={selectedDayIndex === days.length - 1}
                >
                  <Text style={styles.dayActionText}>아래로</Text>
                </Pressable>
                <Pressable style={styles.dayActionButton} onPress={() => handleDuplicateDay(selectedDay.id)}>
                  <Text style={styles.dayActionText}>복제</Text>
                </Pressable>
              </View>
            </View>

            <View style={styles.dayStatsCard}>
              <View style={styles.dayStatsItem}>
                <Text style={styles.dayStatsLabel}>운동 수</Text>
                <Text style={styles.dayStatsValue}>{selectedDayStats.exerciseCount}개</Text>
              </View>
              <View style={styles.dayStatsDivider} />
              <View style={styles.dayStatsItem}>
                <Text style={styles.dayStatsLabel}>총 세트</Text>
                <Text style={styles.dayStatsValue}>{selectedDayStats.totalSets}세트</Text>
              </View>
              <View style={styles.dayStatsDivider} />
              <View style={styles.dayStatsItem}>
                <Text style={styles.dayStatsLabel}>평균 휴식</Text>
                <Text style={styles.dayStatsValue}>{selectedDayStats.averageRest}s</Text>
              </View>
            </View>

            <Pressable style={styles.addButton} onPress={() => openPicker(selectedDay.id)}>
              <Text style={styles.addButtonText}>운동 추가</Text>
            </Pressable>

            {selectedDay.exercises.length === 0 ? (
              <View style={styles.emptyExercise}>
                <Text style={styles.emptyExerciseText}>운동을 추가해 일자별 루틴을 구성하세요.</Text>
              </View>
            ) : (
              selectedDay.exercises.map((exercise, exerciseIndex) => {
                const isExpanded = expandedExercises[exercise.id] ?? true;
                return (
                  <View key={exercise.id} style={styles.exerciseCard}>
                    <Pressable
                      style={styles.exerciseHeader}
                      onPress={() => toggleExerciseExpansion(exercise.id)}
                    >
                      <View style={styles.exerciseHeaderText}>
                        <Text style={styles.exerciseName}>{exercise.name}</Text>
                        <Text style={styles.exerciseSummary}>
                          {exercise.sets}세트 · {exercise.reps}회 · {exercise.weightKg}kg · 휴식 {exercise.restSeconds}s
                        </Text>
                      </View>
                      <Text style={styles.exerciseToggle}>{isExpanded ? '−' : '+'}</Text>
                    </Pressable>

                    <View style={styles.exerciseQuickActions}>
                      <Pressable
                        style={[styles.quickActionButton, exerciseIndex === 0 && styles.quickActionDisabled]}
                        onPress={() => handleMoveExercise(selectedDay.id, exercise.id, -1)}
                        disabled={exerciseIndex === 0}
                      >
                        <Text style={styles.quickActionText}>위로</Text>
                      </Pressable>
                      <Pressable
                        style={[
                          styles.quickActionButton,
                          exerciseIndex === selectedDay.exercises.length - 1 && styles.quickActionDisabled,
                        ]}
                        onPress={() => handleMoveExercise(selectedDay.id, exercise.id, 1)}
                        disabled={exerciseIndex === selectedDay.exercises.length - 1}
                      >
                        <Text style={styles.quickActionText}>아래로</Text>
                      </Pressable>
                      <Pressable
                        style={styles.quickActionButton}
                        onPress={() => handleDuplicateExercise(selectedDay.id, exercise.id)}
                      >
                        <Text style={styles.quickActionText}>복제</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.quickActionButton, styles.quickActionDanger]}
                        onPress={() => handleRemoveExercise(selectedDay.id, exercise.id)}
                      >
                        <Text style={styles.quickActionText}>삭제</Text>
                      </Pressable>
                    </View>

                    {isExpanded && (
                      <>
                        <View style={styles.exerciseControls}>
                          <NumericStepper
                            label="세트"
                            value={exercise.sets}
                            min={1}
                            step={1}
                            onChange={(value) =>
                              handleAdjustExercise(
                                selectedDay.id,
                                exercise.id,
                                'sets',
                                Math.max(1, Math.round(value))
                              )
                            }
                          />
                          <NumericStepper
                            label="반복"
                            value={exercise.reps}
                            min={1}
                            step={1}
                            onChange={(value) =>
                              handleAdjustExercise(
                                selectedDay.id,
                                exercise.id,
                                'reps',
                                Math.max(1, Math.round(value))
                              )
                            }
                          />
                          <NumericStepper
                            label="휴식(초)"
                            value={exercise.restSeconds}
                            min={0}
                            step={15}
                            onChange={(value) =>
                              handleAdjustExercise(
                                selectedDay.id,
                                exercise.id,
                                'restSeconds',
                                Math.max(0, Math.round(value))
                              )
                            }
                          />
                          <NumericStepper
                            label="무게(kg)"
                            value={exercise.weightKg}
                            min={0}
                            step={2.5}
                            onChange={(value) =>
                              handleAdjustExercise(
                                selectedDay.id,
                                exercise.id,
                                'weightKg',
                                Math.max(0, Math.round(value * 2) / 2)
                              )
                            }
                          />
                          <NumericStepper
                            label="증량(kg)"
                            value={exercise.autoIncrementKg ?? 0}
                            min={0}
                            step={0.5}
                            onChange={(value) =>
                              handleAdjustExercise(
                                selectedDay.id,
                                exercise.id,
                                'autoIncrementKg',
                                Math.max(0, Math.round(value * 10) / 10)
                              )
                            }
                          />
                        </View>
                        {exercise.notes ? <Text style={styles.exerciseNotes}>{exercise.notes}</Text> : null}
                        <View style={styles.offlineNotesSection}>
                          <Text style={styles.referenceLabel}>오프라인 노트</Text>
                          <TextInput
                            style={styles.offlineNotesInput}
                            value={exercise.offlineNotes ?? ''}
                            placeholder="운동 팁, 개인 메모 등을 기록하세요."
                            placeholderTextColor="#94A3B8"
                            multiline
                            onChangeText={(text) => handleUpdateOfflineNotes(selectedDay.id, exercise.id, text)}
                          />
                        </View>
                        {renderExerciseReferences(selectedDay.id, exercise)}
                      </>
                    )}
                  </View>
                );
              })
            )}
          </View>
        ) : (
          <View style={styles.emptyDayContainer}>
            <Text style={styles.emptyExerciseText}>분할을 추가하면 일자별 루틴을 구성할 수 있습니다.</Text>
          </View>
        )}

        <View style={styles.settingsCard}>
          <Text style={styles.sectionTitle}>세트 진행 피드백</Text>
          <ToggleRow
            label="음성 안내 활성화"
            description="세트 완료 시 간단한 음성 피드백을 재생합니다."
            value={settings.feedback.voiceCues}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                feedback: { ...prev.feedback, voiceCues: value },
              }))
            }
          />
          <ToggleRow
            label="햅틱 피드백 활성화"
            description="세트 완료 및 휴식 종료 시 햅틱을 제공합니다."
            value={settings.feedback.haptics}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                feedback: { ...prev.feedback, haptics: value },
              }))
            }
          />
          <View style={styles.subSection}>
            <Text style={styles.subSectionLabel}>햅틱 강도</Text>
            <OptionPills
              value={settings.feedback.hapticIntensity}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  feedback: { ...prev.feedback, hapticIntensity: value as ProgramSettings['feedback']['hapticIntensity'] },
                }))
              }
              options={[
                { value: 'light', label: '라이트' },
                { value: 'medium', label: '중간' },
                { value: 'strong', label: '강함' },
              ]}
            />
          </View>
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionTitle}>휴식 타이머</Text>
          <ToggleRow
            label="세트 완료 시 자동 시작"
            value={settings.rest.autoStart}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                rest: { ...prev.rest, autoStart: value },
              }))
            }
          />
          <ToggleRow
            label="백그라운드 알림 허용"
            description="앱이 백그라운드에 있어도 타이머 종료를 알림으로 알려줍니다."
            value={settings.rest.backgroundNotifications}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                rest: { ...prev.rest, backgroundNotifications: value },
              }))
            }
          />
          <NumericStepper
            label="기본 휴식 시간(초)"
            value={settings.rest.defaultSeconds}
            min={15}
            step={15}
            onChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                rest: { ...prev.rest, defaultSeconds: Math.max(15, Math.round(value / 15) * 15) },
              }))
            }
          />
          <View style={styles.subSection}>
            <Text style={styles.subSectionLabel}>빠른 연장 버튼</Text>
            <View style={styles.extensionRow}>
              {AVAILABLE_EXTENSION_SECONDS.map((seconds) => {
                const selected = settings.rest.extensionSeconds.includes(seconds);
                return (
                  <Pressable
                    key={seconds}
                    style={[styles.extensionPill, selected && styles.extensionPillSelected]}
                    onPress={() =>
                      updateSettings((prev) => {
                        const set = new Set(prev.rest.extensionSeconds);
                        if (set.has(seconds)) {
                          set.delete(seconds);
                        } else {
                          set.add(seconds);
                        }
                        return {
                          ...prev,
                          rest: { ...prev.rest, extensionSeconds: Array.from(set).sort((a, b) => a - b) },
                        };
                      })
                    }
                  >
                    <Text style={[styles.extensionText, selected && styles.extensionTextSelected]}>{seconds}s</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionTitle}>한손 모드</Text>
          <ToggleRow
            label="한손 조작 우선"
            description="큰 버튼과 한손 친화 배치를 유지합니다."
            value={settings.oneHand.enabled}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                oneHand: { ...prev.oneHand, enabled: value },
              }))
            }
          />
          <View style={styles.subSection}>
            <Text style={styles.subSectionLabel}>주 사용 손</Text>
            <OptionPills
              value={settings.oneHand.primaryHand}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  oneHand: { ...prev.oneHand, primaryHand: value as ProgramSettings['oneHand']['primaryHand'] },
                }))
              }
              options={[
                { value: 'left', label: '왼손' },
                { value: 'right', label: '오른손' },
              ]}
            />
          </View>
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionTitle}>자동 증량</Text>
          <ToggleRow
            label="목표 달성 시 자동 증량"
            description="운동 성공 시 다음 세션 무게를 자동으로 증가시킵니다."
            value={settings.autoProgressionEnabled}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                autoProgressionEnabled: value,
              }))
            }
          />
          <Text style={styles.helperText}>
            각 운동 카드에서 증량(kg)을 설정하면 성공 시 지정된 무게만큼 자동으로 늘어납니다.
          </Text>
        </View>

      </ScrollView>

      <View style={styles.actionBar}>
        {existingProgram ? (
          <Pressable style={styles.secondaryButton} onPress={handleDeleteProgram}>
            <Text style={styles.secondaryButtonText}>프로그램 삭제</Text>
          </Pressable>
        ) : (
          <View style={styles.actionSpacer} />
        )}
        <Pressable style={styles.primaryButton} onPress={handleSaveProgram}>
          <Text style={styles.primaryButtonText}>
            {existingProgram ? '프로그램 업데이트' : '프로그램 저장'}
          </Text>
        </Pressable>
      </View>

      <Modal visible={pickerVisible} animationType="slide" transparent onRequestClose={closePicker}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>운동 선택</Text>
              <Pressable onPress={closePicker}>
                <Text style={styles.modalClose}>닫기</Text>
              </Pressable>
            </View>
            <Text style={styles.modalHelper}>기본 제공 운동을 선택하거나 직접 입력할 수 있어요.</Text>
            <FlatList
              data={presets}
              keyExtractor={(item) => item.id}
              style={styles.presetList}
              renderItem={({ item }) => (
                <Pressable style={styles.presetItem} onPress={() => handleSelectPreset(item)}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.presetName}>{item.name}</Text>
                    <Text style={styles.presetMeta}>
                      {item.primaryMuscle} · {item.equipment}
                    </Text>
                  </View>
                  <Text style={styles.presetSelect}>선택</Text>
                </Pressable>
              )}
            />

            <View style={styles.customExerciseSection}>
              <Text style={styles.label}>직접 입력</Text>
              <TextInput
                placeholder="예: 덤벨 불가리안 스플릿 스쿼트"
                placeholderTextColor="#6B7280"
                value={customExerciseName}
                onChangeText={setCustomExerciseName}
                style={styles.textInput}
              />
              <Pressable style={styles.addButton} onPress={handleAddCustomExercise}>
                <Text style={styles.addButtonText}>사용자 운동 추가</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050607',
  },
  content: {
    padding: 20,
    paddingBottom: 160,
    gap: 20,
  },
  summaryCard: {
    backgroundColor: '#111A2D',
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  summaryTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 6,
  },
  summaryValue: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
  },
  summaryDivider: {
    width: 1,
    height: '60%',
    backgroundColor: '#1F2937',
  },
  section: {
    backgroundColor: '#0F172A',
    padding: 18,
    borderRadius: 16,
    gap: 8,
  },
  splitSection: {
    alignItems: 'flex-start',
    gap: 12,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 12,
  },
  label: {
    color: '#E5E7EB',
    fontSize: 14,
  },
  helperText: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  textInput: {
    backgroundColor: '#111827',
    color: '#F9FAFB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  dayCard: {
    backgroundColor: '#0F172A',
    padding: 18,
    borderRadius: 18,
    gap: 16,
  },
  dayHeader: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  dayActions: {
    flexDirection: 'row',
    gap: 8,
  },
  dayActionButton: {
    backgroundColor: '#1F2937',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  dayActionDisabled: {
    opacity: 0.4,
  },
  dayActionText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '500',
  },
  dayStatsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#101B2F',
    borderRadius: 14,
    padding: 14,
  },
  dayStatsItem: {
    flex: 1,
    alignItems: 'center',
  },
  dayStatsLabel: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  dayStatsValue: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  dayStatsDivider: {
    width: 1,
    height: '60%',
    backgroundColor: '#1F2937',
  },
  dayTitleInput: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#111827',
    color: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  addButton: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  duplicateDayButton: {
    backgroundColor: '#14213D',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  duplicateDayText: {
    color: '#60A5FA',
    fontSize: 13,
    fontWeight: '500',
  },
  dayTabsContainer: {
    paddingVertical: 4,
  },
  dayTabsContent: {
    gap: 12,
    paddingHorizontal: 4,
  },
  dayTabButton: {
    backgroundColor: '#111827',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    minWidth: 120,
  },
  dayTabButtonActive: {
    backgroundColor: '#2563EB',
  },
  dayTabLabel: {
    color: '#CBD5F5',
    fontSize: 14,
    fontWeight: '600',
  },
  dayTabLabelActive: {
    color: '#FFFFFF',
  },
  dayTabMeta: {
    color: '#8895AF',
    fontSize: 12,
    marginTop: 2,
  },
  dayTabMetaActive: {
    color: '#E5ECFF',
  },
  emptyExercise: {
    padding: 16,
    backgroundColor: '#111827',
    borderRadius: 12,
  },
  emptyExerciseText: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  emptyDayContainer: {
    backgroundColor: '#0F172A',
    padding: 24,
    borderRadius: 18,
  },
  exerciseCard: {
    backgroundColor: '#111827',
    borderRadius: 14,
    padding: 14,
    gap: 16,
  },
  exerciseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  exerciseHeaderText: {
    flex: 1,
  },
  exerciseName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  exerciseSummary: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 4,
  },
  exerciseToggle: {
    color: '#E5E7EB',
    fontSize: 20,
    fontWeight: '600',
  },
  exerciseQuickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickActionButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#1F2937',
  },
  quickActionDisabled: {
    opacity: 0.35,
  },
  quickActionDanger: {
    backgroundColor: '#3F1F24',
  },
  quickActionText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '500',
  },
  exerciseControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  exerciseNotes: {
    color: '#D1D5DB',
    fontSize: 12,
  },
  offlineNotesSection: {
    gap: 8,
  },
  offlineNotesInput: {
    minHeight: 80,
    padding: 12,
    backgroundColor: '#0B1220',
    color: '#F3F4F6',
    borderRadius: 12,
    textAlignVertical: 'top',
  },
  referenceSection: {
    gap: 12,
  },
  referenceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  referenceLabel: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
  },
  referenceAddButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#1F2937',
    borderRadius: 8,
  },
  referenceAddText: {
    color: '#60A5FA',
    fontSize: 12,
    fontWeight: '500',
  },
  referenceHelper: {
    color: '#64748B',
    fontSize: 12,
  },
  referenceRow: {
    gap: 8,
  },
  referenceInput: {
    backgroundColor: '#0B1220',
    color: '#F8FAFC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  referenceDelete: {
    alignSelf: 'flex-end',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  referenceDeleteText: {
    color: '#F87171',
    fontSize: 11,
  },
  settingsCard: {
    backgroundColor: '#0F172A',
    padding: 18,
    borderRadius: 18,
    gap: 16,
  },
  subSection: {
    gap: 12,
  },
  subSectionLabel: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
  },
  extensionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  extensionPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#1F2937',
  },
  extensionPillSelected: {
    backgroundColor: '#2563EB',
  },
  extensionText: {
    color: '#CBD5F5',
    fontSize: 12,
    fontWeight: '500',
  },
  extensionTextSelected: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#111827',
    backgroundColor: '#050607',
  },
  primaryButton: {
    flex: 1,
    backgroundColor: '#27AE60',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  actionSpacer: {
    flex: 1,
  },
  secondaryButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  secondaryButtonText: {
    color: '#F87171',
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 24,
    gap: 16,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  modalClose: {
    color: '#93C5FD',
    fontSize: 14,
  },
  modalHelper: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  presetList: {
    maxHeight: 260,
  },
  presetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1F2937',
  },
  presetName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
  },
  presetMeta: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  presetSelect: {
    color: '#93C5FD',
    fontSize: 13,
  },
  customExerciseSection: {
    gap: 12,
  },
});
