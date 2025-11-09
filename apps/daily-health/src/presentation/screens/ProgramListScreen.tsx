import React, { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useAuthContext } from '../../application/contexts/AuthContext';
import { useProgramContext } from '../../application/contexts/ProgramContext';
import { useWorkoutLogContext } from '../../application/contexts/WorkoutLogContext';
import type { ProgramDay, ProgramExercise, WorkoutProgram } from '../../domain/entities/program';
import { createId } from '../../utils/id';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Programs'>;

const formatSplit = (program: WorkoutProgram): string => `${program.splitCount}분할`;

const ProgramListEmpty = ({ onCreate }: { onCreate: () => void }) => (
  <View style={styles.emptyContainer}>
    <Text style={styles.emptyTitle}>아직 등록된 프로그램이 없어요</Text>
    <Text style={styles.emptySubtitle}>새 운동 프로그램을 만들어 루틴을 구성해보세요.</Text>
    <Pressable style={styles.primaryButton} onPress={onCreate}>
      <Text style={styles.primaryButtonText}>새 프로그램 만들기</Text>
    </Pressable>
  </View>
);

const cloneExercise = (exercise: ProgramExercise): ProgramExercise => ({
  ...exercise,
  id: createId('exercise'),
  customId: exercise.customId ? createId('custom') : exercise.customId,
  referenceResources: exercise.referenceResources.map((ref) => ({ ...ref, id: createId('ref') })),
});

const cloneDay = (day: ProgramDay, order: number): ProgramDay => ({
  ...day,
  id: createId('day'),
  order,
  exercises: day.exercises.map(cloneExercise),
});

