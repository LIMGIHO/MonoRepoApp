import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { resolveHeroTextLayout } from './heroTextLayout';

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
  actionRef?: React.RefObject<View | null>;
  statsRef?: React.RefObject<View | null>;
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
  actionRef,
  statsRef,
}) => {
  const { width } = useWindowDimensions();
  const isCompact = width <= 390;
  const isTiny = width <= 350;
  const textLayout = resolveHeroTextLayout(width);

  const trimmedName = useMemo(() => {
    const safeName = userName?.trim();
    if (!safeName) return null;
    return safeName.length > textLayout.nameMaxLength
      ? `${safeName.slice(0, textLayout.nameMaxLength)}…`
      : safeName;
  }, [userName, textLayout.nameMaxLength]);

  return (
    <View style={[styles.heroCard, isCompact && styles.heroCardCompact, isTiny && styles.heroCardTiny]}>
      <View style={styles.heroTextGroup}>
        <Text style={styles.heroEyebrow}>DAILY HEALTH</Text>
        <Text
          style={[styles.greeting, isCompact && styles.greetingCompact, isTiny && styles.greetingTiny]}
          numberOfLines={textLayout.greetingLines}
          ellipsizeMode="tail"
        >
          {trimmedName ? `${trimmedName}님의 루틴을` : '오늘 루틴을'} 한눈에
        </Text>
        <Text style={[styles.subGreeting, isCompact && styles.subGreetingCompact]}>
          프로그램을 만들어 분할·일자별 운동을 구성해보세요.
        </Text>
        <View style={styles.heroActions} ref={actionRef as React.Ref<View>} collapsable={false}>
          <Pressable style={[styles.primaryCta, isCompact && styles.primaryCtaCompact]} onPress={onStart}>
            <Text style={[styles.primaryCtaText, isCompact && styles.primaryCtaTextCompact]}>운동 시작</Text>
          </Pressable>
          {showSubscribe && onSubscribe ? (
            <Pressable style={[styles.subscribeCta, isCompact && styles.subscribeCtaCompact]} onPress={onSubscribe}>
              <Text style={[styles.subscribeCtaText, isCompact && styles.subscribeCtaTextCompact]} numberOfLines={1}>
                {isCompact ? '✨ 프리미엄' : '✨ 프리미엄 구독'}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={[styles.heroStats, isCompact && styles.heroStatsCompact]} ref={statsRef as React.Ref<View>} collapsable={false}>
        <Text style={styles.recentEyebrow}>RECENT WORKOUT</Text>
        <Text
          style={[styles.recentProgram, isCompact && styles.recentProgramCompact]}
          numberOfLines={textLayout.programLines}
          ellipsizeMode="tail"
        >
          {recentWorkoutName}
        </Text>
        <Text style={styles.recentDayText} numberOfLines={1} ellipsizeMode="tail">
          {recentDayDescriptor}
        </Text>
        <View style={[styles.recentMetaRow, isCompact && styles.recentMetaRowCompact]}>
          <View style={[styles.recentMetaCard, isCompact && styles.recentMetaCardCompact]}>
            <Text style={styles.recentMetaLabel}>마지막 운동</Text>
            <Text style={styles.recentMetaValue} numberOfLines={2} ellipsizeMode="tail">
              {recentDateLabel}
            </Text>
          </View>
          <View style={[styles.recentMetaCard, isCompact && styles.recentMetaCardCompact]}>
            <Text style={styles.recentMetaLabel}>{nextMetaLabel ?? '오늘 예정'}</Text>
            <Text style={styles.recentMetaValue} numberOfLines={2} ellipsizeMode="tail">
              {nextDayDescriptor}
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  heroCard: {
    marginBottom: 14,
    backgroundColor: '#0C1424',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1C2A42',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 12,
  },
  heroCardCompact: {
    borderRadius: 20,
    padding: 16,
    gap: 10,
  },
  heroCardTiny: {
    padding: 14,
  },
  heroTextGroup: {
    width: '100%',
  },
  heroEyebrow: {
    color: '#7DD3FC',
    fontSize: 12,
    letterSpacing: 1,
    fontWeight: '600',
    marginBottom: 4,
  },
  greeting: {
    fontSize: 23,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  greetingCompact: {
    fontSize: 22,
  },
  greetingTiny: {
    fontSize: 20,
  },
  subGreeting: {
    marginTop: 4,
    color: '#8F9BB3',
    fontSize: 13,
  },
  subGreetingCompact: {
    fontSize: 13,
  },
  heroActions: {
    marginTop: 12,
    flexDirection: 'row',
    gap: 8,
  },
  primaryCta: {
    flex: 1,
    backgroundColor: '#27AE60',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryCtaCompact: {
    paddingVertical: 10,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  primaryCtaTextCompact: {
    fontSize: 14,
  },
  subscribeCta: {
    flex: 1,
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
  subscribeCtaCompact: {
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  subscribeCtaText: {
    color: '#000000',
    fontSize: 14,
    fontWeight: '800',
  },
  subscribeCtaTextCompact: {
    fontSize: 13,
  },
  heroStats: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#1F2B40',
    backgroundColor: '#0A162B',
    padding: 14,
    gap: 8,
    justifyContent: 'center',
    position: 'relative',
  },
  heroStatsCompact: {
    width: '100%',
    padding: 14,
    gap: 8,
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
  recentProgramCompact: {
    fontSize: 16,
  },
  recentDayText: {
    color: '#CBD5F5',
    fontSize: 13,
  },
  recentMetaRow: {
    flexDirection: 'row',
    gap: 10,
  },
  recentMetaRowCompact: {
    // 360dp 이하에서는 두 카드를 나란히 두면 라벨이 두 줄로 깨진다.
    flexDirection: 'column',
    gap: 8,
  },
  recentMetaCard: {
    flex: 1,
    backgroundColor: '#0F223F',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1F2B40',
  },
  recentMetaCardCompact: {
    // 세로로 쌓을 때 flex: 1을 그대로 두면 부모 높이가 내용으로 정해져 높이가 0으로 접힌다.
    flex: 0,
    width: '100%',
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
