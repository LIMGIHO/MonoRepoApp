import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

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
  label: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
});
