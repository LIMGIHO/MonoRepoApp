import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { AppState, Image, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buildRankingRows, RankingEntry, RankingRow, resolveRankingNickname } from '../../application/ranking';
import { ActionDogAuthUser } from '../../application/auth';
import {
  describePersonalStats,
  EMPTY_PERSONAL_STATS,
  formatRankGap,
  parsePersonalStats,
  PersonalStats,
  resolveRankGap,
} from '../../application/personalStats';
import {
  ACTION_DOG_BEST_COMBO_KEY,
  ACTION_DOG_COMPLETED_GAMES_KEY,
  ACTION_DOG_HIGH_SCORE_KEY,
} from '../../application/storageKeys';
import { fetchMonthlyRankingFromSupabase } from '../../infrastructure/ranking/supabaseRankingApi';
import { ActionDogTutorialModal } from '../components/ActionDogTutorialModal';
import { actionDogAudioManager } from '../../infrastructure/audio/ActionDogAudioManager';

interface ActionDogStartScreenProps {
  onStart: () => Promise<void> | void;
  startLoading: boolean;
  user: ActionDogAuthUser | null;
  authLoading: boolean;
  authErrorMessage: string | null;
  onLogin: () => Promise<boolean>;
  onLogout: () => Promise<void>;
  // Google 로그인 진입점을 노출할지 여부. 웹 빌드처럼 로그인 수단이 없는 플랫폼에서
  // 눌러봐야 실패하는 버튼을 감추기 위한 스위치다. 기본값은 기존 동작(노출) 유지.
  loginAvailable?: boolean;
  challengeScore?: number | null;
  onExitChallenge?: () => void;
}

const TOP_RANK_LIMIT = 10;
const REFRESH_COOLDOWN_MS = 10 * 60 * 1000;

// 시작 화면의 규칙 설명용 정지 화면. 게임 보드와 같은 블록 아트를 그대로 써서
// "무슨 게임인지"를 문장이 아니라 그림으로 먼저 전달한다. 가운데 레인이 같은 색 3개로
// 완성되기 직전 모습이라 규칙 문장과 그림이 서로를 설명한다.
const PREVIEW_BLOCKS = {
  red: require('../../../assets/blocks/red.png'),
  blue: require('../../../assets/blocks/blue.png'),
  yellow: require('../../../assets/blocks/yellow.png'),
  green: require('../../../assets/blocks/green.png'),
} as const;

const PREVIEW_LANES: ReadonlyArray<ReadonlyArray<keyof typeof PREVIEW_BLOCKS>> = [
  ['blue', 'yellow'],
  ['red', 'red', 'red'],
  ['green'],
];

const PREVIEW_LANE_LABELS = ['왼쪽', '가운데', '오른쪽'] as const;

const TOP_RANK_THEME: Record<
  1 | 2 | 3,
  { badgeBg: string; badgeFg: string }
> = {
  1: {
    badgeBg: '#f4c64d',
    badgeFg: '#5d4300',
  },
  2: {
    badgeBg: '#c8d3e2',
    badgeFg: '#314252',
  },
  3: {
    badgeBg: '#d79a62',
    badgeFg: '#5a3010',
  },
};

const getTopRankTheme = (rank: number) => {
  if (rank === 1 || rank === 2 || rank === 3) {
    return TOP_RANK_THEME[rank];
  }
  return null;
};

