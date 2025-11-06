import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import Colors from '@shared/constants/Colors';
import { useColorScheme } from 'react-native';
import { useProfileStore } from '@application/store/profileStore';

interface LevelBadgeProps {
  variant?: 'header' | 'default';
  style?: StyleProp<ViewStyle>;
}

export const LevelBadge: React.FC<LevelBadgeProps> = ({ variant = 'default', style }) => {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];
  const { profile } = useProfileStore();

  const score = profile?.score ?? 0;
  const displayScore = Number.isFinite(score) ? score.toFixed(2) : '--';

  return (
    <View
      style={[
        styles.base,
        variant === 'header' ? styles.header : styles.default,
        {
          borderColor: colors.tint,
          backgroundColor:
            variant === 'header'
              ? colorScheme === 'dark'
                ? 'rgba(77, 166, 255, 0.15)'
                : 'rgba(47, 149, 220, 0.1)'
              : colors.card,
        },
        style,
      ]}
    >
      <Text style={[styles.label, { color: colors.tint }]}>LV</Text>
      <Text style={[styles.value, { color: colors.tint }]}>{displayScore}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1.5,
    borderRadius: 20,
  },
  default: {
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  header: {
    alignSelf: 'flex-end',
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  label: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  value: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});

