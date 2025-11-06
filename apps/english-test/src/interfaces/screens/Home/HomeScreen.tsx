import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  Platform,
  Modal,
  useColorScheme,
} from 'react-native';
import DateTimePicker, {
  DateTimePickerAndroid,
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Calendar, DateData } from 'react-native-calendars';
import { SafeAreaView } from 'react-native-safe-area-context';
import Colors from '@shared/constants/Colors';
import { 
  WordCard,
  Card,
  DailyStudyButton,
  StreakDisplay,
  EmptyState,
  ErrorToast,
  LoadingSpinner,
  LevelBadge,
  BannerAdSlot,
} from '@interfaces/components';
import { useWordStore, useAppStore, useDailyProgressStore, useCheckinStore } from '@application/store';
import { addDays, getDaysDifference, getKstDateString, formatKstDate } from '@shared/utils/date';
import { getUserProfile, getDailyRecommendation, getCompletedDatesSince, getTotalLearnedWordCount } from '@infrastructure/db/userDb';
import { unlockPastDateWithAd } from '@application/services/rewardService';
import { useProfileStore } from '@application/store/profileStore';
import { useKstMidnightWatcher } from '@interfaces/hooks/useKstMidnightWatcher';

const calculateStreakInfo = (checkedDates?: Set<string>) => {
  if (!checkedDates || checkedDates.size === 0) {
    return { current: 0, best: 0, size: 0 };
  }

  const today = getKstDateString();
  const dates = Array.from(checkedDates).sort();

  let best = 0;
  let run = 0;
  for (let i = 0; i < dates.length; i++) {
    if (i === 0) {
      run = 1;
    } else {
      const prev = dates[i - 1];
      const cur = dates[i];
      run = getDaysDifference(prev, cur) === 1 ? run + 1 : 1;
    }
    if (run > best) {
      best = run;
    }
  }

  let current = 0;
  const yesterday = addDays(today, -1);
  const anchor = checkedDates.has(today)
    ? today
    : checkedDates.has(yesterday)
      ? yesterday
      : null;

  if (anchor) {
    let d = anchor;
    while (checkedDates.has(d)) {
      current += 1;
      d = addDays(d, -1);
    }
  }

  return {
    current,
    best,
    size: checkedDates.size,
  };
};

