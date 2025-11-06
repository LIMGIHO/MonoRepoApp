import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
} from 'react-native';
import Colors from '@shared/constants/Colors';
import { Card } from './Card';
import { useCheckinStore } from '@application/store';
import { getTotalLearnedWordCount } from '@infrastructure/db/userDb';

export const StreakDisplay: React.FC = () => {
  const { getStreakInfo } = useCheckinStore();
  const streakInfo = getStreakInfo();
  const [totalLearnedWords, setTotalLearnedWords] = useState<number | null>(null);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const count = await getTotalLearnedWordCount();
        if (isMounted) {
          setTotalLearnedWords(count);
        }
      } catch (error) {
        console.warn('[StreakDisplay] Failed to load total learned word count:', error);
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [streakInfo.size]);

  return (
    <Card style={styles.container} padding={20}>
      <View style={styles.header}>
        <Text style={styles.title}>학습 기록</Text>
      </View>
      
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{streakInfo.current}</Text>
          <Text style={styles.statLabel}>연속 출석</Text>
        </View>
        
        <View style={styles.divider} />
        
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{streakInfo.size}</Text>
          <Text style={styles.statLabel}>총 출석</Text>
        </View>
        
        <View style={styles.divider} />
        
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{streakInfo.best}</Text>
          <Text style={styles.statLabel}>최고 기록</Text>
        </View>
      </View>

      <View style={styles.wordTotalContainer}>
        <Text style={styles.wordTotalLabel}>총 학습한 영어 단어</Text>
        <Text style={styles.wordTotalValue}>
          {totalLearnedWords !== null ? totalLearnedWords : '…'}개
        </Text>
      </View>

      {streakInfo.current > 0 && (
        <View style={styles.encouragement}>
          <Text style={styles.encouragementText}>
            {getEncouragementMessage(streakInfo.current)}
          </Text>
        </View>
      )}
    </Card>
  );
};

function getEncouragementMessage(streak: number): string {
  if (streak >= 30) {
    return '🏆 놀라운 성취입니다! 한 달 연속 출석을 달성했어요!';
  } else if (streak >= 14) {
    return '🔥 대단해요! 2주 연속 출석을 달성했어요!';
  } else if (streak >= 7) {
    return '✨ 훌륭해요! 일주일 연속 출석을 달성했어요!';
  } else if (streak >= 3) {
    return '💪 좋은 습관이 만들어지고 있어요!';
  } else {
    return '🌟 꾸준한 학습으로 실력을 늘려보세요!';
  }
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.light.background,
  },
  header: {
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.light.text,
    textAlign: 'center',
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.light.tint,
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: Colors.light.tabIconDefault,
    textAlign: 'center',
  },
  divider: {
    width: 1,
    height: 40,
    backgroundColor: Colors.light.tabIconDefault + '30',
    marginHorizontal: 8,
  },
  encouragement: {
    backgroundColor: Colors.light.tint + '10',
    borderRadius: 8,
    padding: 12,
  },
  encouragementText: {
    fontSize: 14,
    color: Colors.light.tint,
    textAlign: 'center',
    lineHeight: 20,
  },
  wordTotalContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  wordTotalLabel: {
    fontSize: 12,
    color: Colors.light.tabIconDefault,
    marginBottom: 4,
  },
  wordTotalValue: {
    fontSize: 18,
    fontWeight: '600',
    color: Colors.light.text,
  },
});
