import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesome5 } from '@expo/vector-icons';

import { useAuthContext } from '../../../application/contexts/AuthContext';
import { useProgramContext } from '../../../application/contexts/ProgramContext';
import { useWorkoutLogContext } from '../../../application/contexts/WorkoutLogContext';
import type { ProgramDay, ProgramExercise, WorkoutProgram } from '../../../domain/entities/program';
import { createId } from '../../../utils/id';
import type { AppTabParamList, RootStackParamList, HomeStackParamList, HistoryStackParamList, WorkoutStackParamList } from '../../navigation/types';
import { HeroCard } from './components/HeroCard';
import { ProgramListHeader } from './components/ProgramListHeader';
import { ProgramListEmptyState } from './components/ProgramListEmptyState';
import { ProgramCardList } from './components/ProgramCardList';
import { LogPickerModal } from './components/LogPickerModal';
import defaultProgramTemplate from '../../../../backups/3-split-endurance-program.json';
import { SwipeableTabContainer } from '../../components/SwipeableTabContainer';
import { AppStorage } from '../../../infrastructure/storage/appStorage';
import { supabase } from '../../../infrastructure/supabase/supabase';
import { SyncService } from '../../../infrastructure/sync/SyncService';
import { usePremiumContext } from '../../../application/contexts/PremiumContext';
import { useNonPremiumRewarded } from '../../../infrastructure/ads/useNonPremiumRewarded';

type HomeScreenNavigation = CompositeNavigationProp<
  NativeStackNavigationProp<HomeStackParamList, 'ProgramListHome'>,
  CompositeNavigationProp<NativeStackNavigationProp<RootStackParamList>, BottomTabNavigationProp<AppTabParamList, 'Home'>>
>;

const getTodayKey = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const resolveDefaultProgramTemplate = (): WorkoutProgram => {
  const moduleValue = defaultProgramTemplate as WorkoutProgram & { default?: WorkoutProgram };
  return moduleValue?.default ?? moduleValue;
};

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

