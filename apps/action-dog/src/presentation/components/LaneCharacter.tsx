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
  lane: number;
  isTouching: boolean;
}

export function LaneCharacter({ lane, isTouching }: LaneCharacterProps) {
  const meta = LANE_META[lane] ?? LANE_META[1];
  const source = isTouching ? TOUCH_IMAGES[lane] ?? TOUCH_IMAGES[1] : IDLE_IMAGE;
  const bubbleText = isTouching ? '블록 선택 중' : meta.bubble;

  return (
    <View style={[styles.frame, { borderColor: meta.accent }]}>
      <View style={[styles.badge, { backgroundColor: meta.accent }]}>
        <Text style={styles.badgeText}>{meta.label}</Text>
      </View>
      <Image
        source={source}
        style={[styles.character, !isTouching && { transform: meta.transform }]}
        resizeMode="contain"
      />
      <Text style={styles.bubble}>{bubbleText}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    width: 114,
    borderWidth: 1,
    borderRadius: 12,
    backgroundColor: '#11192f',
    paddingHorizontal: 8,
    paddingVertical: 6,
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
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  character: {
    width: 78,
    height: 78,
    marginTop: 2,
  },
  bubble: {
    marginTop: 1,
    color: '#d0dcff',
    fontSize: 10,
    fontWeight: '700',
  },
});