export const ProgramListScreen: React.FC<Props> = ({ navigation }) => {
  const { programs, removeProgram, createProgram } = useProgramContext();
  const { sessions } = useWorkoutLogContext();
  const { user, signOut } = useAuthContext();
  const [logPickerVisible, setLogPickerVisible] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable style={styles.headerLogoutButton} onPress={signOut}>
          <Text style={styles.headerLogoutText}>로그아웃</Text>
        </Pressable>
      ),
    });
  }, [navigation, signOut]);

  const sortedPrograms = useMemo(
    () => [...programs].sort((a, b) => b.updatedAt - a.updatedAt),
    [programs]
  );

  const handleCreate = useCallback(() => {
    navigation.navigate('ProgramEditor', {});
  }, [navigation]);

  const handleOpenProgram = useCallback(
    (programId: string) => {
      navigation.navigate('ProgramEditor', { programId });
    },
    [navigation]
  );

  const handleOpenWorkoutLog = useCallback(
    (programId?: string, dayId?: string) => {
      setLogPickerVisible(false);
      navigation.navigate('WorkoutLog', { programId, dayId });
    },
    [navigation]
  );


  const handleRemove = useCallback(
    (programId: string) => {
      removeProgram(programId);
    },
    [removeProgram]
  );

  const handleDuplicate = useCallback(
    (program: WorkoutProgram) => {
      const duplicated = createProgram({
        name: `${program.name} 복사`,
        splitCount: program.splitCount,
        days: program.days.map((day, index) => cloneDay(day, index)),
        settings: program.settings,
      });
      navigation.navigate('ProgramEditor', { programId: duplicated.id });
    },
    [createProgram, navigation]
  );

  const formatDateForDisplay = useCallback((dateKey: string) => {
    const date = new Date(`${dateKey}T00:00:00`);
    return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(
      2,
      '0'
    )}`;
  }, []);

  const recentSession = sessions[0] ?? null;
  const recentProgram = useMemo(
    () => (recentSession ? programs.find((program) => program.id === recentSession.programId) ?? null : null),
    [programs, recentSession]
  );
  const recentProgramDays = useMemo(
    () => (recentProgram ? [...recentProgram.days].sort((a, b) => a.order - b.order) : []),
    [recentProgram]
  );
  const recentDay = useMemo(() => {
    if (!recentSession) {
      return null;
    }
    return recentProgramDays.find((day) => day.id === recentSession.dayId) ?? null;
  }, [recentProgramDays, recentSession]);
  const recommendedNextDay = useMemo(() => {
    if (!recentProgram || recentProgramDays.length === 0) {
      return null;
    }
    if (!recentDay) {
      return recentProgramDays[0];
    }
    const currentIndex = recentProgramDays.findIndex((day) => day.id === recentDay.id);
    if (currentIndex === -1) {
      return recentProgramDays[0];
    }
    const nextIndex = (currentIndex + 1) % recentProgramDays.length;
    return recentProgramDays[nextIndex];
  }, [recentDay, recentProgram, recentProgramDays]);

  const recentWorkoutName = recentSession?.programName ?? '아직 운동 기록이 없어요';
  const recentDayDescriptor = recentDay
    ? `${recentDay.order + 1}일차 · ${recentDay.title}`
    : recentSession
      ? '분할 정보를 불러올 수 없어요'
      : '루틴을 시작해보세요';
  const recentDateLabel = recentSession ? formatDateForDisplay(recentSession.date) : '첫 운동을 기록해보세요';
  const nextDayDescriptor =
    recommendedNextDay && recentProgram
      ? `${recommendedNextDay.order + 1}일차 · ${recommendedNextDay.title}`
      : recentProgram
        ? '분할 정보를 설정해주세요'
        : '새 운동을 만들어보세요';

  const getFirstDayId = useCallback((program?: WorkoutProgram) => {
    if (!program || program.days.length === 0) {
      return undefined;
    }
    const ordered = [...program.days].sort((a, b) => a.order - b.order);
    return ordered[0]?.id;
  }, []);

  const handleOpenLogPicker = useCallback(() => {
    if (recentSession && recentProgram) {
      const targetDayId =
        recentDay?.id ??
        recentSession.dayId ??
        recommendedNextDay?.id ??
        getFirstDayId(recentProgram);
      handleOpenWorkoutLog(recentSession.programId, targetDayId);
      return;
    }
    if (sortedPrograms.length === 1) {
      const soloProgram = sortedPrograms[0];
      handleOpenWorkoutLog(soloProgram.id, getFirstDayId(soloProgram));
      return;
    }
    setLogPickerVisible(true);
  }, [
    getFirstDayId,
    handleOpenWorkoutLog,
    recentProgram,
    recentSession,
    recommendedNextDay?.id,
    sortedPrograms,
  ]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.heroCard}>
        <View style={styles.heroTextGroup}>
          <Text style={styles.heroEyebrow}>DAILY HEALTH</Text>
          <Text style={styles.greeting}>
            {user?.name ? `${user.name}님의 루틴을` : '오늘 루틴을'} 한눈에
          </Text>
          <Text style={styles.subGreeting}>프로그램을 만들어 분할·일자별 운동을 구성해보세요.</Text>
          <View style={styles.heroActions}>
            <Pressable style={styles.primaryCta} onPress={handleOpenLogPicker}>
              <Text style={styles.primaryCtaText}>운동 시작</Text>
            </Pressable>
          </View>
        </View>
        <View style={styles.heroStats}>
          <Text style={styles.recentEyebrow}>RECENT WORKOUT</Text>
          <Text style={styles.recentProgram}>{recentWorkoutName}</Text>
          <Text style={styles.recentDayText}>{recentDayDescriptor}</Text>
          <View style={styles.recentMetaCard}>
            <Text style={styles.recentMetaLabel}>마지막 운동</Text>
            <Text style={styles.recentMetaValue}>{recentDateLabel}</Text>
          </View>
          <View style={styles.recentMetaCard}>
            <Text style={styles.recentMetaLabel}>오늘 예정</Text>
            <Text style={styles.recentMetaValue}>{nextDayDescriptor}</Text>
          </View>
        </View>
      </View>

      {sortedPrograms.length === 0 ? (
        <ProgramListEmpty onCreate={handleCreate} />
      ) : (
        <>
          <View style={styles.listHeader}>
            <Text style={styles.listTitle}>내 프로그램</Text>
            <Pressable style={styles.ghostButton} onPress={handleCreate}>
              <Text style={styles.ghostButtonText}>＋ 새 프로그램</Text>
            </Pressable>
          </View>
          <FlatList
            data={sortedPrograms}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
              <Pressable style={styles.programCard} onPress={() => handleOpenProgram(item.id)}>
                <View style={styles.programCardHeader}>
                  <View>
                    <Text style={styles.programName}>{item.name}</Text>
                    <Text style={styles.programMeta}>{formatSplit(item)}</Text>
                  </View>
                  <View style={styles.programActions}>
                    <Pressable
                      style={styles.copyButton}
                      onPress={(event) => {
                        event.stopPropagation?.();
                        handleDuplicate(item);
                      }}
                    >
                      <Text style={styles.copyButtonText}>복사</Text>
                    </Pressable>
                    <Pressable
                      style={styles.deleteButton}
                      onPress={(event) => {
                        event.stopPropagation?.();
                        handleRemove(item.id);
                      }}
                    >
                      <Text style={styles.deleteButtonText}>삭제</Text>
                    </Pressable>
                    <Pressable
                      style={styles.logButton}
                      onPress={(event) => {
                        event.stopPropagation?.();
                        handleOpenWorkoutLog(item.id);
                      }}
                    >
                      <Text style={styles.logButtonText}>기록</Text>
                    </Pressable>
                  </View>
                </View>
                <Text style={styles.programMeta}>
                  {item.days.length}일 구성 · 최근 수정 {new Date(item.updatedAt).toLocaleDateString()}
                </Text>
              </Pressable>
            )}
          />
        </>
      )}
      <Modal
        visible={logPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLogPickerVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>어떤 프로그램으로 기록할까요?</Text>
            <Text style={styles.modalSubtitle}>선택 후 분할·일자를 고를 수 있어요.</Text>
            <FlatList
              data={sortedPrograms}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.modalList}
              renderItem={({ item }) => (
                <Pressable style={styles.modalProgramButton} onPress={() => handleOpenWorkoutLog(item.id)}>
                  <View>
                    <Text style={styles.modalProgramName}>{item.name}</Text>
                    <Text style={styles.modalProgramMeta}>
                      {item.splitCount}분할 · {item.days.length}일 구성
                    </Text>
                  </View>
                  <Text style={styles.modalProgramAction}>선택</Text>
                </Pressable>
              )}
            />
            <Pressable style={styles.modalCloseButton} onPress={() => setLogPickerVisible(false)}>
              <Text style={styles.modalCloseText}>닫기</Text>
            </Pressable>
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
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  heroCard: {
    marginBottom: 20,
    backgroundColor: '#0C1424',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1C2A42',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 16,
  },
  heroTextGroup: {
    flex: 1,
  },
  heroEyebrow: {
    color: '#7DD3FC',
    fontSize: 12,
    letterSpacing: 1,
    fontWeight: '600',
    marginBottom: 4,
  },
  greeting: {
    fontSize: 26,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subGreeting: {
    marginTop: 6,
    color: '#8F9BB3',
    fontSize: 14,
  },
  heroActions: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  primaryCta: {
    flex: 1,
    backgroundColor: '#27AE60',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  heroStats: {
    width: 190,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F2B40',
    backgroundColor: '#0A162B',
    padding: 18,
    gap: 10,
    justifyContent: 'center',
  },
  recentEyebrow: {
    color: '#7DD3FC',
    fontSize: 11,
    letterSpacing: 1,
    fontWeight: '600',
  },
  recentProgram: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '700',
  },
  recentDayText: {
    color: '#CBD5F5',
    fontSize: 13,
  },
  recentMetaCard: {
    backgroundColor: '#0F223F',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2B40',
  },
  recentMetaLabel: {
    color: '#94A3B8',
    fontSize: 11,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  recentMetaValue: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 24,
    gap: 16,
  },
  listHeader: {
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listTitle: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
  },
  ghostButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#111C30',
    borderWidth: 1,
    borderColor: '#1E2F4E',
  },
  ghostButtonText: {
    color: '#7DD3FC',
    fontSize: 13,
    fontWeight: '600',
  },
  headerLogoutButton: {
    marginRight: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
  headerLogoutText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
  },
  programCard: {
    backgroundColor: '#101825',
    padding: 14,
    borderRadius: 14,
    gap: 4,
    borderWidth: 1,
    borderColor: '#192439',
  },
  programCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  programName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
  programActions: {
    flexDirection: 'row',
    gap: 6,
  },
  copyButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1D2B3F',
  },
  copyButtonText: {
    color: '#7DD3FC',
    fontSize: 12,
    fontWeight: '600',
  },
  deleteButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1F2937',
  },
  deleteButtonText: {
    color: '#F87171',
    fontSize: 12,
    fontWeight: '500',
  },
  logButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#10B981',
    backgroundColor: '#042F1A',
  },
  logButtonText: {
    color: '#6EE7B7',
    fontSize: 12,
    fontWeight: '600',
  },
  programMeta: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
  },
  emptySubtitle: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  primaryButton: {
    backgroundColor: '#27AE60',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#0B1220',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1F2937',
    maxHeight: '80%',
  },
  modalTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '700',
  },
  modalSubtitle: {
    color: '#94A3B8',
    marginTop: 6,
    marginBottom: 16,
    fontSize: 13,
  },
  modalList: {
    gap: 12,
  },
  modalProgramButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 14,
    backgroundColor: '#101825',
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalProgramName: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
  },
  modalProgramMeta: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 2,
  },
  modalProgramAction: {
    color: '#34D399',
    fontWeight: '600',
    fontSize: 13,
  },
  modalCloseButton: {
    marginTop: 4,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#1F2937',
  },
  modalCloseText: {
    color: '#F3F4F6',
    fontWeight: '600',
  },
});
