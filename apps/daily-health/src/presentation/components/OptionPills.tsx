import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export type OptionPill = {
  label: string;
  value: string;
};

type OptionPillsProps = {
  options: OptionPill[];
  value: string;
  onChange: (value: string) => void;
};

export const OptionPills: React.FC<OptionPillsProps> = ({ options, value, onChange }) => {
  return (
    <View style={styles.container}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            style={[styles.pill, selected && styles.pillSelected]}
            onPress={() => onChange(option.value)}
          >
            <Text style={[styles.pillText, selected && styles.pillTextSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#111827',
  },
  pillSelected: {
    backgroundColor: '#2563EB',
  },
  pillText: {
    color: '#CBD5F5',
    fontSize: 13,
    fontWeight: '500',
  },
  pillTextSelected: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