export const ProgramListScreen: React.FC = () => {
  const navigation = useNavigation<HomeScreenNavigation>();
  const { programs, removeProgram, createProgram } = useProgramContext();
  const { sessions, completeSession } = useWorkoutLogContext();
  const { user, signOut } = useAuthContext();
  const { isActivePremium, loadingPremium } = usePremiumContext();
  const { showIfEligible: showRewarded } = useNonPremiumRewarded();
  const insets = useSafeAreaInsets();
  const [isDuplicating, setIsDuplicating] = useState(false);
  const [logPickerVisible, setLogPickerVisible] = useState(false);
  const isGuest = __DEV__ ? false : user?.provider === 'guest';
  const [displayName, setDisplayName] = useState<string | null>(user?.name ?? null);

  const [programSyncPrompted, setProgramSyncPrompted] = useState(false);
  const [programSyncModal, setProgramSyncModal] = useState<{
    userId: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    setDisplayName(user?.name ?? null);
  }, [user?.name]);

  // 로컬에 저장된 닉네임을 우선 적용 (앱 재시작 시 익명으로 보이는 문제 방지)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const stored = await AppStorage.getPreference('nickname');
        if (active && stored) {
          setDisplayName(stored);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const isActivePremiumMemo = useMemo(() => Boolean(isActivePremium), [isActivePremium]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={styles.headerActions}>
          <Pressable
            style={styles.headerIconButton}
            onPress={() => navigation.navigate('ProfileSettings')}
            hitSlop={8}
          >
            <FontAwesome5 name="cog" size={16} color="#E2E8F0" />
          </Pressable>
          <HeroHeaderLogout onPress={signOut} />
        </View>
      ),
    });
  }, [navigation, signOut]);

  const sortedPrograms = useMemo(
    () => [...programs].sort((a, b) => b.updatedAt - a.updatedAt),
    [programs]
  );

  useEffect(() => {
    if (!isActivePremiumMemo || isGuest || programSyncPrompted) {
      return;
    }
    let active = true;
    const checkDifferences = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        const userId = session?.user?.id;
        if (!userId) {
          return;
        }
        const diff = await SyncService.getProgramDifferences(userId);
        if (!diff.hasDiff) {
          setProgramSyncPrompted(true);
          return;
        }
        if (!active) {
          return;
        }
        const summary =
          diff.popupMessage ??
          diff.summary ??
          '클라우드 프로그램과 로컬 프로그램이 다릅니다. 클라우드 내용을 로컬에 적용할까요?';
        setProgramSyncPrompted(true);
        setProgramSyncModal({ userId, message: summary });
      } catch (error) {
        console.warn('[ProgramList] Failed to compare programs', error);
        setProgramSyncPrompted(true);
      }
    };
    checkDifferences();
    return () => {
      active = false;
    };
  }, [isActivePremiumMemo, isGuest, programSyncPrompted, programs.length]);

  const handleCreate = useCallback(() => {
    if (isGuest) {
      Alert.alert('로그인이 필요해요', '게스트 모드에서는 프로그램을 만들 수 없어요.');
      return;
    }
    navigation.navigate('ProgramEditor', {});
  }, [isGuest, navigation]);

  const handleOpenProgram = useCallback(
    (program: WorkoutProgram) => {
      try {
        console.log('[ProgramList] Selected program backup', JSON.stringify(program, null, 2));
      } catch (error) {
        console.warn('[ProgramList] Failed to stringify program for logging', error);
      }
      navigation.navigate('ProgramEditor', { programId: program.id });
    },
    [navigation]
  );

  const cloneDefaultProgramFromBackup = useCallback((): WorkoutProgram => {
    const timestamp = Date.now();
    const template = JSON.parse(JSON.stringify(resolveDefaultProgramTemplate())) as WorkoutProgram;
    const cloned: WorkoutProgram = {
      ...template,
      id: `${template.id}-${timestamp}`,
      name: `${template.name} (복제 ${new Date(timestamp).toLocaleDateString()})`,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    createProgram(cloned);
    return cloned;
  }, [createProgram]);

  const handleCloneBackupProgram = useCallback(() => {
    try {
      cloneDefaultProgramFromBackup();
    } catch {
      Alert.alert('백업 불러오기 실패', '내장된 프로그램을 불러오지 못했어요.');
    }
  }, [cloneDefaultProgramFromBackup]);

  const handleRemove = useCallback(
    (programId: string) => {
      removeProgram(programId);
    },
    [removeProgram]
  );

  const handleDuplicate = useCallback(
    async (program: WorkoutProgram) => {
      if (isDuplicating) return;

      const performCopy = async () => {
        try {
          const duplicated = createProgram({
            name: `${program.name} 복사`,
            splitCount: program.splitCount,
            days: program.days.map((day, index) => cloneDay(day, index)),
            settings: program.settings,
          });
          navigation.navigate('ProgramEditor', { programId: duplicated.id });
        } catch (error) {
          console.warn('[ProgramList] Duplicate failed', error);
        } finally {
          setIsDuplicating(false);
        }
      };

      if (isActivePremiumMemo) {
        setIsDuplicating(true);
        await performCopy();
        return;
      }

      Alert.alert(
        '프로그램 복사',
        '광고를 끝까지 시청하면 이 프로그램을 복사할 수 있어요. 시청하시겠습니까?',
        [
          { text: '취소', style: 'cancel' },
          {
            text: '광고 보고 복사',
            onPress: async () => {
              setIsDuplicating(true);
              try {
                const result = await showRewarded();
                if (!result.shown && result.reason !== 'premium') {
                  Alert.alert('광고 오류', '광고를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
                  setIsDuplicating(false);
                  return;
                }
                if (result.shown && !result.earned) {
                  Alert.alert('복사 취소', '광고를 끝까지 시청해야 프로그램을 복사할 수 있어요.');
                  setIsDuplicating(false);
                  return;
                }
                await performCopy();
              } catch (error) {
                console.warn('[ProgramList] Rewarded copy failed', error);
                setIsDuplicating(false);
              }
            },
          },
        ]
      );
    },
    [createProgram, navigation, isActivePremiumMemo, showRewarded, isDuplicating]
  );

  const formatDateForDisplay = useCallback((dateKey: string) => {
    const date = new Date(`${dateKey}T00:00:00`);
    return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`;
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
  const todayKey = useMemo(() => getTodayKey(), []);

  const sortedSessionsForProgram = useMemo(() => {
    if (!recentProgram) {
      return [];
    }
    return [...sessions.filter((session) => session.programId === recentProgram.id)].sort(
      (a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0)
    );
  }, [recentProgram, sessions]);

  const todaySessions = useMemo(
    () => sortedSessionsForProgram.filter((session) => session.date === todayKey),
    [sortedSessionsForProgram, todayKey]
  );
  const todayInProgressSession = useMemo(
    () => todaySessions.find((session) => session.status === 'in-progress') ?? null,
    [todaySessions]
  );
  const todayCompletedSession = useMemo(
    () => todaySessions.find((session) => session.status === 'completed') ?? null,
    [todaySessions]
  );

  const latestCompletedSession = useMemo(
    () => sortedSessionsForProgram.find((session) => session.status === 'completed') ?? null,
    [sortedSessionsForProgram]
  );

  const pendingPastSession = useMemo(() => {
    const candidate = sortedSessionsForProgram.find(
      (session) => session.status === 'in-progress' && session.date !== todayKey
    ) ?? null;

    if (!candidate) {
      return null;
    }

    // If there's a completed session after this pending session, ignore the pending one
    if (latestCompletedSession && latestCompletedSession.date > candidate.date) {
      return null;
    }

    return candidate;
  }, [sortedSessionsForProgram, todayKey, latestCompletedSession]);

  const getFirstDayId = useCallback((program?: WorkoutProgram) => {
    if (!program || program.days.length === 0) {
      return undefined;
    }
    const ordered = [...program.days].sort((a, b) => a.order - b.order);
    return ordered[0]?.id;
  }, []);

  const getNextDayId = useCallback((program: WorkoutProgram, currentDayId?: string) => {
    const ordered = [...program.days].sort((a, b) => a.order - b.order);
    if (!currentDayId) {
      return ordered[0]?.id;
    }
    const index = ordered.findIndex((day) => day.id === currentDayId);
    if (index === -1) {
      return ordered[0]?.id;
    }
    return ordered[(index + 1) % ordered.length]?.id;
  }, []);

  const resolveNextDayId = useCallback(
    (programId: string, currentDayId?: string) => {
      const targetProgram = programs.find((program) => program.id === programId);
      if (!targetProgram) {
        return currentDayId;
      }
      return getNextDayId(targetProgram, currentDayId) ?? currentDayId;
    },
    [getNextDayId, programs]
  );

  const recommendedNextDay = useMemo(() => {
    if (!recentProgram || recentProgramDays.length === 0) {
      return null;
    }
    if (latestCompletedSession) {
      const nextId = resolveNextDayId(recentProgram.id, latestCompletedSession.dayId);
      return recentProgramDays.find((day) => day.id === nextId) ?? recentProgramDays[0];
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
  }, [resolveNextDayId, latestCompletedSession, recentDay, recentProgram, recentProgramDays]);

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

  const todayMetaLabel = useMemo(() => {
    if (todayInProgressSession) return '오늘 진행';
    if (todayCompletedSession) return '다음 예정';
    return '오늘 예정';
  }, [todayCompletedSession, todayInProgressSession]);

  const todayMetaValue = useMemo(() => {
    if (!todayInProgressSession) {
      return nextDayDescriptor;
    }
    const program = programs.find((p) => p.id === todayInProgressSession.programId) ?? null;
    const day = program?.days.find((d) => d.id === todayInProgressSession.dayId) ?? null;
    if (day) {
      return `${day.order + 1}일차 · ${day.title}`;
    }
    return nextDayDescriptor;
  }, [nextDayDescriptor, programs, todayInProgressSession]);

  const handleOpenWorkoutLog = useCallback(
    (programId?: string, dayId?: string, options?: { autoStart?: boolean; date?: string }) => {
      setLogPickerVisible(false);
      navigation.navigate('Workout', {
        screen: 'WorkoutLog',
        params: { programId, dayId, date: options?.date, autoStart: options?.autoStart },
      });
    },
    [navigation]
  );

  const handleOpenLogPicker = useCallback(() => {
    if (recentProgram) {
      if (todayInProgressSession) {
        handleOpenWorkoutLog(todayInProgressSession.programId, todayInProgressSession.dayId, { date: todayKey });
        return;
      }
      if (todayCompletedSession) {
        handleOpenWorkoutLog(todayCompletedSession.programId, todayCompletedSession.dayId, { date: todayKey });
        return;
      }
      if (pendingPastSession) {
        const pendingDayId = pendingPastSession.dayId;
        Alert.alert(
          '이전 세션이 완료되지 않았어요',
          '해당 분할을 마무리하거나 다음 분할로 넘어갈 수 있어요.',
          [
            { text: '취소', style: 'cancel' },
            {
              text: '같은 분할 계속',
              onPress: () =>
                handleOpenWorkoutLog(pendingPastSession.programId, pendingDayId, { date: pendingPastSession.date }),
            },
            {
              text: '기록 완료 후 다음 분할',
              onPress: () => {
                completeSession(pendingPastSession.id);
                const nextTarget = resolveNextDayId(pendingPastSession.programId, pendingDayId) ?? pendingDayId;
                handleOpenWorkoutLog(pendingPastSession.programId, nextTarget, { autoStart: true, date: todayKey });
              },
            },
          ]
        );
        return;
      }
    }
    if (recentSession && recentProgram) {
      const fallbackDayId = recentDay?.id ?? recentSession.dayId ?? getFirstDayId(recentProgram);
      const goToDay = (dayId?: string, autoStart?: boolean, dateOverride?: string) =>
        handleOpenWorkoutLog(recentSession.programId, dayId, {
          autoStart,
          date: dateOverride ?? todayKey,
        });
      if (recentSession.status !== 'completed' && recentSession.date !== todayKey) {
        Alert.alert(
          '이전 세션이 완료되지 않았어요',
          '해당 분할을 그대로 이어서 진행할까요, 아니면 완료 처리 후 다음 분할로 넘어갈까요?',
          [
            { text: '취소', style: 'cancel' },
            {
              text: '같은 분할 계속',
              onPress: () => goToDay(fallbackDayId, false, recentSession.date),
            },
            {
              text: '기록 완료 후 다음 분할',
              onPress: () => {
                completeSession(recentSession.id);
                const nextTarget = resolveNextDayId(recentSession.programId, fallbackDayId) ?? fallbackDayId;
                goToDay(nextTarget, true);
              },
            },
          ]
        );
        return;
      }
      const targetDayId =
        recentSession.status === 'completed'
          ? resolveNextDayId(recentSession.programId, fallbackDayId) ?? fallbackDayId
          : fallbackDayId;
      const targetDate = recentSession.status === 'completed' ? todayKey : recentSession.date;
      goToDay(targetDayId, recentSession.status === 'completed', targetDate);
      return;
    }
    if (sortedPrograms.length === 1) {
      const soloProgram = sortedPrograms[0];
      handleOpenWorkoutLog(soloProgram.id, getFirstDayId(soloProgram));
      return;
    }
    setLogPickerVisible(true);
  }, [
    completeSession,
    getFirstDayId,
    handleOpenWorkoutLog,
    pendingPastSession,
    recentProgram,
    recentSession,
    recentDay,
    todayInProgressSession,
    todayCompletedSession,
    resolveNextDayId,
    todayKey,
    sortedPrograms,
  ]);

  const resolveTabNavigation = (nav: any) => {
    let cursor = nav;
    for (let i = 0; i < 3; i += 1) {
      if (cursor?.getState?.()?.routeNames?.includes?.('Home')) {
        return cursor;
      }
      cursor = cursor?.getParent?.();
    }
    return nav;
  };
  const tabNavigation = resolveTabNavigation(navigation as any);

  const handleDismissProgramSyncModal = useCallback(() => {
    setProgramSyncModal(null);
  }, []);

  const handleApplyProgramSync = useCallback(async () => {
    if (!programSyncModal) return;
    const { userId } = programSyncModal;
    setProgramSyncModal(null);
    try {
      await SyncService.applyRemotePrograms(userId);
    } catch (error) {
      console.warn('[ProgramList] Failed to apply remote programs', error);
      Alert.alert('동기화 오류', '클라우드 프로그램을 적용하지 못했습니다. 잠시 후 다시 시도해주세요.');
    }
  }, [programSyncModal]);

  const handleOpenSubscribe = useCallback(() => {
    navigation.navigate('ProfileSettings');
  }, [navigation]);

  return (
    <SwipeableTabContainer currentTab="Home" navigation={tabNavigation}>
      <SafeAreaView edges={['left', 'right']} style={styles.safeArea}>
        {/* Premium Status Banner */}
        {isActivePremiumMemo && (
          <View style={[styles.premiumBanner, { paddingTop: Math.max(8, insets.top) }]}>
            <Text style={styles.premiumBannerText}>✨ 프리미엄 회원</Text>
            <Text style={styles.premiumBannerSubtext}>클라우드 백업 활성화</Text>
          </View>
        )}

        <HeroCard
          userName={displayName}
          recentWorkoutName={recentWorkoutName}
          recentDayDescriptor={recentDayDescriptor}
          recentDateLabel={recentDateLabel}
          nextMetaLabel={todayMetaLabel}
          nextDayDescriptor={todayMetaValue}
          onStart={handleOpenLogPicker}
          showSubscribe={!loadingPremium && !isActivePremiumMemo && !isGuest}
          onSubscribe={handleOpenSubscribe}
        />

        <ProgramListHeader
          onCloneBackup={handleCloneBackupProgram}
          onCreate={handleCreate}
          isGuest={isGuest}
        />

        {sortedPrograms.length === 0 ? (
          <ProgramListEmptyState onCreate={handleCreate} canCreate={!isGuest} />
        ) : (
          <ProgramCardList
            programs={sortedPrograms}
            onOpenProgram={handleOpenProgram}
            onDuplicate={handleDuplicate}
            onDelete={handleRemove}
            onLog={handleOpenWorkoutLog}
          />
        )}

        <LogPickerModal
          visible={logPickerVisible}
          programs={sortedPrograms}
          onSelectProgram={(programId) => handleOpenWorkoutLog(programId)}
          onRequestClose={() => setLogPickerVisible(false)}
        />

        <Modal
          visible={Boolean(programSyncModal)}
          transparent
          animationType="fade"
          onRequestClose={handleDismissProgramSyncModal}
        >
          <View style={styles.syncOverlay}>
            <Pressable style={styles.syncBackdrop} onPress={handleDismissProgramSyncModal} />
            <View style={styles.syncCard}>
              <Text style={styles.syncTitle}>클라우드 프로그램 동기화</Text>
              <ScrollView style={styles.syncScroll} contentContainerStyle={styles.syncScrollContent}>
                <Text style={styles.syncMessage}>{programSyncModal?.message ?? ''}</Text>
              </ScrollView>
              <View style={styles.syncActions}>
                <Pressable style={[styles.syncButton, styles.syncButtonSecondary]} onPress={handleDismissProgramSyncModal}>
                  <Text style={styles.syncButtonText}>로컬 유지</Text>
                </Pressable>
                <Pressable style={[styles.syncButton, styles.syncButtonPrimary]} onPress={handleApplyProgramSync}>
                  <Text style={styles.syncButtonText}>반영하기</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </SwipeableTabContainer>
  );
};

const HeroHeaderLogout = ({ onPress }: { onPress: () => void }) => (
  <Pressable style={styles.headerLogoutButton} onPress={onPress}>
    <Text style={styles.headerLogoutText}>로그아웃</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050607',
    paddingHorizontal: 20,
  },
  syncOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  syncBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  syncCard: {
    width: '100%',
    maxWidth: 460,
    maxHeight: '85%',
    backgroundColor: '#0B1220',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  syncTitle: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 10,
  },
  syncScroll: {
    flexGrow: 0,
  },
  syncScrollContent: {
    paddingBottom: 8,
  },
  syncMessage: {
    color: '#E5E7EB',
    fontSize: 13,
    lineHeight: 19,
  },
  syncActions: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'flex-end',
    marginTop: 12,
  },
  syncButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  syncButtonSecondary: {
    backgroundColor: '#111827',
  },
  syncButtonPrimary: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  syncButtonText: {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: '700',
  },
  premiumBanner: {
    backgroundColor: '#1A1F2E',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FFD700',
    paddingVertical: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  premiumBannerText: {
    color: '#FFD700',
    fontSize: 14,
    fontWeight: '700',
  },
  premiumBannerSubtext: {
    color: '#9CA3AF',
    fontSize: 12,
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#0F172A',
  },
});
