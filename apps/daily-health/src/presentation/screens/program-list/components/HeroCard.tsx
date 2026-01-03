import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface HeroCardProps {
  userName?: string | null;
  recentWorkoutName: string;
  recentDayDescriptor: string;
  recentDateLabel: string;
  nextMetaLabel?: string;
  nextDayDescriptor: string;
  onStart: () => void;
  onSubscribe?: (() => void) | null;
  showSubscribe?: boolean;
}

export const HeroCard: React.FC<HeroCardProps> = ({
  userName,
  recentWorkoutName,
  recentDayDescriptor,
  recentDateLabel,
  nextMetaLabel,
  nextDayDescriptor,
  onStart,
  onSubscribe,
  showSubscribe,
}) => (
  <View style={styles.heroCard}>
    <View style={styles.heroTextGroup}>
      <Text style={styles.heroEyebrow}>DAILY HEALTH</Text>
      <Text style={styles.greeting}>{userName ? `${userName}님의 루틴을` : '오늘 루틴을'} 한눈에</Text>
      <Text style={styles.subGreeting}>프로그램을 만들어 분할·일자별 운동을 구성해보세요.</Text>
      <View style={styles.heroActions}>
        <Pressable style={styles.primaryCta} onPress={onStart}>
          <Text style={styles.primaryCtaText}>운동 시작</Text>
        </Pressable>
        {showSubscribe && onSubscribe ? (
          <Pressable style={styles.subscribeCta} onPress={onSubscribe}>
            <Text style={styles.subscribeCtaText}>✨ 프리미엄 구독</Text>
          </Pressable>
        ) : null}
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
        <Text style={styles.recentMetaLabel}>{nextMetaLabel ?? '오늘 예정'}</Text>
        <Text style={styles.recentMetaValue}>{nextDayDescriptor}</Text>
      </View>
    </View>
  </View>
);

const styles = StyleSheet.create({
  heroCard: {
    marginBottom: 20,
    backgroundColor: '#0C1424',
    borderRadius: 24,
    padding: 20,
    paddingRight: 16,
    borderWidth: 1,
    borderColor: '#1C2A42',
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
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
    flexDirection: 'column',
    gap: 8,
  },
  primaryCta: {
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
  subscribeCta: {
    alignSelf: 'stretch',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 2,
  },
  subscribeCtaText: {
    color: '#000000',
    fontSize: 14,
    fontWeight: '800',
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
    position: 'relative',
  },
  settingsButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#1E2F4E',
  },
  settingsButtonText: {
    color: '#7DD3FC',
    fontSize: 12,
    fontWeight: '600',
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
});
