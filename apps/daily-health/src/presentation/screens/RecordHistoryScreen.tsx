import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useProgramContext } from '../../application/contexts/ProgramContext';
import { useWorkoutLogContext } from '../../application/contexts/WorkoutLogContext';
import type { WorkoutSessionLog } from '../../domain/entities/workoutLog';
import type { AppTabParamList, RootStackParamList, HistoryStackParamList } from '../navigation/types';
import { importGihoWorkoutLogsFromJson } from '../../dev/gihoHistoryImporter';
import { SwipeableTabContainer } from '../components/SwipeableTabContainer';
import { supabase } from '../../infrastructure/supabase/supabase';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { AppStorage } from '../../infrastructure/storage/appStorage';

type CalendarViewMode = 'month' | 'week';

const createUtcDate = (year: number, month: number, day: number): Date => new Date(Date.UTC(year, month, day));

const todayUtc = (): Date => {
  const now = new Date();
  // Use local time to determine "Today", but create it as a UTC date for consistency with the calendar logic
  return createUtcDate(now.getFullYear(), now.getMonth(), now.getDate());
};

const formatDateKey = (date: Date): string => date.toISOString().slice(0, 10);

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const addDateKeyDays = (dateKey: string, amount: number): string => {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return formatDateKey(date);
};

const addDays = (date: Date, amount: number): Date => createUtcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + amount);

const startOfMonth = (date: Date): Date => createUtcDate(date.getUTCFullYear(), date.getUTCMonth(), 1);

const addMonths = (date: Date, amount: number): Date => {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + amount;
  return startOfMonth(createUtcDate(year, month, 1));
};

const startOfWeek = (date: Date): Date => {
  const weekday = (date.getUTCDay() + 6) % 7; // Monday=0
  return addDays(date, -weekday);
};

const buildMonthMatrix = (date: Date): Date[][] => {
  const firstDay = startOfMonth(date);
  const offset = (firstDay.getUTCDay() + 6) % 7;
  const gridStart = addDays(firstDay, -offset);
  return Array.from({ length: 6 }, (_, weekIndex) =>
    Array.from({ length: 7 }, (_, dayIndex) => addDays(gridStart, weekIndex * 7 + dayIndex))
  );
};

const buildWeekRow = (date: Date): Date[] => {
  const weekStart = startOfWeek(date);
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
};

const isSameDay = (a: Date, b: Date): boolean =>
  a.getUTCFullYear() === b.getUTCFullYear() && a.getUTCMonth() === b.getUTCMonth() && a.getUTCDate() === b.getUTCDate();

const RecordItem: React.FC<{
  session: WorkoutSessionLog;
  isSynced: boolean;
  onPress: (session: WorkoutSessionLog) => void;
  onDelete: (session: WorkoutSessionLog) => void;
}> = ({ session, isSynced, onPress, onDelete }) => {
  const isCompleted = session.status === 'completed';
  const statusLabel = session.status === 'aborted' ? '중단' : isCompleted ? '완료' : '진행';
  return (
    <View style={styles.recordRow}>
      <View
        style={[
          styles.recordStatusPill,
          isCompleted ? styles.recordStatusPillCompleted : styles.recordStatusPillPending,
        ]}
      >
        <Text style={styles.recordStatusLabel}>{statusLabel}</Text>
      </View>
      <Pressable style={[styles.recordInfoButton, styles.recordInfo]} onPress={() => onPress(session)}>
        <Text style={styles.recordTitle}>
          {session.date} · {session.dayTitle}
        </Text>
        <Text style={styles.recordProgram}>{session.programName}</Text>
        {isSynced ? <Text style={styles.recordCloudLabel}>클라우드 저장됨</Text> : null}
      </Pressable>
      <Pressable style={styles.recordDeleteButton} onPress={() => onDelete(session)}>
        <Text style={styles.recordDeleteText}>삭제</Text>
      </Pressable>
    </View>
  );
};

const EmptyRecords: React.FC = () => (
  <View style={styles.emptyContainer}>
    <Text style={styles.emptyTitle}>아직 운동 기록이 없어요</Text>
    <Text style={styles.emptySubtitle}>홈 탭에서 운동을 시작하고 첫 기록을 남겨보세요.</Text>
  </View>
);