export function ActionDogStartScreen({
  onStart,
  startLoading,
  user,
  authLoading,
  authErrorMessage,
  onLogin,
  onLogout,
  loginAvailable = true,
  challengeScore,
  onExitChallenge,
}: ActionDogStartScreenProps) {
  const insets = useSafeAreaInsets();
  const [tutorialVisible, setTutorialVisible] = React.useState(false);
  const [rankingRows, setRankingRows] = React.useState<RankingRow[]>([]);
  const [myRow, setMyRow] = React.useState<RankingRow | null>(null);
  const [currentMonthKey, setCurrentMonthKey] = React.useState<string>('');
  const [previousMonthChampion, setPreviousMonthChampion] = React.useState<RankingEntry | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [rankingErrorMessage, setRankingErrorMessage] = React.useState<string | null>(null);
  const [lastManualRefreshAt, setLastManualRefreshAt] = React.useState<number>(0);
  const [nowMs, setNowMs] = React.useState<number>(Date.now());
  const [personalStats, setPersonalStats] = React.useState<PersonalStats>(EMPTY_PERSONAL_STATS);
  const [rankingExpanded, setRankingExpanded] = React.useState(false);
  const myNickname = React.useMemo(() => resolveRankingNickname(user), [user]);

  // 개인 기록은 기기에만 있으므로 네트워크와 무관하게 항상 채워진다.
  // 랭킹 참가자가 몇 명이든 시작 화면 하단이 비지 않는 이유가 이 값이다.
  const loadPersonalStats = React.useCallback(async () => {
    try {
      const stored = await AsyncStorage.multiGet([
        ACTION_DOG_HIGH_SCORE_KEY,
        ACTION_DOG_BEST_COMBO_KEY,
        ACTION_DOG_COMPLETED_GAMES_KEY,
      ]);
      const byKey = Object.fromEntries(stored) as Record<string, string | null>;
      setPersonalStats(
        parsePersonalStats({
          bestScore: byKey[ACTION_DOG_HIGH_SCORE_KEY],
          bestCombo: byKey[ACTION_DOG_BEST_COMBO_KEY],
          playCount: byKey[ACTION_DOG_COMPLETED_GAMES_KEY],
        }),
      );
    } catch {
      setPersonalStats(EMPTY_PERSONAL_STATS);
    }
  }, []);

  const loadRanking = React.useCallback(async () => {
    setIsLoading(true);
    setRankingErrorMessage(null);
    try {
      const monthlyRanking = await fetchMonthlyRankingFromSupabase();
      const { rows, myRow: nextMyRow } = buildRankingRows(monthlyRanking.currentMonthEntries, myNickname);
      setRankingRows(rows.slice(0, TOP_RANK_LIMIT));
      setMyRow(nextMyRow);
      setCurrentMonthKey(monthlyRanking.currentMonthKey);
      setPreviousMonthChampion(monthlyRanking.previousMonthChampion);
    } catch {
      const { rows, myRow: nextMyRow } = buildRankingRows([], myNickname);
      setRankingRows(rows.slice(0, TOP_RANK_LIMIT));
      setMyRow(nextMyRow);
      setCurrentMonthKey('');
      setPreviousMonthChampion(null);
      setRankingErrorMessage('랭킹을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsLoading(false);
    }
  }, [myNickname]);

  React.useEffect(() => {
    actionDogAudioManager.warmup().catch(() => undefined);
  }, []);

  React.useEffect(() => {
    let mounted = true;
    loadRanking().catch(() => undefined);
    loadPersonalStats().catch(() => undefined);
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (!mounted) {
        return;
      }
      if (nextState === 'active') {
        loadRanking().catch(() => undefined);
        loadPersonalStats().catch(() => undefined);
      }
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [loadPersonalStats, loadRanking]);

  React.useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1_000);
    return () => {
      clearInterval(timer);
    };
  }, []);

  const shouldShowMyRowSeparately = myRow !== null && myRow.rank > TOP_RANK_LIMIT;
  const isGoogleUser = user?.provider === 'google';
  const isAnonymousUser = user?.provider === 'anonymous';
  const accountLabel = user?.name?.trim() || user?.email?.trim() || 'Google 계정';
  const authStatusLabel = isGoogleUser
    ? `${accountLabel} 계정으로 로그인됨 · 기록 시 랭킹 연동`
    : isAnonymousUser
      ? loginAvailable
        ? `${accountLabel}로 기록됩니다 · Google 로그인은 선택 사항입니다`
        : `${accountLabel}로 기록됩니다 · 가입 없이 바로 플레이`
      : '익명 기록 준비 중입니다';
  const refreshCooldownRemainingMs = Math.max(0, REFRESH_COOLDOWN_MS - (nowMs - lastManualRefreshAt));
  const canManualRefresh = refreshCooldownRemainingMs === 0;
  const refreshRemainingMinutes = Math.floor(refreshCooldownRemainingMs / 60_000);
  const refreshRemainingSeconds = Math.floor((refreshCooldownRemainingMs % 60_000) / 1_000);
  const refreshRemainingLabel = `${String(refreshRemainingMinutes).padStart(2, '0')}:${String(refreshRemainingSeconds).padStart(
    2,
    '0',
  )}`;
  const seasonLabel = currentMonthKey ? `${currentMonthKey.replace('-', '.')} 시즌` : '이번 달 시즌';
  const previousChampionLabel = previousMonthChampion
    ? `${previousMonthChampion.nickname} · ${previousMonthChampion.score.toLocaleString()}점`
    : '아직 지난달 챔피언 기록이 없습니다';

  const leaderRow = rankingRows.length > 0 ? rankingRows[0] : null;
  const personalStatsLine = describePersonalStats(personalStats);
  const rankGapLabel = formatRankGap(
    resolveRankGap(myRow?.rank ?? null, myRow?.score ?? null, leaderRow?.score ?? null),
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
        <View style={styles.heroCard}>
          <View style={styles.heroHeaderRow}>
            <Text style={styles.title}>ACTION DOG</Text>
            <Pressable style={styles.tutorialGhostButton} onPress={() => setTutorialVisible(true)}>
              <Text style={styles.tutorialGhostButtonText}>튜토리얼</Text>
            </Pressable>
          </View>

          <View style={styles.boardPreview}>
            {PREVIEW_LANES.map((lane, laneIndex) => (
              <View key={PREVIEW_LANE_LABELS[laneIndex]} style={styles.previewLane}>
                {lane.map((color, rowIndex) => (
                  <Image
                    key={`${color}-${rowIndex}`}
                    source={PREVIEW_BLOCKS[color]}
                    style={styles.previewBlock}
                    resizeMode="contain"
                  />
                ))}
              </View>
            ))}
          </View>
          <View style={styles.previewLabelRow}>
            {PREVIEW_LANE_LABELS.map((label) => (
              <Text key={label} style={styles.previewLabel}>
                {label}
              </Text>
            ))}
          </View>
          <Text style={styles.ruleText}>
            3개 라인에서 <Text style={styles.ruleAccent}>같은 색 3마리</Text>를 세로로
          </Text>
          {challengeScore != null ? (
            <View style={styles.challengeBanner}>
              <Text style={styles.challengeBannerText}>{`${challengeScore.toLocaleString('ko-KR')}점 기록에 도전합니다`}</Text>
              {onExitChallenge ? (
                <Pressable style={styles.challengeBannerExit} onPress={onExitChallenge}>
                  <Text style={styles.challengeBannerExitText}>도전 그만두기</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          <Pressable style={[styles.startButton, startLoading && styles.startButtonDisabled]} disabled={startLoading} onPress={() => void onStart()}>
            <Text style={styles.startButtonText}>{startLoading ? '준비 중...' : 'START'}</Text>
          </Pressable>

          {/* 로그인은 처음 온 사람에게 우선순위가 가장 낮은 정보라 START 아래 한 줄로 내렸다. */}
          {loginAvailable ? (
            <Pressable
              style={styles.authLine}
              disabled={authLoading}
              onPress={() => {
                if (isGoogleUser) {
                  onLogout().catch(() => undefined);
                  return;
                }

                onLogin().catch(() => undefined);
              }}
            >
              <Text style={styles.authLineText} numberOfLines={1}>
                {authStatusLabel}
              </Text>
              <Text style={styles.authLineAction}>
                {authLoading ? '처리 중...' : isGoogleUser ? '로그아웃' : 'Google 로그인'}
              </Text>
            </Pressable>
          ) : (
            <Text style={[styles.authLineText, styles.authLineTextOnly]} numberOfLines={1}>
              {authStatusLabel}
            </Text>
          )}
          {authErrorMessage ? <Text style={styles.authErrorText}>{authErrorMessage}</Text> : null}
        </View>

        <View style={styles.rankingCard}>
          {/* 랭킹 참가자가 적어도 이 카드는 항상 채워진다. 시작 화면 하단이 비어 보이던
              문제의 실질적 해법이라 시즌 랭킹보다 위에 둔다. */}
          <View style={styles.myRecordCard}>
            <Text style={styles.myRecordLabel}>내 최고 기록</Text>
            <Text style={styles.myRecordValue}>{personalStats.bestScore.toLocaleString('ko-KR')}</Text>
            <Text style={styles.myRecordSub}>
              {personalStatsLine || '첫 판을 끝내면 기록이 쌓입니다'}
            </Text>
          </View>

          <View style={styles.seasonRow}>
            <Text style={styles.seasonRowLabel}>{seasonLabel}</Text>
            <Pressable
              style={[styles.refreshButton, (!canManualRefresh || isLoading) && styles.refreshButtonDisabled]}
              disabled={isLoading || !canManualRefresh}
              onPress={() => {
                if (!canManualRefresh || isLoading) {
                  return;
                }
                setLastManualRefreshAt(Date.now());
                loadRanking().catch(() => undefined);
                loadPersonalStats().catch(() => undefined);
              }}
            >
              <Text style={styles.refreshButtonText}>{isLoading ? '로딩중' : canManualRefresh ? '새로고침' : refreshRemainingLabel}</Text>
            </Pressable>
          </View>

          {/* 참가자가 두어 명인 리더보드를 통째로 노출하면 "아무도 안 하는 게임"으로 읽힌다.
              기본 화면에서는 1위 한 줄만 보여주고, 전체 목록은 눌러서 펼치게 한다. */}
          {isLoading ? (
            <Text style={styles.rankingStatusText}>랭킹 불러오는 중</Text>
          ) : rankingErrorMessage ? (
            <Text style={styles.errorText}>{rankingErrorMessage}</Text>
          ) : leaderRow ? (
            <View style={styles.leaderRow}>
              <View style={[styles.crownBadge, { backgroundColor: TOP_RANK_THEME[1].badgeBg }]}>
                <Text style={[styles.crownText, { color: TOP_RANK_THEME[1].badgeFg }]}>♛</Text>
              </View>
              <Text style={styles.leaderName} numberOfLines={1}>
                {leaderRow.nickname}
              </Text>
              <Text style={styles.leaderScore}>{leaderRow.score.toLocaleString()}</Text>
            </View>
          ) : (
            <Text style={styles.emptyText}>이번 시즌 첫 기록의 주인공이 되어보세요.</Text>
          )}

          {rankGapLabel ? <Text style={styles.gapText}>{rankGapLabel}</Text> : null}

          <Pressable style={styles.expandButton} onPress={() => setRankingExpanded((prev) => !prev)}>
            <Text style={styles.expandButtonText}>{rankingExpanded ? '접기' : '랭킹 전체 보기'}</Text>
          </Pressable>

          {rankingExpanded ? (
            <ScrollView style={styles.expandedList} contentContainerStyle={styles.expandedListContent}>
              {rankingRows.map((item) => {
                const topRankTheme = getTopRankTheme(item.rank);

                return (
                  <View
                    key={`${item.rank}-${item.nickname}`}
                    style={[styles.rankingRow, item.isMe && styles.myRankingRow]}
                  >
                    <View style={styles.rankSlot}>
                      {topRankTheme ? (
                        <View style={[styles.crownBadge, { backgroundColor: topRankTheme.badgeBg }]}>
                          <Text style={[styles.crownText, { color: topRankTheme.badgeFg }]}>♛</Text>
                        </View>
                      ) : null}
                      <Text style={[styles.rankText, item.isMe && styles.myRankingText]}>{`${item.rank}위`}</Text>
                    </View>
                    <Text style={[styles.nameText, item.isMe && styles.myRankingText]} numberOfLines={1}>
                      {item.nickname}
                    </Text>
                    <Text style={[styles.scoreText, item.isMe && styles.myRankingText]}>
                      {item.score.toLocaleString()}
                    </Text>
                  </View>
                );
              })}

              {shouldShowMyRowSeparately && myRow ? (
                <View style={styles.myRowWrap}>
                  <Text style={styles.myRowLabel}>내 순위</Text>
                  <View style={[styles.rankingRow, styles.myRankingRow]}>
                    <View style={styles.rankSlot}>
                      <Text style={[styles.rankText, styles.myRankingText]}>{`${myRow.rank}위`}</Text>
                    </View>
                    <Text style={[styles.nameText, styles.myRankingText]} numberOfLines={1}>
                      {myRow.nickname}
                    </Text>
                    <Text style={[styles.scoreText, styles.myRankingText]}>{myRow.score.toLocaleString()}</Text>
                  </View>
                </View>
              ) : null}

              <Text style={styles.rankingSub}>{`지난달 1등 · ${previousChampionLabel}`}</Text>
              <Text style={styles.rankingSub}>이번 달 점수만 집계되며 비로그인 기록도 익명으로 반영됩니다</Text>
            </ScrollView>
          ) : null}
        </View>
      </View>
      <ActionDogTutorialModal visible={tutorialVisible} onClose={() => setTutorialVisible(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0b0f1f',
  },
  container: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 14,
    gap: 10,
  },
  heroCard: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#35457f',
    backgroundColor: '#141b35',
    padding: 14,
    gap: 8,
  },
  // 앱을 켠 사람은 이미 앱 이름을 안다. 30 → 19로 줄여 그 자리를 규칙 그림에 넘겼다.
  title: {
    color: '#f8f9ff',
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  boardPreview: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 6,
  },
  previewLane: {
    gap: 3,
  },
  // 원본 블록 이미지가 439×200이라 2.195:1. 폭 76에 맞춰 높이를 35로 잡는다.
  previewBlock: {
    width: 76,
    height: 35,
  },
  previewLabelRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  previewLabel: {
    width: 76,
    textAlign: 'center',
    color: '#7c8bbb',
    fontSize: 10,
    fontWeight: '700',
  },
  ruleText: {
    textAlign: 'center',
    color: '#dfe7fb',
    fontSize: 13,
    fontWeight: '700',
  },
  ruleAccent: {
    color: '#f4c64d',
    fontWeight: '900',
  },
  authLine: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  authLineText: {
    color: '#7b89b8',
    fontSize: 10,
    fontWeight: '600',
    flexShrink: 1,
  },
  authLineTextOnly: {
    marginTop: 2,
    textAlign: 'center',
  },
  authLineAction: {
    color: '#8fa4dd',
    fontSize: 10,
    fontWeight: '800',
    textDecorationLine: 'underline',
  },
  myRecordCard: {
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#3a55a8',
    backgroundColor: '#16204a',
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  myRecordLabel: {
    color: '#8fa4dd',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  myRecordValue: {
    marginTop: 2,
    color: '#ffffff',
    fontSize: 26,
    fontWeight: '900',
  },
  myRecordSub: {
    marginTop: 2,
    color: '#9db2ff',
    fontSize: 11,
    fontWeight: '700',
  },
  seasonRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  seasonRowLabel: {
    color: '#95a3d1',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  rankingStatusText: {
    marginTop: 8,
    color: '#9fb0e4',
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 8,
  },
  leaderRow: {
    marginTop: 7,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2b355e',
    backgroundColor: '#18203d',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  leaderName: {
    flex: 1,
    color: '#e3e9ff',
    fontSize: 13,
    fontWeight: '700',
  },
  leaderScore: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
  gapText: {
    marginTop: 7,
    color: '#8fa4dd',
    fontSize: 11,
    fontWeight: '700',
  },
  expandButton: {
    marginTop: 10,
    height: 32,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#33406e',
    backgroundColor: '#151e3f',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandButtonText: {
    color: '#b9c7ef',
    fontSize: 11,
    fontWeight: '800',
  },
  expandedList: {
    flex: 1,
    marginTop: 8,
  },
  expandedListContent: {
    gap: 6,
    paddingBottom: 4,
  },
  authErrorText: {
    color: '#ffb2b2',
    fontSize: 11,
    fontWeight: '600',
  },
  challengeBanner: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#f4c64d',
    backgroundColor: '#1e2642',
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 6,
  },
  challengeBannerText: {
    color: '#ffd84d',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
  },
  challengeBannerExit: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  challengeBannerExitText: {
    color: '#8ea0d0',
    fontSize: 12,
    fontWeight: '700',
  },
  startButton: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#89a8ff',
    backgroundColor: '#4d72f8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  startButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  startButtonDisabled: {
    opacity: 0.72,
  },
  rankingCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2d3a67',
    backgroundColor: '#10162d',
    padding: 12,
  },
  tutorialGhostButton: {
    height: 26,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#42568f',
    backgroundColor: '#151e3f',
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tutorialGhostButtonText: {
    color: '#cfe0ff',
    fontSize: 11,
    fontWeight: '700',
  },
  refreshButton: {
    height: 26,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#42568f',
    backgroundColor: '#1a2450',
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshButtonDisabled: {
    opacity: 0.55,
  },
  refreshButtonText: {
    color: '#d4ddff',
    fontSize: 11,
    fontWeight: '700',
  },
  rankingSub: {
    marginTop: 2,
    marginBottom: 8,
    color: '#95a3d1',
    fontSize: 11,
    fontWeight: '600',
  },
  errorText: {
    color: '#ffb8b8',
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 8,
  },
  emptyText: {
    color: '#9fb0e4',
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 8,
  },
  rankingRow: {
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2b355e',
    backgroundColor: '#18203d',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rankSlot: {
    width: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  crownBadge: {
    width: 18,
    height: 18,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  crownText: {
    fontSize: 11,
    fontWeight: '900',
    lineHeight: 12,
  },
  rankText: {
    width: 34,
    color: '#8eb3ff',
    fontSize: 12,
    fontWeight: '900',
  },
  nameText: {
    flex: 1,
    color: '#e3e9ff',
    fontSize: 13,
    fontWeight: '700',
  },
  scoreText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
  myRankingRow: {
    borderColor: '#77f6bc',
    backgroundColor: '#1a3c37',
  },
  myRankingText: {
    color: '#d8ffe9',
  },
  myRowWrap: {
    marginTop: 6,
    gap: 4,
  },
  myRowLabel: {
    color: '#8ac8af',
    fontSize: 11,
    fontWeight: '800',
    paddingLeft: 2,
  },
});
