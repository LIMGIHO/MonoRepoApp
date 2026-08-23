import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getMiniPlayerBottomOffset } from '../../../application/reader/readerMiniPlayerLayout';

type Props = {
  title: string;
  index: number;
  total: number;
  progress: number;
  isPlaying: boolean;
  isPaused: boolean;
  onTogglePlayback: () => void;
  onOpenPlaylist: () => void;
};

export default function ReaderMiniPlayer({
  title,
  index,
  total,
  progress,
  isPlaying,
  isPaused,
  onTogglePlayback,
  onOpenPlaylist,
}: Props) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrap, { bottom: getMiniPlayerBottomOffset(insets.bottom) }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`읽기 목록 ${index + 1}번, 전체 ${total}개`}
        onPress={onOpenPlaylist}
        style={styles.info}
      >
        <Text style={styles.position}>{index + 1} / {total}</Text>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isPlaying ? (isPaused ? '낭독 재개' : '낭독 일시정지') : '읽기 목록 재생'}
        onPress={onTogglePlayback}
        style={[styles.control, isPlaying && !isPaused && styles.stopControl]}
        hitSlop={6}
      >
        <Text style={[styles.controlIcon, isPlaying && !isPaused && styles.stopIcon]}>
          {isPlaying && !isPaused ? 'Ⅱ' : '▶'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingLeft: 14,
    paddingRight: 7,
    backgroundColor: '#0f172a',
    elevation: 9,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  info: { flex: 1, minWidth: 0, paddingVertical: 7 },
  position: { color: '#93c5fd', fontSize: 12, fontWeight: '700', marginBottom: 2 },
  title: { color: '#ffffff', fontSize: 14, fontWeight: '600' },
  progressTrack: {
    height: 3,
    marginTop: 7,
    marginRight: 12,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(147,197,253,0.35)',
  },
  progressFill: { height: '100%', minWidth: 3, borderRadius: 2, backgroundColor: '#60a5fa' },
  control: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  stopControl: { backgroundColor: '#2563eb' },
  controlIcon: { color: '#1d4ed8', fontSize: 16, fontWeight: '800', marginLeft: 2 },
  stopIcon: { color: '#ffffff', fontSize: 13, marginLeft: 0 },
});
