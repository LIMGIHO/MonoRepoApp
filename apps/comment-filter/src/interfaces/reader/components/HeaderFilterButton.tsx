import React from 'react';
import { Pressable, Text, View } from 'react-native';

type Props = {
  activeCount?: number;
  onPress: () => void;
  tone?: 'light' | 'dark';
};

export default function HeaderFilterButton({
  activeCount = 0,
  onPress,
  tone = 'light',
}: Props) {
  const isDark = tone === 'dark';

  const borderColor = activeCount
    ? '#3b82f6'
    : isDark
      ? 'rgba(148,163,184,0.6)'
      : '#9ca3af';
  const backgroundColor = activeCount
    ? '#eff6ff'
    : isDark
      ? 'rgba(148,163,184,0.12)'
      : '#ffffff';
  const textColor = activeCount
    ? '#2563eb'
    : isDark
      ? '#e2e8f0'
      : '#111827';

  return (
    <View style={{ marginRight: 8 }}>
      <Pressable
        onPress={onPress}
        style={{
          paddingHorizontal: 12,
          height: 32,
          borderRadius: 8,
          borderWidth: 1,
          borderColor,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor,
        }}
      >
        <Text style={{ color: textColor, fontWeight: activeCount ? '600' : '500' }}>
          필터
        </Text>
      </Pressable>
      {activeCount > 0 && (
        <View
          style={{
            position: 'absolute',
            top: -6,
            right: -6,
            backgroundColor: '#ef4444',
            borderRadius: 10,
            minWidth: 20,
            height: 20,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 4,
          }}
        >
          <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{activeCount}</Text>
        </View>
      )}
    </View>
  );
}
