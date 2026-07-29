import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface ReaderFloatingControlProps {
  mode: 'reading-list' | 'read';
  itemCount?: number;
  isReading?: boolean;
  bottom?: number;
  onPress: () => void;
}

export default function ReaderFloatingControl({
  mode,
  itemCount = 0,
  isReading = false,
  bottom = 28,
  onPress,
}: ReaderFloatingControlProps) {
  const label = mode === 'reading-list' ? `목록 ${itemCount}` : isReading ? '중지' : '읽기';

  if (mode === 'read') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isReading ? '낭독 중지' : '읽기 목록에 추가하고 재생'}
        onPress={onPress}
        style={[styles.readFab, isReading && styles.stopFab, { bottom }]}
        android_ripple={{ color: 'rgba(37,99,235,0.16)', borderless: false }}
      >
        {isReading ? (
          <View style={styles.stopIcon} />
        ) : (
          <View style={styles.readIcon}>
            <View style={styles.speakerBox} />
            <View style={styles.speakerCone} />
            <Text style={styles.soundWaves}>)</Text>
            <View style={styles.addBadge}>
              <Text style={styles.addMark}>+</Text>
            </View>
          </View>
        )}
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.fab, { bottom }]}
      android_ripple={{ color: 'rgba(255,255,255,0.22)', borderless: false }}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    minWidth: 76,
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    elevation: 7,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  readFab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    elevation: 7,
    shadowColor: '#1d4ed8',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  stopFab: {
    backgroundColor: '#eff6ff',
    borderColor: '#60a5fa',
  },
  readIcon: {
    width: 31,
    height: 27,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  speakerBox: {
    width: 8,
    height: 12,
    borderRadius: 2,
    backgroundColor: '#1d4ed8',
  },
  speakerCone: {
    position: 'absolute',
    left: 7,
    borderTopWidth: 9,
    borderBottomWidth: 9,
    borderRightWidth: 12,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: '#1d4ed8',
  },
  soundWaves: {
    position: 'absolute',
    left: 22,
    top: 1,
    color: '#2563eb',
    fontSize: 21,
    lineHeight: 22,
    fontWeight: '700',
  },
  addBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563eb',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  addMark: { color: '#ffffff', fontSize: 13, fontWeight: '700', lineHeight: 14 },
  stopIcon: { width: 17, height: 17, borderRadius: 3, backgroundColor: '#2563eb' },
  label: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
