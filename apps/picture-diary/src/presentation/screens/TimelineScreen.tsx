import React, { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  ListRenderItemInfo,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import useAuth from '../hooks/useAuth';
import useDiaryEntries from '../hooks/useDiaryEntries';
import { CareMetricKey, CareQuickNoteId, DiaryEntry } from '../../domain/entities/DiaryEntry';
import { RootStackParamList } from '../navigation/types';
import { CARE_METRIC_OPTION_MAP, CARE_METRIC_PRESETS, CareMetricOption } from '../constants/carePresets';

type Navigation = NativeStackNavigationProp<RootStackParamList>;

const formatDate = (isoString: string): string => {
  try {
    const date = new Date(isoString);
    return date.toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      weekday: 'short',
    });
  } catch (error) {
    return isoString;
  }
};

type ViewMode = 'photo' | 'compact' | 'calendar';

type CalendarDay = {
  date: Date;
  key: string;
  isCurrentMonth: boolean;
};

const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'];

const toDateKey = (date: Date): string => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const CARE_REMINDER_SUGGESTIONS: Record<CareQuickNoteId, { title: string; description: string }> = {
  note_medicine: {
    title: '약 복용 체크',
    description: '약 복용 시간을 기록하고 다음 복용 시간을 미리 계획해보세요.',
  },
  note_walk: {
    title: '산책 루틴',
    description: '산책 거리를 기록하고 컨디션 변화를 복기해보면 좋아요.',
  },
  note_hydration: {
    title: '수분 섭취',
    description: '물그릇을 다시 채워주고 섭취량을 가볍게 체크해보세요.',
  },
  note_cuddle: {
    title: '휴식과 스킨십',
    description: '안정감을 느낄 수 있도록 편안한 시간을 다시 마련해 주세요.',
  },
};

type CareTrendTimelineEntry = {
  emoji: string;
  hasData: boolean;
};

type CareTrendRow = {
  key: CareMetricKey;
  label: string;
  latestOption: CareMetricOption | null;
  timeline: CareTrendTimelineEntry[];
  hasAnyData: boolean;
};

