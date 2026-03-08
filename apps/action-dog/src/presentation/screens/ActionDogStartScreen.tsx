import React from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type RankingItem = {
  rank: number;
  nickname: string;
  score: number;
};

interface ActionDogStartScreenProps {
  onStart: () => void;
}

const MOCK_RANKING: RankingItem[] = [
  { rank: 1, nickname: '헬스독마스터', score: 128_000 },
  { rank: 2, nickname: '철봉왕', score: 112_500 },
  { rank: 3, nickname: '근성독', score: 98_300 },
  { rank: 4, nickname: '루틴지킴이', score: 86_900 },
  { rank: 5, nickname: '덤벨러버', score: 77_100 },
];

export function ActionDogStartScreen({ onStart }: ActionDogStartScreenProps) {
  const insets = useSafeAreaInsets();

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={[styles.container, { paddingTop: insets.top + 6 }]}>
        <View style={styles.heroCard}>
          <Text style={styles.title}>ACTION DOG</Text>
          <Text style={styles.subtitle}>테스트 빌드 · 로그인은 준비 중입니다</Text>
          <Pressable style={styles.loginButton} disabled>
            <Text style={styles.loginButtonText}>Google 로그인 (곧 활성화)</Text>
          </Pressable>
          <Pressable style={styles.startButton} onPress={onStart}>
            <Text style={styles.startButtonText}>START</Text>
          </Pressable>
        </View>

        <View style={styles.rankingCard}>
          <Text style={styles.rankingTitle}>랭킹 (임시 UI)</Text>
          <Text style={styles.rankingSub}>추후 Supabase 연동 예정</Text>
          <View style={styles.rankingList}>
            {MOCK_RANKING.map((item) => (
              <View key={item.rank} style={styles.rankingRow}>
                <Text style={styles.rankText}>{`${item.rank}위`}</Text>
                <Text style={styles.nameText} numberOfLines={1}>
                  {item.nickname}
                </Text>
                <Text style={styles.scoreText}>{item.score.toLocaleString()}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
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
    opacity: 0.75,
  },
  loginButtonText: {
    color: '#d5defe',
    fontSize: 13,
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
  rankingCard: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2d3a67',
    backgroundColor: '#10162d',
    padding: 12,
  },
  rankingTitle: {
    color: '#f7f8ff',
    fontSize: 16,
    fontWeight: '800',
  },
  rankingSub: {
    marginTop: 2,
    marginBottom: 8,
    color: '#95a3d1',
    fontSize: 11,
    fontWeight: '600',
  },
  rankingList: {
    gap: 6,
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
});