export const HomeScreen: React.FC = () => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];

  const navigationTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldFetchImmediatelyRef = useRef(false);
  
  const { 
    todayWord, 
    isLoading, 
    error, 
    fetchTodayWord,
    fetchWordByDate,
    refresh,
    clearError,
  } = useWordStore();
  
  const { isInitialized, isInitializing } = useAppStore();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [canAccessDate, setCanAccessDate] = useState(true);
  const [isDatePickerVisible, setIsDatePickerVisible] = useState(false);
  const [iosTempDate, setIosTempDate] = useState(new Date());
  const [totalLearnedWords, setTotalLearnedWords] = useState<number | null>(null);

  // ⬇️ 추가: 커스텀 캘린더 상태
  const [calendarVisible, setCalendarVisible] = useState(false);
  const [markedDates, setMarkedDates] = useState<Record<string, any>>({});

  const setProfile = useProfileStore(state => state.setProfile);
  const checkedDates = useCheckinStore(state => state.checkedDates);
  const streakInfo = useMemo(() => calculateStreakInfo(checkedDates), [checkedDates]);
  const isCurrentDateCompleted = useDailyProgressStore(state => state.isCurrentDateCompleted);

  useEffect(() => {
    // ✅ 초기화 완료 후에만 단어 가져오기
    if (isInitialized && !todayWord) {
      fetchTodayWord();
    }
  }, [isInitialized, todayWord, fetchTodayWord]);

  useEffect(() => {
    // ✅ 사용자 score 가져오기
    const loadUserScore = async () => {
      if (isInitialized) {
        const profile = await getUserProfile();
        if (profile) {
          setProfile(profile);
        }
      }
    };
    loadUserScore();
  }, [isInitialized, setProfile]);

  // 자정(KST) 넘어가면 팝업 → 확인 시 오늘로 갱신
  useKstMidnightWatcher({
    currentDateKst: formatKstDate(selectedDate),
    onConfirmChange: async () => {
      handleToday();
    },
  });

  useEffect(() => {
    // 에러가 있으면 토스트 표시
    if (error) {
      setToastMessage(error);
      setToastVisible(true);
    }
  }, [error]);

  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    let isMounted = true;
    (async () => {
      try {
        const count = await getTotalLearnedWordCount();
        if (isMounted) {
          setTotalLearnedWords(count);
        }
      } catch (err) {
        console.warn('⚠️ [Home] Failed to load learned word count:', err);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [isInitialized, isCurrentDateCompleted]);

  const clampToToday = (date: Date): Date => {
    const candidate = new Date(date);
    const today = new Date();
    if (candidate.getTime() > today.getTime()) {
      return today;
    }
    return candidate;
  };

  const selectDate = (date: Date, options?: { immediate?: boolean }) => {
    shouldFetchImmediatelyRef.current = options?.immediate ?? false;
    setSelectedDate(clampToToday(date));
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refresh();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToastHide = () => {
    setToastVisible(false);
    clearError();
  };

  const handleUnlockDate = async () => {
    const dateStr = formatKstDate(selectedDate);
    console.log(`🔓 [Home] Attempting to unlock date: ${dateStr}`);
    
    // 로딩 시작
    setIsRefreshing(true);
    
    try {
      // 광고 시청 및 잠금 해제
      const success = await unlockPastDateWithAd(dateStr);
      
      if (success) {
        setToastMessage('✅ 잠금 해제 완료! 단어를 불러오는 중...');
        setToastVisible(true);
        
        // 잠금 해제 성공 → 접근 가능으로 변경
        setCanAccessDate(true);
        
        // 단어 로드
        await fetchWordByDate(dateStr);
        setToastMessage('✅ 단어를 성공적으로 불러왔습니다!');
      }
    } catch (error: any) {
      console.error('❌ [Home] Unlock failed:', error);
      setToastMessage(error.message || '잠금 해제에 실패했습니다.');
      setToastVisible(true);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handlePreviousDay = () => {
    if (isRefreshing || isLoading) {
      return;
    }
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() - 1);
    selectDate(newDate);
  };

  const handleNextDay = () => {
    if (isRefreshing || isLoading) {
      return;
    }
    const today = new Date();
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + 1);
    if (newDate <= today) {
      selectDate(newDate);
    }
  };

  const handleToday = () => {
    if (isRefreshing || isLoading) {
      return;
    }
    selectDate(new Date(), { immediate: true });
    setCanAccessDate(true);
  };

  // ⬇️ 변경: 네이티브 피커 열지 않고 커스텀 캘린더 모달 오픈
  const handleDatePress = () => {
    if (isRefreshing || isLoading) {
      return;
    }
    setCalendarVisible(true);
  };

  const handleIosDateChange = (_event: DateTimePickerEvent, date?: Date) => {
    if (date) {
      setIosTempDate(date);
    }
  };

  const closeDatePicker = () => {
    setIsDatePickerVisible(false);
  };

  const handleIosConfirm = () => {
    selectDate(iosTempDate, { immediate: true });
    setIsDatePickerVisible(false);
  };

  // ⬇️ 추가: 캘린더 모달 핸들러 & 마킹 빌더
  const closeCalendar = () => setCalendarVisible(false);

  const handleCalendarDayPress = (day: DateData) => {
    const selected = new Date(day.year, day.month - 1, day.day);
    selectDate(selected, { immediate: true });
    setCalendarVisible(false);
  };

  const rebuildMarkedDates = useCallback(async () => {
    const today = new Date();
    const todayStr = getKstDateString();
    const daysToCheck = 60;
  
    // YYYY-MM-DD 리스트
    const dateList: string[] = [];
    for (let i = 0; i <= daysToCheck; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      dateList.push(formatKstDate(d));
    }
  
    // 1) 단어 존재 여부
    const wordExistList = await Promise.all(
      dateList.map(async (ds) => {
        try {
          const rec = await getDailyRecommendation(ds);
          return { ds, hasWord: !!rec };
        } catch {
          return { ds, hasWord: false };
        }
      })
    );
  
    // 2) 학습 완료 여부
    const completedDates = await getCompletedDatesSince(daysToCheck);
    const completedSet = new Set(completedDates);

    // 빠른 조회를 위해 맵으로
    const wordMap = new Map(wordExistList.map((x) => [x.ds, x.hasWord]));
  
    const next: Record<string, any> = {};
    for (const ds of dateList) {
      const hasWord = !!wordMap.get(ds);
      const done = completedSet.has(ds);
  
      const dots = [];
      if (hasWord) {
        dots.push({ key: 'word', color: colors.tint }); // 단어 있음 = 파란 점
      } else {
        // 단어 없으면 흐린 점(선택) — 지우고 싶으면 이 블록 삭제
        dots.push({ key: 'empty', color: colors.divider });
      }
      if (done) {
        dots.push({ key: 'done', color: '#22c55e' });   // 학습 완료 = 초록 점
      }
  
      next[ds] = {
        ...(next[ds] || {}),
        dots,
        disabled: ds > todayStr,
        disableTouchEvent: ds > todayStr,
      };
    }
  
    // 현재 선택일 하이라이트 유지
    const selectedStr = formatKstDate(selectedDate);
    next[selectedStr] = {
      ...(next[selectedStr] || {}),
      selected: true,
      selectedColor: colors.tint,
    };
  
    setMarkedDates(next);
  }, [colors.tint, colors.divider, selectedDate]);

  useEffect(() => {
    if (calendarVisible) {
      void rebuildMarkedDates();
    }
  }, [calendarVisible, rebuildMarkedDates]);

  

  const checkDateAccess = useCallback(async (date: Date) => {
    const dateStr = formatKstDate(date);
    const todayStr = getKstDateString();
    
    // ✅ 해당 날짜의 학습 완료 상태 확인
    await useDailyProgressStore.getState().checkDateCompletion(dateStr);
    
    if (dateStr === todayStr) {
      setCanAccessDate(true);
      await fetchTodayWord();
      return;
    }
    
    // 과거 날짜 체크
    const rec = await getDailyRecommendation(dateStr);
    setCanAccessDate(!!rec);
    
    if (rec) {
      // 과거 날짜 단어 로드
      await fetchWordByDate(dateStr);
    }
  }, [fetchTodayWord, fetchWordByDate]);

  const isToday = formatKstDate(selectedDate) === getKstDateString();
  const isBusy = isRefreshing || isLoading;

  useEffect(() => {
    if (!isInitialized) {
      return;
    }

    if (navigationTimeoutRef.current) {
      clearTimeout(navigationTimeoutRef.current);
      navigationTimeoutRef.current = null;
    }

    const delay = shouldFetchImmediatelyRef.current ? 0 : 300;
    const dateSnapshot = new Date(selectedDate);

    navigationTimeoutRef.current = setTimeout(() => {
      navigationTimeoutRef.current = null;
      void checkDateAccess(dateSnapshot);
    }, delay);

    shouldFetchImmediatelyRef.current = false;

    return () => {
      if (navigationTimeoutRef.current) {
        clearTimeout(navigationTimeoutRef.current);
        navigationTimeoutRef.current = null;
      }
    };
  }, [selectedDate, isInitialized, checkDateAccess]);

  const renderContent = () => {
    // ✅ 앱 초기화 중
    if (isInitializing) {
      return (
        <View style={styles.centerContainer}>
          <LoadingSpinner text="앱을 초기화하는 중..." />
        </View>
      );
    }

    // ✅ 단어 로딩 중
    if (isLoading && !todayWord) {
      return (
        <View style={styles.centerContainer}>
          <LoadingSpinner text="오늘의 단어를 불러오는 중..." />
        </View>
      );
    }

    if (!todayWord && !isLoading) {
      return (
        <EmptyState
          title="오늘의 단어가 없습니다"
          description="네트워크 연결을 확인하거나 잠시 후 다시 시도해주세요."
          actionTitle="다시 시도"
          onAction={handleRefresh}
        />
      );
    }

    return (
      <View style={styles.content}>
        {todayWord && (
          <>
            <WordCard
              word={todayWord}
              showDate={true}
              onRefresh={handleRefresh}
              isLoading={isRefreshing}
            />

            <Card padding={20} margin={0} style={styles.summaryCard}>
              <View style={styles.summaryStatusRow}>
                <View>
                  <Text style={[styles.summaryDate, { color: colors.textSecondary }]}>
                    {formatKstDate(selectedDate)}
                  </Text>
                  <Text style={[styles.summaryStatusLabel, { color: colors.textSecondary }]}>
                    학습 상태
                  </Text>
                </View>
                <Text
                  style={[
                    styles.summaryStatusValue,
                    { color: isCurrentDateCompleted ? colors.success : colors.warning },
                  ]}
                >
                  {isCurrentDateCompleted ? '완료' : '미완료'}
                </Text>
              </View>

              <View style={styles.summaryButtonWrapper}>
                <DailyStudyButton currentDate={formatKstDate(selectedDate)} />
              </View>

              <View style={styles.summaryStatsSection}>
                <View style={styles.summaryStatsRow}>
                  <View style={[styles.summaryStatItem, { borderColor: colors.cardBorder }]}>
                    <Text style={[styles.summaryStatValue, { color: colors.text }]}>
                      {streakInfo.current}
                    </Text>
                    <Text style={[styles.summaryStatLabel, { color: colors.textSecondary }]}>
                      연속 출석
                    </Text>
                  </View>
                  <View style={[styles.summaryStatItem, { borderColor: colors.cardBorder }]}>
                    <Text style={[styles.summaryStatValue, { color: colors.text }]}>
                      {streakInfo.best}
                    </Text>
                    <Text style={[styles.summaryStatLabel, { color: colors.textSecondary }]}>
                      최고 기록
                    </Text>
                  </View>
                </View>

                <View style={styles.summaryStatsRow}>
                  <View style={[styles.summaryStatItem, { borderColor: colors.cardBorder }]}>
                    <Text style={[styles.summaryStatValue, { color: colors.text }]}>
                      {streakInfo.size}
                    </Text>
                    <Text style={[styles.summaryStatLabel, { color: colors.textSecondary }]}>
                      총 출석
                    </Text>
                  </View>
                  <View style={[styles.summaryStatItem, { borderColor: colors.cardBorder }]}>
                    <Text style={[styles.summaryStatValue, { color: colors.text }]}>
                      {totalLearnedWords !== null ? totalLearnedWords : '…'}
                    </Text>
                    <Text style={[styles.summaryStatLabel, { color: colors.textSecondary }]}>
                      학습 단어
                    </Text>
                  </View>
                </View>
              </View>
            </Card>

            {/* <StreakDisplay /> */}
          </>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <View style={styles.headerSide} />
        
        <View style={styles.headerCenter}>
          <Text style={[styles.title, { color: colors.text }]}>
            {isToday ? '오늘의 단어' : '과거 단어'}
          </Text>
        </View>
        
        <View style={styles.headerSide}>
          {isInitialized && <LevelBadge variant="header" />}
        </View>
      </View>

      {/* 날짜 네비게이션 */}
      <View style={[styles.dateNavigation, { backgroundColor: colors.backgroundSecondary, borderBottomColor: colors.divider }]}>
        <TouchableOpacity 
          style={[
            styles.navButton, 
            { backgroundColor: colors.card, borderColor: colors.cardBorder },
            isBusy && styles.navButtonDisabled,
          ]}
          onPress={handlePreviousDay}
          disabled={isBusy}
        >
          <Text style={[styles.navButtonText, { color: colors.text }]}>◀</Text>
        </TouchableOpacity>

        <View style={styles.dateCenter}>
          <TouchableOpacity
            style={[
              styles.dateDisplay,
              { borderColor: colors.cardBorder, backgroundColor: colors.card },
              isBusy && styles.navButtonDisabled,
            ]}
            onPress={handleDatePress}
            disabled={isBusy}
          >
            <Text style={[styles.dateDisplayText, { color: colors.text }]}>
              {formatKstDate(selectedDate)}
            </Text>
          </TouchableOpacity>

          {/* <TouchableOpacity
            style={[
              styles.todayButton,
              { backgroundColor: colors.tint },
              (isBusy || isToday) && styles.todayButtonDisabled,
            ]}
            onPress={handleToday}
            disabled={isBusy || isToday}
          >
            <Text style={[styles.todayButtonText, { color: colors.background }]}>
              오늘로
            </Text>
          </TouchableOpacity> */}
        </View>

        <TouchableOpacity 
          style={[
            styles.navButton, 
            { backgroundColor: colors.card, borderColor: colors.cardBorder },
            (isToday || isBusy) && styles.navButtonDisabled
          ]}
          onPress={handleNextDay}
          disabled={isToday || isBusy}
        >
          <Text style={[styles.navButtonText, { color: colors.text }]}>▶</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={[colors.tint]}
            tintColor={colors.tint}
          />
        }
      >
        {!canAccessDate && !isToday ? (
          <View style={[styles.lockedContainer, { backgroundColor: colors.card }]}>
            <Text style={[styles.lockedTitle, { color: colors.text }]}>🔒 잠긴 날짜</Text>
            <Text style={[styles.lockedDescription, { color: colors.textSecondary }]}>
              이 날짜의 단어를 보려면{'\n'}광고를 시청하세요
            </Text>
            <TouchableOpacity 
              style={[
                styles.unlockButton, 
                { backgroundColor: colors.warning },
                isRefreshing && styles.unlockButtonDisabled
              ]}
              onPress={handleUnlockDate}
              disabled={isRefreshing}
            >
              {isRefreshing ? (
                <LoadingSpinner size="small" color="#fff" />
              ) : (
                <Text style={styles.unlockButtonText}>📺 광고 보고 잠금 해제</Text>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          renderContent()
        )}
      </ScrollView>

      {/* ⬇️ 추가: 달력 모달 (단어 유무 dot 표시) */}
      <Modal
        visible={calendarVisible}
        transparent
        animationType="fade"
        onRequestClose={closeCalendar}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Calendar
              markingType="multi-dot"
              initialDate={formatKstDate(selectedDate)}
              maxDate={getKstDateString()}
              markedDates={markedDates}
              onDayPress={handleCalendarDayPress}
              theme={{
                calendarBackground: colors.card,
                dayTextColor: colors.text,
                monthTextColor: colors.text,
                textDisabledColor: colors.textSecondary,
                arrowColor: colors.tint,
                todayTextColor: colors.tint,
                selectedDayBackgroundColor: colors.tint,
                selectedDayTextColor: colors.background,
              }}
            />
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalActionButton, { backgroundColor: colors.cardBorder }]}
                onPress={closeCalendar}
              >
                <Text style={[styles.modalActionText, { color: colors.text }]}>닫기</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalActionButton, { backgroundColor: colors.tint }]}
                onPress={() => {
                  handleToday();
                  setCalendarVisible(false);
                }}
              >
                <Text style={[styles.modalActionText, { color: colors.background }]}>오늘</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <View style={styles.bannerContainer}>
        <BannerAdSlot provider="google" />
      </View>

      <ErrorToast
        visible={toastVisible}
        message={toastMessage}
        type={error ? 'error' : 'success'}
        onHide={handleToastHide}
      />

      {Platform.OS === 'ios' && (
        <Modal
          visible={isDatePickerVisible}
          transparent
          animationType="fade"
          onRequestClose={closeDatePicker}
        >
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
              <DateTimePicker
                value={iosTempDate}
                mode="date"
                display="inline"
                maximumDate={new Date()}
                onChange={handleIosDateChange}
                style={styles.iosPicker}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={[styles.modalActionButton, { backgroundColor: colors.cardBorder }]}
                  onPress={closeDatePicker}
                >
                  <Text style={[styles.modalActionText, { color: colors.text }]}>취소</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalActionButton, { backgroundColor: colors.tint }]}
                  onPress={handleIosConfirm}
                >
                  <Text style={[styles.modalActionText, { color: colors.background }]}>확인</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  headerSide: {
    width: 80,
    alignItems: 'flex-end',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
  },
  bannerContainer: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  scoreLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
    opacity: 0.9,
  },
  scoreMax: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
    opacity: 0.8,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 16,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  summaryCard: {
    marginBottom: 12,
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  summaryHeaderText: {
    flex: 1,
    marginRight: 12,
  },
  summaryDate: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  summaryWord: {
    fontSize: 26,
    fontWeight: '700',
  },
  summaryIpa: {
    fontSize: 16,
    fontWeight: '600',
  },
  summaryPos: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  summaryMeanings: {
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    gap: 8,
  },
  summaryMeaningText: {
    fontSize: 15,
    lineHeight: 22,
  },
  summaryMeaningEmpty: {
    fontSize: 14,
  },
  summaryStatusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  summaryStatusLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  summaryStatusValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  summaryButtonWrapper: {
    marginBottom: 16,
  },
  summaryStatsSection: {
    gap: 12,
  },
  summaryStatsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  summaryStatItem: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 4,
  },
  summaryStatValue: {
    fontSize: 18,
    fontWeight: '700',
  },
  summaryStatLabel: {
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  dateNavigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  navButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  navButtonDisabled: {
    opacity: 0.3,
  },
  navButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  dateCenter: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  dateDisplay: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
  },
  dateDisplayText: {
    fontSize: 16,
    fontWeight: '600',
  },
  todayButton: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  todayButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  todayButtonDisabled: {
    opacity: 0.3,
  },
  lockedContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    margin: 16,
    borderRadius: 16,
  },
  lockedTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  lockedDescription: {
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 24,
  },
  unlockButton: {
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
  },
  unlockButtonDisabled: {
    opacity: 0.6,
  },
  unlockButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 24,
  },
  modalContent: {
    width: '100%',
    borderRadius: 16,
    padding: 16,
  },
  iosPicker: {
    width: '100%',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 12,
  },
  modalActionButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalActionText: {
    fontWeight: '600',
    fontSize: 15,
  },
});