const TimelineScreen: React.FC = () => {
  const navigation = useNavigation<Navigation>();
  const { user, logout, isMock } = useAuth();
  const { entries, loading, refresh } = useDiaryEntries(user?.id);
  const [viewMode, setViewMode] = useState<ViewMode>('photo');
  const [currentMonth, setCurrentMonth] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  useLayoutEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <TouchableOpacity onPress={() => logout()} style={styles.headerButton}>
          <Text style={styles.headerButtonText}>로그아웃</Text>
        </TouchableOpacity>
      ),
    });
  }, [navigation, logout]);

  const getSnippet = (text?: string | null) => {
    if (!text) return '';
    const trimmed = text.replace(/\s+/g, ' ').trim();
    if (trimmed.length <= 60) {
      return trimmed;
    }
    return `${trimmed.slice(0, 57)}...`;
  };

  const renderItem = ({ item }: ListRenderItemInfo<DiaryEntry>) => {
    const snippet = getSnippet(item.content);

    if (viewMode === 'compact') {
      return (
        <TouchableOpacity
          style={styles.compactRow}
          onPress={() => navigation.navigate('EntryDetail', { entryId: item.id })}
        >
          <View style={styles.compactTextContainer}>
            <Text style={styles.compactTitle} numberOfLines={1}>
              {item.title || '제목 없음'}
            </Text>
            <Text style={styles.compactMeta}>{formatDate(item.createdAt)}</Text>
          </View>
          {snippet ? (
            <Text style={styles.compactSnippet} numberOfLines={1}>
              {snippet}
            </Text>
          ) : null}
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity
        style={styles.entryCard}
        onPress={() => navigation.navigate('EntryDetail', { entryId: item.id })}
      >
        {item.photoUri ? <Image source={{ uri: item.photoUri }} style={styles.entryImage} /> : null}
        <View style={styles.entryContent}>
          <Text style={styles.entryDate}>{formatDate(item.createdAt)}</Text>
          <Text style={styles.entryTitle} numberOfLines={1}>
            {item.title || '제목 없음'}
          </Text>
          {snippet ? (
            <Text style={styles.entryMeta} numberOfLines={2}>
              {snippet}
            </Text>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmpty = (): React.ReactElement => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyTitle}>첫 기록을 시작해보세요</Text>
      <Text style={styles.emptyDescription}>
        사진을 찍고 템플릿을 채우면 오늘의 순간이 여기에 저장됩니다.
      </Text>
    </View>
  );

  const entriesByDate = useMemo(() => {
    const grouped: Record<string, DiaryEntry[]> = {};
    entries.forEach((entry) => {
      try {
        const date = new Date(entry.createdAt);
        const key = toDateKey(date);
        if (!grouped[key]) {
          grouped[key] = [];
        }
        grouped[key].push(entry);
      } catch (error) {
        // ignore invalid date
      }
    });
    Object.values(grouped).forEach((list) => {
      list.sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
    return grouped;
  }, [entries]);

  const calendarDays = useMemo<CalendarDay[]>(() => {
    const days: CalendarDay[] = [];
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const monthStart = new Date(year, month, 1);
    const monthEnd = new Date(year, month + 1, 0);

    const leading = monthStart.getDay();
    for (let i = leading - 1; i >= 0; i -= 1) {
      const date = new Date(year, month, -i);
      days.push({
        date,
        key: toDateKey(date),
        isCurrentMonth: false,
      });
    }

    for (let day = 1; day <= monthEnd.getDate(); day += 1) {
      const date = new Date(year, month, day);
      days.push({
        date,
        key: toDateKey(date),
        isCurrentMonth: true,
      });
    }

    const trailing = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= trailing; i += 1) {
      const date = new Date(year, month + 1, i);
      days.push({
        date,
        key: toDateKey(date),
        isCurrentMonth: false,
      });
    }

    return days;
  }, [currentMonth]);

  const calendarWeeks = useMemo(() => {
    const weeks: CalendarDay[][] = [];
    for (let i = 0; i < calendarDays.length; i += 7) {
      weeks.push(calendarDays.slice(i, i + 7));
    }
    return weeks;
  }, [calendarDays]);

  const selectedEntries = useMemo<DiaryEntry[]>(() => {
    if (!selectedDateKey) {
      return [];
    }
    return entriesByDate[selectedDateKey] ?? [];
  }, [entriesByDate, selectedDateKey]);

  const careTrendData = useMemo<CareTrendRow[]>(() => {
    if (!entries.length) {
      return CARE_METRIC_PRESETS.map((metric) => ({
        key: metric.key,
        label: metric.label,
        latestOption: null,
        timeline: Array.from({ length: 7 }, () => ({ emoji: '·', hasData: false })),
        hasAnyData: false,
      }));
    }

    const latestSeven = entries.slice(0, 7);
    const reversed = [...latestSeven].reverse();

    return CARE_METRIC_PRESETS.map((metric) => {
      const timeline = reversed.map<CareTrendTimelineEntry>((entry) => {
        const optionId = entry.careMetrics?.[metric.key];
        if (!optionId) {
          return { emoji: '·', hasData: false };
        }
        const option = CARE_METRIC_OPTION_MAP[optionId];
        if (!option) {
          return { emoji: '•', hasData: false };
        }
        return { emoji: option.emoji, hasData: true };
      });

      while (timeline.length < 7) {
        timeline.unshift({ emoji: '·', hasData: false });
      }

      const latestWithData = entries.find((entry) => entry.careMetrics?.[metric.key]);
      const latestOptionId = latestWithData?.careMetrics?.[metric.key];
      const latestOption = latestOptionId ? CARE_METRIC_OPTION_MAP[latestOptionId] ?? null : null;

      return {
        key: metric.key,
        label: metric.label,
        latestOption,
        timeline,
        hasAnyData: timeline.some((item) => item.hasData),
      };
    });
  }, [entries]);

  const careScoreTimeline = useMemo<(number | null)[]>(() => {
    const recent = entries.slice(0, 7);
    const reversed = [...recent].reverse();
    const timeline = reversed.map((entry) =>
      typeof entry.careScore === 'number' ? entry.careScore : null
    );
    while (timeline.length < 7) {
      timeline.unshift(null);
    }
    return timeline;
  }, [entries]);

  const latestCareScore = useMemo<number | null>(() => {
    const found = entries.find((entry) => typeof entry.careScore === 'number');
    return found?.careScore ?? null;
  }, [entries]);

  const photoHighlights = useMemo(() => {
    return entries.filter((entry) => Boolean(entry.photoUri)).slice(0, 12);
  }, [entries]);

  const latestCareEntry = useMemo(() => {
    return entries.find(
      (entry) =>
        (entry.careQuickNotes && entry.careQuickNotes.length > 0) ||
        Boolean(entry.careMetrics) ||
        Boolean(entry.careSummary)
    );
  }, [entries]);

  const careReminderSuggestions = useMemo(() => {
    if (!latestCareEntry || !latestCareEntry.careQuickNotes?.length) {
      return [] as Array<{ id: CareQuickNoteId; title: string; description: string }>;
    }

    return latestCareEntry.careQuickNotes
      .map((noteId) => {
        const suggestion = CARE_REMINDER_SUGGESTIONS[noteId];
        if (!suggestion) {
          return null;
        }
        return {
          id: noteId,
          title: suggestion.title,
          description: suggestion.description,
        };
      })
      .filter((value): value is { id: CareQuickNoteId; title: string; description: string } => Boolean(value));
  }, [latestCareEntry]);

  const latestCareEntryLabel = useMemo(() => {
    if (!latestCareEntry) {
      return null;
    }
    try {
      const date = new Date(latestCareEntry.createdAt);
      return date.toLocaleDateString('ko-KR', {
        month: 'long',
        day: 'numeric',
        weekday: 'short',
      });
    } catch (error) {
      return null;
    }
  }, [latestCareEntry]);

  const currentMonthLabel = useMemo(
    () => `${currentMonth.getFullYear()}년 ${currentMonth.getMonth() + 1}월`,
    [currentMonth]
  );

  useEffect(() => {
    if (viewMode !== 'calendar') {
      return;
    }

    const firstEntryInMonth = calendarDays.find(
      (day) => day.isCurrentMonth && entriesByDate[day.key]?.length
    );

    if (firstEntryInMonth) {
      setSelectedDateKey(firstEntryInMonth.key);
      return;
    }

    const todayKey = toDateKey(new Date());
    const todayInMonth = calendarDays.find(
      (day) => day.isCurrentMonth && day.key === todayKey
    );
    if (todayInMonth) {
      setSelectedDateKey(todayInMonth.key);
      return;
    }

    const firstDay = calendarDays.find((day) => day.isCurrentMonth);
    if (firstDay) {
      setSelectedDateKey(firstDay.key);
    }
  }, [viewMode, calendarDays, entriesByDate]);

  const changeMonth = useCallback((delta: number) => {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + delta, 1));
  }, []);

  const handleSelectDay = useCallback(
    (day: CalendarDay) => {
      setSelectedDateKey(day.key);
      if (!day.isCurrentMonth) {
        const base = new Date(currentMonth);
        if (day.date < base) {
          changeMonth(-1);
        } else {
          changeMonth(1);
        }
      }
    },
    [changeMonth, currentMonth]
  );

  const calendarView = (
    <View style={styles.calendarContainer}>
      <View style={styles.calendarHeader}>
        <TouchableOpacity style={styles.calendarNavButton} onPress={() => changeMonth(-1)}>
          <Text style={styles.calendarNavText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.calendarHeaderTitle}>{currentMonthLabel}</Text>
        <TouchableOpacity style={styles.calendarNavButton} onPress={() => changeMonth(1)}>
          <Text style={styles.calendarNavText}>›</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.calendarWeekRow}>
        {DAY_LABELS.map((label) => (
          <View key={label} style={styles.calendarWeekDay}>
            <Text style={styles.calendarWeekDayText}>{label}</Text>
          </View>
        ))}
      </View>

      {calendarWeeks.map((week, index) => (
        <View key={`week-${index}`} style={styles.calendarWeekRow}>
          {week.map((day) => {
            const isSelected = selectedDateKey === day.key;
            const hasEntries = Boolean(entriesByDate[day.key]?.length);
            return (
              <TouchableOpacity
                key={day.key}
                style={[
                  styles.calendarDay,
                  isSelected && styles.calendarDaySelected,
                  !day.isCurrentMonth && styles.calendarDayOutside,
                ]}
                onPress={() => handleSelectDay(day)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.calendarDayText,
                    !day.isCurrentMonth && styles.calendarDayTextOutside,
                    isSelected && styles.calendarDayTextSelected,
                  ]}
                >
                  {day.date.getDate()}
                </Text>
                {hasEntries ? (
                  <View
                    style={[
                      styles.calendarMarker,
                      isSelected && styles.calendarMarkerSelected,
                    ]}
                  />
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}

      <View style={styles.calendarEntriesContainer}>
        <Text style={styles.calendarEntriesTitle}>
          {selectedDateKey ? formatDate(`${selectedDateKey}T00:00:00`) : '선택된 날짜 없음'}
        </Text>
        {selectedEntries.length === 0 ? (
          <Text style={styles.calendarEntriesEmpty}>이 날에는 기록이 없어요.</Text>
        ) : (
          selectedEntries.map((entry) => (
            <TouchableOpacity
              key={entry.id}
              style={styles.calendarEntryRow}
              onPress={() => navigation.navigate('EntryDetail', { entryId: entry.id })}
            >
              <View style={styles.calendarEntryHeader}>
                <Text style={styles.calendarEntryTitle} numberOfLines={1}>
                  {entry.title || '제목 없음'}
                </Text>
                <Text style={styles.calendarEntryMeta}>
                  {new Date(entry.createdAt).toLocaleTimeString('ko-KR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
              {entry.photoUri ? (
                <Image source={{ uri: entry.photoUri }} style={styles.calendarEntryImage} />
              ) : null}
              {entry.content ? (
                <Text style={styles.calendarEntrySnippet} numberOfLines={2}>
                  {getSnippet(entry.content)}
                </Text>
              ) : null}
            </TouchableOpacity>
          ))
        )}
      </View>
    </View>
  );

  const renderListHeader = useCallback(() => {
    const trendRows = careTrendData.filter((row) => row.hasAnyData);

    if (trendRows.length === 0 && photoHighlights.length === 0 && careReminderSuggestions.length === 0) {
      return null;
    }

    return (
      <View style={styles.feedInsights}>
        {trendRows.length ? (
          <View style={styles.trendCard}>
            <View style={styles.trendHeader}>
              <Text style={styles.trendTitle}>최근 7일 컨디션</Text>
              <Text style={styles.trendSubtitle}>왼쪽이 가장 오래된 기록이에요</Text>
            </View>
            {careScoreTimeline.some((score) => score !== null) ? (
              <View style={styles.trendScoreRow}>
                <Text style={styles.trendScoreLabel}>총점</Text>
                <View style={styles.trendScoreTimeline}>
                  {careScoreTimeline.map((score, index) => (
                    <Text
                      key={`score-${index}`}
                      style={[styles.trendScoreValue, score === null && styles.trendScoreValueEmpty]}
                    >
                      {score ?? '·'}
                    </Text>
                  ))}
                </View>
                {latestCareScore !== null ? (
                  <View style={styles.trendScoreBadge}>
                    <Text style={styles.trendScoreBadgeText}>{latestCareScore}점</Text>
                  </View>
                ) : null}
              </View>
            ) : null}
            {trendRows.map((row) => (
              <View key={row.key} style={styles.trendRow}>
                <View style={styles.trendRowHeader}>
                  <Text style={styles.trendRowLabel}>{row.label}</Text>
                  <Text style={styles.trendRowCurrent}>
                    {row.latestOption ? `${row.latestOption.emoji} ${row.latestOption.label}` : '데이터 없음'}
                  </Text>
                </View>
                <View style={styles.trendTimeline}>
                  {row.timeline.map((point, index) => (
                    <Text
                      key={`trend-${row.key}-${index}`}
                      style={[
                        styles.trendTimelineEmoji,
                        !point.hasData && styles.trendTimelineEmojiEmpty,
                      ]}
                    >
                      {point.emoji}
                    </Text>
                  ))}
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {photoHighlights.length ? (
          <View style={styles.galleryCard}>
            <View style={styles.galleryHeader}>
              <Text style={styles.galleryTitle}>최근 사진</Text>
              <Text style={styles.gallerySubtitle}>최신 12장</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {photoHighlights.map((entry) => (
                <TouchableOpacity
                  key={entry.id}
                  style={styles.galleryImageWrapper}
                  onPress={() => navigation.navigate('EntryDetail', { entryId: entry.id })}
                  activeOpacity={0.85}
                >
                  {entry.photoUri ? (
                    <Image source={{ uri: entry.photoUri }} style={styles.galleryImage} />
                  ) : (
                    <View style={styles.galleryImagePlaceholder}>
                      <Text style={styles.galleryImagePlaceholderText}>사진 없음</Text>
                    </View>
                  )}
                  <Text style={styles.galleryImageDate}>
                    {new Date(entry.createdAt).toLocaleDateString('ko-KR', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {careReminderSuggestions.length ? (
          <View style={styles.reminderCard}>
            <View style={styles.reminderHeader}>
              <Text style={styles.reminderTitle}>돌봄 체크리스트</Text>
              {latestCareEntryLabel ? (
                <Text style={styles.reminderSubtitle}>마지막 기록 {latestCareEntryLabel}</Text>
              ) : null}
            </View>
            {careReminderSuggestions.map((item) => (
              <View key={item.id} style={styles.reminderRow}>
                <View style={styles.reminderBullet} />
                <View style={styles.reminderTexts}>
                  <Text style={styles.reminderText}>{item.title}</Text>
                  <Text style={styles.reminderDescription}>{item.description}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  }, [careTrendData, careScoreTimeline, latestCareScore, photoHighlights, careReminderSuggestions, latestCareEntryLabel, navigation]);

  return (
    <View style={styles.container}>
      {isMock ? (
        <View style={styles.banner}>
          <Text style={styles.bannerText}>
            테스트 모드로 로그인 중입니다. Google OAuth 설정 후 실제 계정으로 로그인하세요.
          </Text>
        </View>
      ) : null}

      <View style={styles.modeToggle}>
        <TouchableOpacity
          style={[styles.modeButton, viewMode === 'photo' && styles.modeButtonActive]}
          onPress={() => setViewMode('photo')}
        >
          <Text style={[styles.modeButtonText, viewMode === 'photo' && styles.modeButtonTextActive]}>사진 보기</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeButton, viewMode === 'compact' && styles.modeButtonActive]}
          onPress={() => setViewMode('compact')}
        >
          <Text style={[styles.modeButtonText, viewMode === 'compact' && styles.modeButtonTextActive]}>
            목록 보기
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeButton, viewMode === 'calendar' && styles.modeButtonActive]}
          onPress={() => setViewMode('calendar')}
        >
          <Text style={[styles.modeButtonText, viewMode === 'calendar' && styles.modeButtonTextActive]}>
            캘린더 보기
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loader}>
          <ActivityIndicator />
        </View>
      ) : viewMode === 'calendar' ? (
        <ScrollView contentContainerStyle={styles.calendarScrollContainer}>{calendarView}</ScrollView>
      ) : (
        <FlatList<DiaryEntry>
          data={entries}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          extraData={viewMode}
          ListEmptyComponent={renderEmpty}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListHeaderComponent={renderListHeader}
          ListHeaderComponentStyle={styles.listHeader}
          contentContainerStyle={entries.length === 0 ? styles.emptyListContainer : styles.listContainer}
        />
      )}

      <TouchableOpacity style={styles.floatingButton} onPress={() => navigation.navigate('EntryEditor')}>
        <Text style={styles.floatingButtonText}>+</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f9fafb',
  },
  banner: {
    backgroundColor: '#fef3c7',
    padding: 12,
  },
  bannerText: {
    color: '#92400e',
    fontSize: 14,
    textAlign: 'center',
  },
  listHeader: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  feedInsights: {
    width: '100%',
  },
  trendCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 16,
    marginBottom: 16,
  },
  trendHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  trendTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  trendSubtitle: {
    fontSize: 12,
    color: '#6b7280',
  },
  trendScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 12,
  },
  trendScoreLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1f2937',
  },
  trendScoreTimeline: {
    flexDirection: 'row',
    flex: 1,
    gap: 6,
  },
  trendScoreValue: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1f2937',
  },
  trendScoreValueEmpty: {
    color: '#d1d5db',
  },
  trendScoreBadge: {
    backgroundColor: '#2563eb',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  trendScoreBadgeText: {
    color: '#ffffff',
    fontWeight: '700',
    fontSize: 13,
  },
  trendRow: {
    marginTop: 10,
  },
  trendRowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  trendRowLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1f2937',
  },
  trendRowCurrent: {
    fontSize: 13,
    color: '#2563eb',
    fontWeight: '600',
  },
  trendTimeline: {
    flexDirection: 'row',
    marginTop: 6,
  },
  trendTimelineEmoji: {
    fontSize: 18,
    marginRight: 6,
    color: '#1f2937',
  },
  trendTimelineEmojiEmpty: {
    color: '#d1d5db',
  },
  galleryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 16,
    marginBottom: 16,
  },
  galleryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  galleryTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
  },
  gallerySubtitle: {
    fontSize: 12,
    color: '#6b7280',
  },
  galleryImageWrapper: {
    width: 96,
    height: 96,
    borderRadius: 12,
    overflow: 'hidden',
    marginRight: 12,
    backgroundColor: '#e5e7eb',
    position: 'relative',
  },
  galleryImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  galleryImagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryImagePlaceholderText: {
    fontSize: 12,
    color: '#6b7280',
  },
  galleryImageDate: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    right: 6,
    textAlign: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    color: '#f9fafb',
    paddingVertical: 2,
    borderRadius: 10,
    fontSize: 11,
    fontWeight: '600',
  },
  reminderCard: {
    backgroundColor: '#fff7ed',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fcd34d',
    padding: 16,
    marginBottom: 16,
  },
  reminderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  reminderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#92400e',
  },
  reminderSubtitle: {
    fontSize: 12,
    color: '#b45309',
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 10,
  },
  reminderBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#f97316',
    marginRight: 10,
    marginTop: 8,
  },
  reminderTexts: {
    flex: 1,
  },
  reminderText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#92400e',
  },
  reminderDescription: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 19,
    color: '#b45309',
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingVertical: 16,
    paddingBottom: 160,
  },
  modeToggle: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 24,
    backgroundColor: '#e5e7eb',
    padding: 4,
  },
  modeButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 20,
    alignItems: 'center',
  },
  modeButtonActive: {
    backgroundColor: '#2563eb',
  },
  modeButtonText: {
    color: '#1f2937',
    fontWeight: '600',
  },
  modeButtonTextActive: {
    color: '#ffffff',
  },
  separator: {
    height: 12,
  },
  emptyListContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 160,
  },
  entryCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  entryImage: {
    width: '100%',
    height: 180,
  },
  entryContent: {
    padding: 16,
  },
  entryDate: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 4,
  },
  entryTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  entryMeta: {
    marginTop: 8,
    color: '#4b5563',
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 18,
    elevation: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  compactTextContainer: {
    flex: 1,
    marginRight: 12,
  },
  compactTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
  },
  compactMeta: {
    marginTop: 4,
    fontSize: 13,
    color: '#6b7280',
  },
  compactSnippet: {
    maxWidth: 180,
    fontSize: 12,
    color: '#4b5563',
    textAlign: 'right',
  },
  emptyState: {
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 8,
  },
  emptyDescription: {
    fontSize: 15,
    color: '#4b5563',
    textAlign: 'center',
    lineHeight: 22,
  },
  calendarScrollContainer: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingBottom: 160,
  },
  calendarContainer: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    elevation: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  calendarHeaderTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
  },
  calendarNavButton: {
    padding: 8,
  },
  calendarNavText: {
    fontSize: 20,
    color: '#2563eb',
    fontWeight: '600',
  },
  calendarWeekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  calendarWeekDay: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  calendarWeekDayText: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '600',
  },
  calendarDay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    marginVertical: 2,
    borderRadius: 12,
  },
  calendarDaySelected: {
    backgroundColor: '#2563eb',
  },
  calendarDayOutside: {
    opacity: 0.5,
  },
  calendarDayText: {
    fontSize: 16,
    color: '#1f2937',
    fontWeight: '600',
  },
  calendarDayTextOutside: {
    color: '#6b7280',
  },
  calendarDayTextSelected: {
    color: '#ffffff',
  },
  calendarMarker: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: 4,
    backgroundColor: '#2563eb',
  },
  calendarMarkerSelected: {
    backgroundColor: '#ffffff',
  },
  calendarEntriesContainer: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e5e7eb',
  },
  calendarEntriesTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  calendarEntriesEmpty: {
    color: '#6b7280',
    fontSize: 14,
  },
  calendarEntryRow: {
    backgroundColor: '#f9fafb',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  calendarEntryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  calendarEntryTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
    marginRight: 12,
  },
  calendarEntryMeta: {
    fontSize: 12,
    color: '#6b7280',
  },
  calendarEntryImage: {
    width: '100%',
    height: 140,
    borderRadius: 12,
    marginBottom: 8,
  },
  calendarEntrySnippet: {
    fontSize: 13,
    color: '#4b5563',
    lineHeight: 18,
  },
  floatingButton: {
    position: 'absolute',
    right: 24,
    bottom: 64,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
  },
  floatingButtonText: {
    color: '#ffffff',
    fontSize: 28,
    fontWeight: '700',
    marginTop: -2,
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerButton: {
    marginHorizontal: 8,
  },
  headerButtonText: {
    color: '#2563eb',
    fontWeight: '600',
  },
});

export default TimelineScreen;
