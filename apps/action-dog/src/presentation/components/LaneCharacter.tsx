import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

const IDLE_IMAGE = require('../../../assets/health-dog-no-barbell.png');
const TOUCH_IMAGES = [
  require('../../../assets/health-dog-touch-left.png'),
  require('../../../assets/health-dog-touch-center.png'),
  require('../../../assets/health-dog-touch-right.png'),
] as const;

const LANE_META = [
  {
    label: 'LEFT',
    accent: '#57b0ff',
    bubble: '왼쪽 집중',
    transform: [{ translateX: -20 }, { rotate: '-8deg' }, { scale: 0.94 }],
  },
  {
    label: 'CENTER',
    accent: '#ffc94f',
    bubble: '중앙 유지',
    transform: [{ translateX: 0 }, { rotate: '0deg' }, { scale: 1 }],
  },
  {
    label: 'RIGHT',
    accent: '#b78dff',
    bubble: '오른쪽 돌파',
    transform: [{ translateX: 20 }, { rotate: '8deg' }, { scale: 0.94 }],
  },
] as const;

interface LaneCharacterProps {
  lane: number | null;
  isTouching: boolean;
}

export function LaneCharacter({ lane, isTouching }: LaneCharacterProps) {
  const hasLane = lane !== null && lane >= 0 && lane < LANE_META.length;
  const laneMeta = hasLane ? LANE_META[lane] : undefined;
  const source = hasLane && isTouching ? TOUCH_IMAGES[lane] : IDLE_IMAGE;
  const badgeText = laneMeta?.label ?? 'READY';
  const accent = laneMeta?.accent ?? '#7d8dbf';
  const bubbleText = laneMeta ? (isTouching ? '블록 선택 중' : laneMeta.bubble) : '열을 선택해 시작';

  return (
    <View style={[styles.frame, { borderColor: accent }]}>
      <View style={[styles.badge, { backgroundColor: accent }]}>
        <Text style={styles.badgeText}>{badgeText}</Text>
      </View>
      <View style={styles.characterViewport}>
        <Image
          source={source}
          style={[
            styles.character,
            hasLane && isTouching ? styles.characterTouchSource : null,
            laneMeta && !isTouching && { transform: laneMeta.transform },
            isTouching && styles.characterTouching,
          ]}
          resizeMode="contain"
          fadeDuration={0}
        />
      </View>
      <Text style={styles.bubble}>{bubbleText}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: 126,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: '#11192f',
    paddingHorizontal: 8,
    paddingTop: 5,
    paddingBottom: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    color: '#0b0f1f',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  character: {
    width: 124,
    height: 96,
  },
  characterTouchSource: {
    width: 174,
    height: 246,
  },
  characterViewport: {
    width: 102,
    height: 66,
    marginTop: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  characterTouching: {
    transform: [{ translateY: 18 }, { scale: 1.08 }],
  },
  bubble: {
    marginTop: 1,
    color: '#d0dcff',
    fontSize: 9,
    fontWeight: '700',
  },
});