type RecordsNavigation = CompositeNavigationProp<
  BottomTabNavigationProp<AppTabParamList, 'Calendar'>,
  NativeStackNavigationProp<HistoryStackParamList>
>;

export const RecordHistoryScreen: React.FC = () => {
  const navigation = useNavigation<RecordsNavigation>();
  const { programs, reloadPrograms } = useProgramContext();
  const { sessions, deleteSessionById, clearSessions, startSession, updateSession, reloadSessions } = useWorkoutLogContext();
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
  const [calendarMode, setCalendarMode] = useState<CalendarViewMode>('month');
  const [focusedMonth, setFocusedMonth] = useState<Date>(() => startOfMonth(todayUtc()));
  const [selectedDate, setSelectedDate] = useState<Date>(() => todayUtc());
  const [isImportingHistory, setIsImportingHistory] = useState(false);
  const [monthSyncing, setMonthSyncing] = useState(false);
  const [monthSyncRemaining, setMonthSyncRemaining] = useState<number | null>(null);
  const [monthSyncProgress, setMonthSyncProgress] = useState<number>(0);
  const [monthSyncStatus, setMonthSyncStatus] = useState<string>('');
  const [monthSyncAllowed, setMonthSyncAllowed] = useState<boolean>(true);
  const [syncedSessionIds, setSyncedSessionIds] = useState<Set<string>>(() => new Set());
  const [syncedDates, setSyncedDates] = useState<Set<string>>(() => new Set());

  // Premium status
  const [isPremium, setIsPremium] = useState(false);
  const [premiumUntil, setPremiumUntil] = useState<Date | null>(null);
  const [loadingPremium, setLoadingPremium] = useState(true);

  // Load premium status
  useEffect(() => {
    loadPremiumStatus();
  }, []);

  useEffect(() => {
    SyncService.getMonthSyncStatus()
      .then((status) => {
        setMonthSyncAllowed(status.allowed);
        setMonthSyncRemaining(status.remaining);
      })
      .catch(() => null);
  }, []);

  const loadPremiumStatus = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setLoadingPremium(false);
        return;
      }

      const { data, error } = await supabase
        .from('profiles')
        .select('is_premium, premium_until')
        .eq('user_id', session.user.id)
        .single();

      if (!error && data) {
        const profileData = data as any;
        setIsPremium(profileData.is_premium || false);
        if (profileData.premium_until) {
          setPremiumUntil(new Date(profileData.premium_until));
        }
      }
    } catch (e) {
      console.error('Failed to load premium status:', e);
    } finally {
      setLoadingPremium(false);
    }
  };

  const isActivePremium = useMemo(() => {
    return isPremium || (premiumUntil && premiumUntil > new Date());
  }, [isPremium, premiumUntil]);

  const focusedMonthLabel = useMemo(() => {
    const y = focusedMonth.getUTCFullYear();
    const m = focusedMonth.getUTCMonth() + 1;
    return `${y}년 ${m}월`;
  }, [focusedMonth]);

  const handleMonthSync = useCallback(async () => {
    setMonthSyncing(true);
    setMonthSyncProgress(0);
    setMonthSyncStatus('준비 중');
    try {
      const result = await SyncService.syncMonth(focusedMonth, (value, label) => {
        setMonthSyncProgress(value);
        if (label) setMonthSyncStatus(label);
      });
        if (!result.ok) {
          if (result.reason === 'no-session') {
            Alert.alert('로그인이 필요합니다.');
          } else if (result.reason === 'not-premium') {
            Alert.alert('프리미엄 전용', '프리미엄 구독자만 동기화할 수 있습니다.');
        } else if (result.reason === 'limit') {
          Alert.alert('동기화 제한', '오늘은 월 동기화 한도를 모두 사용했습니다.');
        } else {
          Alert.alert('동기화 실패', '다시 시도해주세요.');
        }
        return;
      }
      setMonthSyncRemaining(result.remaining ?? null);
      if (result.remaining != null) {
        setMonthSyncAllowed(result.remaining > 0);
      }
      setMonthSyncProgress(1);
      setMonthSyncStatus('완료');
      await Promise.all([reloadSessions(), reloadPrograms()]);
      Alert.alert('동기화 완료', `${focusedMonthLabel} 데이터가 동기화되었습니다.`);
    } catch (e) {
      console.warn('[RecordHistory] Month sync failed', e);
      Alert.alert('동기화 실패', '다시 시도해주세요.');
      setMonthSyncProgress(0);
      setMonthSyncStatus('');
    } finally {
      setMonthSyncing(false);
      setTimeout(() => {
        setMonthSyncProgress(0);
        setMonthSyncStatus('');
      }, 600);
    }
  }, [focusedMonth, focusedMonthLabel, reloadSessions]);


  const sortedSessions = useMemo(
    () => [...sessions].sort((a, b) => {
      const dateDiff = b.date.localeCompare(a.date);
      if (dateDiff !== 0) return dateDiff;
      return (b.startedAt ?? 0) - (a.startedAt ?? 0);
    }),
    [sessions]
  );

  useEffect(() => {
    // console.log('[Debug] All Sessions:', JSON.stringify(sessions, null, 2));
  }, [sessions]);

  const handleCleanupDuplicates = useCallback(() => {
    const groups: Record<string, WorkoutSessionLog[]> = {};
    sessions.forEach(s => {
      if (!groups[s.date]) groups[s.date] = [];
      groups[s.date].push(s);
    });

    let toDelete: string[] = [];
    Object.entries(groups).forEach(([date, group]) => {
      if (group.length > 1) {
        // Sort by status (completed=2 > aborted=1 > in-progress=0) then startedAt
        const statusScore = (s: WorkoutSessionLog) =>
          s.status === 'completed' ? 2 : s.status === 'aborted' ? 1 : 0;

        group.sort((a, b) => {
          const scoreA = statusScore(a);
          const scoreB = statusScore(b);
          if (scoreA !== scoreB) return scoreB - scoreA;
          return (b.startedAt ?? 0) - (a.startedAt ?? 0);
        });

        // Keep the first one (best), delete the rest
        const losers = group.slice(1);
        losers.forEach(l => toDelete.push(l.id));
      }
    });

    if (toDelete.length === 0) {
      Alert.alert('정리할 중복 기록이 없습니다.');
      return;
    }

    Alert.alert(
      '중복 기록 정리',
      `총 ${toDelete.length}건의 중복(진행 중 등) 기록을 삭제할까요?`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () => {
            toDelete.forEach(id => deleteSessionById(id));
            Alert.alert('정리 완료');
          }
        }
      ]
    );
  }, [sessions, deleteSessionById]);

  const sessionsByDate = useMemo(() => {
    const map: Record<string, WorkoutSessionLog[]> = {};
    sessions.forEach((session) => {
      if (!map[session.date]) {
        map[session.date] = [];
      }
      map[session.date].push(session);
    });
    return map;
  }, [sessions]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const flags = await AppStorage.getWorkoutSessionSyncFlags();
        if (!active) return;
        const idSet = new Set<string>();
        const dateSet = new Set<string>();
        flags.forEach((row) => {
          if (row.isSynced) {
            idSet.add(row.id);
            dateSet.add(row.logDate);
          }
        });
        setSyncedSessionIds(idSet);
        setSyncedDates(dateSet);
      } catch (error) {
        console.warn('[RecordHistory] Failed to load sync flags', error);
      }
    })();
    return () => {
      active = false;
    };
  }, [sessions.length, monthSyncing, monthSyncProgress]);

  const monthMatrix = useMemo(() => buildMonthMatrix(focusedMonth), [focusedMonth]);
  const weekStart = useMemo(() => startOfWeek(selectedDate), [selectedDate]);
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const weekRow = useMemo(() => buildWeekRow(selectedDate), [selectedDate]);
  const selectedDateKey = formatDateKey(selectedDate);
  const selectedSessions = sessionsByDate[selectedDateKey] ?? [];

  const monthlyCompletedCount = useMemo(() => {
    if (calendarMode !== 'month') return 0;
    const year = focusedMonth.getUTCFullYear();
    const month = focusedMonth.getUTCMonth();

    return sessions.filter((session) => {
      if (session.status !== 'completed') return false;
      const [sYear, sMonth] = session.date.split('-').map(Number);
      return sYear === year && sMonth - 1 === month;
    }).length;
  }, [sessions, focusedMonth, calendarMode]);

  // useEffect(() => {
  //   console.log(`[Debug] Sessions for ${selectedDateKey}:`, JSON.stringify(selectedSessions, null, 2));
  // }, [selectedDateKey, selectedSessions]);

  const today = todayUtc();
  const handleDeleteSession = useCallback(
    (session: WorkoutSessionLog) => {
      Alert.alert('기록 삭제', `${session.date} · ${session.dayTitle} 기록을 삭제할까요?`, [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: () => deleteSessionById(session.id),
        },
      ]);
    },
    [deleteSessionById]
  );

  const handleClearAllSessions = useCallback(() => {
    Alert.alert('전체 기록 삭제', '앱에 저장된 모든 운동 기록이 사라집니다. 계속할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          clearSessions();
        },
      },
    ]);
  }, [clearSessions]);

  const handleImportJsonHistory = useCallback(async () => {
    setIsImportingHistory(true);
    try {
      const jsonModule = require('../../../backups/giho-3split-history.json');
      const payload = Array.isArray(jsonModule) ? jsonModule : jsonModule?.default ?? jsonModule;
      const jsonText = JSON.stringify(payload);
      const result = await importGihoWorkoutLogsFromJson({
        jsonText,
        programs,
        startSession,
        updateSession,
      });

      let message = `총 ${result.imported}건의 기록을 불러왔어요.`;
      if (result.skipped > 0) {
        message += `\n${result.skipped}건은 건너뛰었습니다.`;
      }

      if (result.imported > 0) {
        try {
          const dates = Array.isArray(payload)
            ? payload
                .map((item) => (item && typeof item === 'object' ? (item as any).date : null))
                .filter((value): value is string => typeof value === 'string' && DATE_KEY_REGEX.test(value))
            : [];

          const minDate = dates.length > 0 ? [...dates].sort()[0] : null;
          const maxDate = dates.length > 0 ? [...dates].sort().at(-1) ?? null : null;

          const { data: { session } } = await supabase.auth.getSession();
          const userId = session?.user?.id ?? null;

          if (!userId) {
            message += '\n\n(로그인되어 있지 않아 클라우드 업로드는 건너뛰었습니다.)';
          } else {
            const premium = await SyncService.checkPremiumStatus(userId);
            if (!premium) {
              message += '\n\n(프리미엄이 아니라 클라우드 업로드는 건너뛰었습니다.)';
            } else if (minDate && maxDate) {
              const endExclusive = addDateKeyDays(maxDate, 1);
              await SyncService.syncWorkoutLogsForRange(userId, minDate, endExclusive);
              message += '\n\n클라우드 업로드까지 완료했어요.';
            } else {
              // date 범위를 계산하지 못했을 때는 기본 동기화(최근 30일 제한이 있을 수 있음)
              await SyncService.syncTable('workout_logs', userId);
              message += '\n\n클라우드 업로드를 시도했어요.';
            }
          }
        } catch (syncError) {
          console.warn('[RecordHistory] JSON import sync failed', syncError);
          message += '\n\n(클라우드 업로드에 실패했어요. 나중에 수동 동기화를 시도해주세요.)';
        }
      }

      Alert.alert('불러오기 완료', message);
    } catch (error) {
      const message = error instanceof Error ? error.message : '알 수 없는 오류가 발생했어요.';
      Alert.alert('불러오기 실패', message);
    } finally {
      setIsImportingHistory(false);
    }
  }, [programs, startSession, updateSession]);

  useEffect(() => {
    if (calendarMode === 'month') {
      setFocusedMonth(startOfMonth(selectedDate));
    }
  }, [calendarMode, selectedDate]);

  const handleOpenSession = (session: WorkoutSessionLog) => {
    tabNavigation?.navigate('Workout', {
      screen: 'WorkoutLog',
      params: {
        programId: session.programId,
        dayId: session.dayId,
        date: session.date,
      },
    });
  };

  const handleSelectDate = (date: Date, openSession = false) => {
    setSelectedDate(date);
    if (calendarMode === 'month') {
      setFocusedMonth(startOfMonth(date));
    }
    if (openSession) {
      const key = formatDateKey(date);
      const daySessions = sessionsByDate[key];
      if (daySessions && daySessions.length > 0) {
        handleOpenSession(daySessions[0]);
      }
    }
  };

  const renderDayCell = (date: Date, isDimmed: boolean) => {
    const key = formatDateKey(date);
    const dailySessions = sessionsByDate[key] ?? [];
    const completedCount = dailySessions.filter((session) => session.status === 'completed').length;
    const inProgressCount = dailySessions.filter((session) => session.status === 'in-progress').length;
    const abortedCount = dailySessions.filter((session) => session.status === 'aborted').length;
    const hasSynced = syncedDates.has(key);
    const isSelected = isSameDay(date, selectedDate);
    const isTodayFlag = isSameDay(date, today);

    const label = isDimmed ? '' : date.getUTCDate();

    return (
      <Pressable
        key={key}
        style={[
          styles.dayCell,
          isDimmed && styles.dayCellDimmed,
          isSelected && styles.dayCellSelected,
        ]}
        onPress={() => {
          if (!isDimmed) {
            handleSelectDate(date, false);
          }
        }}
      >
        <Text style={[styles.dayLabel, isSelected && styles.dayLabelSelected]}>{label}</Text>
        {!isDimmed && isTodayFlag ? <View style={styles.dayTodayDot} /> : null}
        {!isDimmed && (completedCount > 0 || inProgressCount > 0 || abortedCount > 0) ? (
          <>
            <View style={styles.dayDotRow}>
              {inProgressCount > 0 ? <View style={[styles.dayDot, styles.dayDotInProgress]} /> : null}
              {completedCount > 0 ? <View style={[styles.dayDot, styles.dayDotCompleted]} /> : null}
              {abortedCount > 0 ? <View style={[styles.dayDot, styles.dayDotAborted]} /> : null}
            </View>
            {hasSynced ? <View style={styles.daySyncedUnderline} /> : null}
          </>
        ) : null}
      </Pressable>
    );
  };

  const resolveTabNavigation = (nav: any) => {
    let cursor = nav;
    for (let i = 0; i < 3; i += 1) {
      const routeNames = cursor?.getState?.()?.routeNames;
      if (Array.isArray(routeNames) && routeNames.includes('Home')) {
        return cursor;
      }
      cursor = cursor?.getParent?.();
    }
    return nav;
  };
  const tabNavigation = resolveTabNavigation(navigation as any);

  return (
    <SwipeableTabContainer currentTab="Calendar" navigation={tabNavigation}>
      <SafeAreaView style={styles.container}>
        {/* Premium Status Banner */}
        {!loadingPremium && isActivePremium && (
          <View style={styles.premiumBanner}>
            <Text style={styles.premiumBannerText}>✨ 프리미엄 회원</Text>
            <Text style={styles.premiumBannerSubtext}>클라우드 백업 활성화</Text>
          </View>
        )}

        <View style={styles.toggleRow}>
          {(['calendar', 'list'] as const).map((mode) => (
            <Pressable
              key={mode}
              style={[styles.toggleButton, viewMode === mode && styles.toggleButtonActive]}
              onPress={() => setViewMode(mode)}
            >
              <Text style={[styles.toggleLabel, viewMode === mode && styles.toggleLabelActive]}>
                {mode === 'calendar' ? '캘린더' : '목록 보기'}
              </Text>
            </Pressable>
          ))}
        </View>
        {viewMode === 'calendar' ? (
          <>
            <View style={styles.syncBar}>
              <View>
                <Text style={styles.syncBarTitle}>{focusedMonthLabel}</Text>
                <Text style={styles.syncBarSub}>프리미엄 · 선택한 월 동기화 (하루 1회)</Text>
                <View style={styles.syncLegendRow}>
                  <View style={styles.syncLegendItem}>
                    <View style={[styles.syncLegendDot, styles.syncLegendDotCompleted]} />
                    <Text style={styles.syncLegendLabel}>완료</Text>
                  </View>
                  <View style={styles.syncLegendItem}>
                    <View style={[styles.syncLegendDot, styles.syncLegendDotInProgress]} />
                    <Text style={styles.syncLegendLabel}>진행 중</Text>
                  </View>
                  <View style={styles.syncLegendItem}>
                    <View style={styles.syncLegendUnderline} />
                    <Text style={styles.syncLegendLabel}>클라우드 저장됨</Text>
                  </View>
                </View>
              </View>
              <Pressable
                style={[
                  styles.syncBarButton,
                  (monthSyncing || !monthSyncAllowed || (monthSyncRemaining !== null && monthSyncRemaining <= 0)) && styles.syncBarButtonDisabled,
                ]}
                onPress={handleMonthSync}
                disabled={monthSyncing || !monthSyncAllowed || (monthSyncRemaining !== null && monthSyncRemaining <= 0)}
              >
                <Text style={styles.syncBarButtonText}>
                  {monthSyncing ? '동기화 중...' : '이 달 동기화'}
                </Text>
              </Pressable>
            </View>
            {(monthSyncing || monthSyncProgress > 0) && (
              <View style={styles.syncProgress}>
                <View style={styles.syncProgressHeader}>
                  <Text style={styles.syncProgressLabel}>{monthSyncStatus || '동기화 중...'}</Text>
                  <Text style={styles.syncProgressValue}>{Math.round(monthSyncProgress * 100)}%</Text>
                </View>
                <View style={styles.syncProgressBar}>
                  <View style={[styles.syncProgressFill, { width: `${Math.min(100, Math.max(0, monthSyncProgress * 100))}%` }]} />
                </View>
              </View>
            )}
          </>
        ) : null}
        {viewMode === 'list' ? (
          <>
            <View style={styles.devActions}>
              <Pressable style={[styles.devButton, styles.devButtonDanger]} onPress={handleClearAllSessions}>
                <Text style={styles.devButtonText}>전체 삭제</Text>
              </Pressable>
              <Pressable style={[styles.devButton, styles.devButtonPrimary]} onPress={handleCleanupDuplicates}>
                <Text style={styles.devButtonText}>중복 정리</Text>
              </Pressable>
              <Pressable
                style={[styles.devButton, styles.devButtonPrimary, isImportingHistory && styles.devButtonDisabled]}
                onPress={handleImportJsonHistory}
                disabled={isImportingHistory}
              >
                <Text style={styles.devButtonText}>
                  {isImportingHistory ? '로딩 중...' : 'JSON 불러오기'}
                </Text>
              </Pressable>
            </View>
            <FlatList
              contentContainerStyle={sortedSessions.length === 0 ? styles.emptyPadding : styles.listContent}
              data={sortedSessions}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <RecordItem
                  session={item}
                  isSynced={syncedSessionIds.has(item.id)}
                  onPress={handleOpenSession}
                  onDelete={handleDeleteSession}
                />
              )}
              ListEmptyComponent={<EmptyRecords />}
            />
          </>
        ) : (
          <ScrollView style={styles.calendarScroll} contentContainerStyle={styles.calendarScrollContent}>
            <View style={styles.calendarContainer}>
              <View style={styles.calendarHeader}>
                <Pressable
                  style={styles.calendarNavButton}
                  onPress={() => {
                    if (calendarMode === 'month') {
                      setFocusedMonth(addMonths(focusedMonth, -1));
                    } else {
                      setSelectedDate((current) => addDays(current, -7));
                    }
                  }}
                >
                  <Text style={styles.calendarNavText}>◀︎</Text>
                </Pressable>
                <View style={styles.calendarTitleWrapper}>
                  <Text style={styles.calendarTitle}>
                    {calendarMode === 'month'
                      ? `${focusedMonth.getUTCFullYear()}년 ${focusedMonth.getUTCMonth() + 1}월`
                      : `${weekStart.getUTCFullYear()}년 ${weekStart.getUTCMonth() + 1}월 ${weekStart.getUTCDate()}일 ~ ${weekEnd.getUTCMonth() + 1}월 ${weekEnd.getUTCDate()}일`}
                  </Text>
                  {calendarMode === 'month' ? (
                    <Text style={styles.monthlyCountText}>이번 달 운동 {monthlyCompletedCount}회 완료</Text>
                  ) : null}
                  <View style={styles.calendarModeRow}>
                    {(['month', 'week'] as const).map((mode) => (
                      <Pressable
                        key={mode}
                        style={[styles.calendarModeButton, calendarMode === mode && styles.calendarModeButtonActive]}
                        onPress={() => setCalendarMode(mode)}
                      >
                        <Text style={[styles.calendarModeLabel, calendarMode === mode && styles.calendarModeLabelActive]}>
                          {mode === 'month' ? '월간' : '주간'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
                <Pressable
                  style={styles.calendarNavButton}
                  onPress={() => {
                    if (calendarMode === 'month') {
                      setFocusedMonth(addMonths(focusedMonth, 1));
                    } else {
                      setSelectedDate((current) => addDays(current, 7));
                    }
                  }}
                >
                  <Text style={styles.calendarNavText}>▶︎</Text>
                </Pressable>
              </View>
              <View style={styles.weekdayRow}>
                {['월', '화', '수', '목', '금', '토', '일'].map((label) => (
                  <Text key={label} style={styles.weekdayLabel}>
                    {label}
                  </Text>
                ))}
              </View>
              {calendarMode === 'month' ? (
                monthMatrix.map((week, weekIndex) => (
                  <View key={weekIndex.toString()} style={styles.weekRow}>
                    {week.map((day) => renderDayCell(day, day.getUTCMonth() !== focusedMonth.getUTCMonth()))}
                  </View>
                ))
              ) : (
                <View style={styles.weekRow}>
                  {weekRow.map((day) => renderDayCell(day, false))}
                </View>
              )}
            </View>
            <View style={styles.selectionSummary}>
              <Text style={styles.selectionTitle}>선택 날짜: {selectedDateKey}</Text>
              {selectedSessions.length > 0 ? (
                selectedSessions.map((session) => (
                  <Pressable key={session.id} style={styles.selectionCard} onPress={() => handleOpenSession(session)}>
                    <Text style={styles.selectionProgram}>{session.programName}</Text>
                    <Text style={styles.selectionDay}>{session.dayTitle}</Text>
                    <Text
                      style={[
                        styles.selectionStatus,
                        session.status === 'completed' ? styles.selectionStatusCompleted : styles.selectionStatusInProgress,
                      ]}
                    >
                      {session.status === 'completed' ? '완료' : '진행 중'}
                    </Text>
                  </Pressable>
                ))
              ) : (
                <Text style={styles.selectionEmpty}>해당 날짜에는 기록이 없어요.</Text>
              )}
            </View>
          </ScrollView>
        )}
      </SafeAreaView>
    </SwipeableTabContainer>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050607',
  },
  premiumBanner: {
    backgroundColor: '#1A1F2E',
    borderBottomWidth: 1,
    borderBottomColor: '#FFD700',
    paddingVertical: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  toggleRow: {
    flexDirection: 'row',
    padding: 16,
    gap: 8,
  },
  devActions: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 8,
    gap: 8,
  },
  devButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0F172A',
  },
  devButtonPrimary: {
    borderColor: '#3B82F6',
    backgroundColor: '#2563EB55',
  },
  devButtonDanger: {
    borderColor: '#DC2626',
    backgroundColor: '#DC262633',
  },
  devButtonDisabled: {
    opacity: 0.6,
  },
  devButtonText: {
    color: '#F9FAFB',
    fontSize: 14,
    fontWeight: '600',
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0F172A',
  },
  toggleButtonActive: {
    backgroundColor: '#2563EB33',
    borderColor: '#3B82F6',
  },
  toggleLabel: {
    textAlign: 'center',
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '500',
  },
  toggleLabelActive: {
    color: '#F9FAFB',
  },
  syncBar: {
    marginHorizontal: 16,
    marginBottom: 6,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0B1424',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  syncBarTitle: {
    color: '#F9FAFB',
    fontSize: 14,
    fontWeight: '700',
  },
  syncBarSub: {
    color: '#9CA3AF',
    fontSize: 11,
    marginTop: 1,
  },
  syncLegendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  syncLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  syncLegendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  syncLegendDotCompleted: {
    backgroundColor: '#34D399',
  },
  syncLegendDotInProgress: {
    backgroundColor: '#F97316',
  },
  syncLegendUnderline: {
    width: 16,
    height: 2,
    borderRadius: 999,
    backgroundColor: '#60A5FA',
  },
  syncLegendLabel: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
  },
  syncProgress: {
    marginTop: 10,
    backgroundColor: '#1F2530',
    padding: 12,
    borderRadius: 10,
    gap: 6,
  },
  syncProgressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  syncProgressLabel: {
    fontSize: 12,
    color: '#DDE3EE',
  },
  syncProgressValue: {
    fontSize: 12,
    color: '#8FA3C2',
  },
  syncProgressBar: {
    height: 8,
    backgroundColor: '#111723',
    borderRadius: 6,
    overflow: 'hidden',
  },
  syncProgressFill: {
    height: '100%',
    backgroundColor: '#4C8DF6',
  },
  syncBarButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#2563EB',
  },
  syncBarButtonDisabled: {
    opacity: 0.35,
  },
  syncBarButtonText: {
    color: '#F9FAFB',
    fontWeight: '700',
    fontSize: 13,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  emptyPadding: {
    flexGrow: 1,
    padding: 24,
    justifyContent: 'center',
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 12,
  },
  recordInfo: {
    flex: 1,
  },
  recordInfoButton: {
    flex: 1,
  },
  recordTitle: {
    color: '#CBD5F5',
    fontSize: 12,
    fontWeight: '600',
  },
  recordProgram: {
    color: '#9CA3AF',
    fontSize: 11,
    marginTop: 1,
  },
  recordCloudLabel: {
    color: '#60A5FA',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  recordStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    minWidth: 44,
    alignItems: 'center',
  },
  recordStatusPillCompleted: {
    borderColor: '#059669',
    backgroundColor: '#064E3B',
  },
  recordStatusPillPending: {
    borderColor: '#D97706',
    backgroundColor: '#78350F',
  },
  recordStatusLabel: {
    color: '#F9FAFB',
    fontSize: 11,
    fontWeight: '700',
  },
  recordDeleteButton: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#1F2937',
  },
  recordDeleteText: {
    color: '#9CA3AF',
    fontSize: 11,
    fontWeight: '500',
  },
  emptyContainer: {
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 8,
  },
  emptySubtitle: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
  },
  calendarScroll: {
    flex: 1,
  },
  calendarScrollContent: {
    paddingBottom: 20,
  },
  calendarContainer: {
    paddingHorizontal: 12,
    paddingBottom: 12,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  calendarNavButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  calendarNavText: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '600',
  },
  calendarTitleWrapper: {
    flex: 1,
    paddingHorizontal: 12,
  },
  calendarTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  monthlyCountText: {
    color: '#3B82F6',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  calendarModeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
  },
  calendarModeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  calendarModeButtonActive: {
    backgroundColor: '#2563EB33',
    borderColor: '#3B82F6',
  },
  calendarModeLabel: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '500',
  },
  calendarModeLabelActive: {
    color: '#F9FAFB',
  },
  weekdayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginBottom: 4,
  },
  weekdayLabel: {
    width: `${100 / 7}%`,
    textAlign: 'center',
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '600',
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    borderRadius: 12,
    padding: 4,
    justifyContent: 'space-between',
    alignItems: 'center',
    position: 'relative',
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  dayCellDimmed: {
    opacity: 0.4,
  },
  dayCellSelected: {
    borderColor: '#3B82F6',
    backgroundColor: '#1E40AF55',
  },
  dayLabel: {
    color: '#F9FAFB',
    fontSize: 14,
    fontWeight: '600',
  },
  dayLabelSelected: {
    color: '#FFFFFF',
  },
  dayTodayDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#F97316',
  },
  dayDotRow: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 6,
  },
  dayDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dayDotCompleted: {
    backgroundColor: '#34D399',
  },
  dayDotInProgress: {
    backgroundColor: '#F97316',
  },
  dayDotAborted: {
    backgroundColor: '#9CA3AF',
  },
  daySyncedUnderline: {
    marginTop: 4,
    height: 2,
    width: 16,
    borderRadius: 999,
    backgroundColor: '#60A5FA',
  },
  selectionSummary: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
    marginTop: 8,
  },
  selectionTitle: {
    color: '#F9FAFB',
    fontSize: 14,
    fontWeight: '600',
  },
  selectionCard: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  selectionProgram: {
    color: '#F9FAFB',
    fontSize: 15,
    fontWeight: '600',
  },
  selectionDay: {
    color: '#CBD5F5',
    marginTop: 4,
    fontSize: 13,
  },
  selectionStatus: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '700',
  },
  selectionStatusCompleted: {
    color: '#34D399',
  },
  selectionStatusInProgress: {
    color: '#F97316',
  },
  selectionEmpty: {
    color: '#9CA3AF',
    fontSize: 13,
  },
});
