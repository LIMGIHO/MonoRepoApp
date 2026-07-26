import React from 'react';
import { AppState, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { buildRankingRows, RankingEntry, RankingRow, resolveRankingNickname } from '../../application/ranking';
import { ActionDogAuthUser } from '../../application/auth';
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
  challengeScore?: number | null;
  onExitChallenge?: () => void;
}

const TOP_RANK_LIMIT = 10;
const REFRESH_COOLDOWN_MS = 10 * 60 * 1000;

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
  const myNickname = React.useMemo(() => resolveRankingNickname(user), [user]);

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
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (!mounted) {
        return;
      }
      if (nextState === 'active') {
        loadRanking().catch(() => undefined);
      }
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [loadRanking]);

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
      ? `${accountLabel}로 기록됩니다 · Google 로그인은 선택 사항입니다`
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

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
        <View style={styles.heroCard}>
          <Text style={styles.title}>ACTION DOG</Text>
          <Text style={styles.subtitle}>{authStatusLabel}</Text>
          <Pressable
            style={[styles.loginButton, authLoading && styles.loginButtonDisabled]}
            disabled={authLoading}
            onPress={() => {
              if (isGoogleUser) {
                onLogout().catch(() => undefined);
                return;
              }

              onLogin().catch(() => undefined);
            }}
          >
            <Text style={styles.loginButtonText}>
              {authLoading ? '처리 중...' : isGoogleUser ? '로그아웃' : 'Google 로그인'}
            </Text>
          </Pressable>
          {authErrorMessage ? <Text style={styles.authErrorText}>{authErrorMessage}</Text> : null}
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
        </View>

        <View style={styles.rankingCard}>
          <View style={styles.seasonSummaryCard}>
            <View style={styles.seasonSummaryBlock}>
              <Text style={styles.seasonSummaryLabel}>이번 달 랭킹</Text>
              <Text style={styles.seasonSummaryValue}>{seasonLabel}</Text>
            </View>
            <View style={styles.seasonSummaryDivider} />
            <View style={styles.seasonSummaryBlock}>
              <Text style={styles.seasonSummaryLabel}>지난달 1등</Text>
              <Text style={styles.seasonChampionValue} numberOfLines={1}>
                {previousChampionLabel}
              </Text>
            </View>
          </View>
          <View style={styles.rankingHeaderRow}>
            <Text style={styles.rankingTitle}>월별 랭킹</Text>
            <View style={styles.rankingHeaderActions}>
              <Pressable style={styles.tutorialGhostButton} onPress={() => setTutorialVisible(true)}>
                <Text style={styles.tutorialGhostButtonText}>튜토리얼</Text>
              </Pressable>
              <Pressable
                style={[styles.refreshButton, (!canManualRefresh || isLoading) && styles.refreshButtonDisabled]}
                disabled={isLoading || !canManualRefresh}
                onPress={() => {
                  if (!canManualRefresh || isLoading) {
                    return;
                  }
                  setLastManualRefreshAt(Date.now());
                  loadRanking().catch(() => undefined);
                }}
              >
                <Text style={styles.refreshButtonText}>{isLoading ? '로딩중' : canManualRefresh ? '새로고침' : refreshRemainingLabel}</Text>
              </Pressable>
            </View>
          </View>
          <Text style={styles.rankingSub}>이번 달 점수만 집계되며 비로그인 기록도 익명으로 반영됩니다</Text>
          <View style={styles.rankingList}>
            {isLoading ? (
              <View style={styles.loadingOverlay} pointerEvents="none">
                <Text style={styles.loadingSpinner}>...</Text>
                <Text style={styles.loadingText}>랭킹 불러오는 중</Text>
              </View>
            ) : null}
            {!isLoading && rankingErrorMessage ? <Text style={styles.errorText}>{rankingErrorMessage}</Text> : null}
            {!isLoading && !rankingErrorMessage && rankingRows.length === 0 ? (
              <Text style={styles.emptyText}>아직 랭킹 데이터가 없습니다.</Text>
            ) : null}
            {!isLoading
              ? rankingRows.map((item) => {
                  const topRankTheme = getTopRankTheme(item.rank);

                  return (
                  <View
                    key={`${item.rank}-${item.nickname}`}
                    style={[
                      styles.rankingRow,
                      item.isMe && styles.myRankingRow,
                    ]}
                  >
                    <View style={styles.rankSlot}>
                      {topRankTheme ? (
                        <View style={[styles.crownBadge, { backgroundColor: topRankTheme.badgeBg }]}>
                          <Text style={[styles.crownText, { color: topRankTheme.badgeFg }]}>♛</Text>
                        </View>
                      ) : null}
                      <Text
                        style={[
                          styles.rankText,
                          item.isMe && styles.myRankingText,
                        ]}
                      >
                        {`${item.rank}위`}
                      </Text>
                    </View>
                    <Text style={[styles.nameText, item.isMe && styles.myRankingText]} numberOfLines={1}>
                      {item.nickname}
                    </Text>
                    <Text style={[styles.scoreText, item.isMe && styles.myRankingText]}>
                      {item.score.toLocaleString()}
                    </Text>
                  </View>
                );
                })
              : null}

            {shouldShowMyRowSeparately && myRow ? (
              <View style={styles.myRowWrap}>
                <Text style={styles.myRowLabel}>내 순위</Text>
                <View
                  style={[
                    styles.rankingRow,
                    styles.myRankingRow,
                  ]}
                >
                  <View style={styles.rankSlot}>
                    {getTopRankTheme(myRow.rank) ? (
                      <View
                        style={[
                          styles.crownBadge,
                          { backgroundColor: getTopRankTheme(myRow.rank)?.badgeBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.crownText,
                            { color: getTopRankTheme(myRow.rank)?.badgeFg },
                          ]}
                        >
                          ♛
                        </Text>
                      </View>
                    ) : null}
                    <Text
                      style={[
                        styles.rankText,
                        styles.myRankingText,
                      ]}
                    >
                      {`${myRow.rank}위`}
                    </Text>
                  </View>
                  <Text style={[styles.nameText, styles.myRankingText]} numberOfLines={1}>
                    {myRow.nickname}
                  </Text>
                  <Text style={[styles.scoreText, styles.myRankingText]}>{myRow.score.toLocaleString()}</Text>
                </View>
              </View>
            ) : null}
          </View>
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
  title: {
    color: '#f8f9ff',
    fontSize: 30,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  subtitle: {
    color: '#aebbe8',
    fontSize: 12,
    fontWeight: '600',
  },
  loginButton: {
    marginTop: 4,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#546193',
    backgroundColor: '#1b2342',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginButtonDisabled: {
    opacity: 0.75,
  },
  loginButtonText: {
    color: '#d5defe',
    fontSize: 13,
    fontWeight: '700',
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
  seasonSummaryCard: {
    marginBottom: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#31406d',
    backgroundColor: '#151d39',
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
  },
  seasonSummaryBlock: {
    flex: 1,
    gap: 2,
  },
  seasonSummaryDivider: {
    width: 1,
    backgroundColor: 'rgba(116, 136, 196, 0.28)',
  },
  seasonSummaryLabel: {
    color: '#92a4da',
    fontSize: 10,
    fontWeight: '800',
  },
  seasonSummaryValue: {
    color: '#f3f6ff',
    fontSize: 14,
    fontWeight: '900',
  },
  seasonChampionValue: {
    color: '#f4d070',
    fontSize: 12,
    fontWeight: '800',
  },
  rankingTitle: {
    color: '#f7f8ff',
    fontSize: 16,
    fontWeight: '800',
  },
  rankingHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rankingHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
  rankingList: {
    position: 'relative',
    gap: 6,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 2,
    borderRadius: 12,
    backgroundColor: 'rgba(10, 14, 30, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  loadingSpinner: {
    color: '#dfe6ff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
  },
  loadingText: {
    color: '#d4defe',
    fontSize: 12,
    fontWeight: '700',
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
