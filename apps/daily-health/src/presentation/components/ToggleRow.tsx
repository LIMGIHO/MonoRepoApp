import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

type ToggleRowProps = {
  label: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  description?: string;
  disabled?: boolean;
};

export const ToggleRow: React.FC<ToggleRowProps> = ({ label, value, onValueChange, description, disabled }) => {
  return (
    <Pressable
      style={[styles.container, disabled && styles.disabled]}
      onPress={() => {
        if (!disabled) {
          onValueChange(!value);
        }
      }}
    >
      <View style={styles.textContainer}>
        <Text style={styles.label}>{label}</Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
      <Switch
        trackColor={{ false: '#1F2937', true: '#22C55E' }}
        thumbColor={value ? '#FFFFFF' : '#6B7280'}
        value={value}
        onValueChange={(next) => {
          if (!disabled) {
            onValueChange(next);
          }
        }}
      />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: '#0B1220',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  disabled: {
    opacity: 0.6,
  },
  textContainer: {
    flex: 1,
    gap: 4,
  },
  label: {
    color: '#E2E8F0',
    fontSize: 15,
    fontWeight: '600',
  },
  description: {
    color: '#94A3B8',
    fontSize: 12,
  },
});
