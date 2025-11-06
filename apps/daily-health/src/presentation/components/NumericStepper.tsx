import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type NumericStepperProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  suffix?: string;
};

export const NumericStepper: React.FC<NumericStepperProps> = ({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  suffix = '',
}) => {
  const hitSlop = { top: 12, bottom: 12, left: 12, right: 12 };

  const handleDecrement = () => {
    const next = value - step;
    onChange(next < min ? min : Math.round(next * 100) / 100);
  };

  const handleIncrement = () => {
    const next = value + step;
    onChange(Math.round(next * 100) / 100);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.controls}>
        <Pressable style={styles.button} onPress={handleDecrement} hitSlop={hitSlop}>
          <Text style={styles.buttonText}>-</Text>
        </Pressable>
        <Text style={styles.value}>
          {value}
          {suffix}
        </Text>
        <Pressable style={styles.button} onPress={handleIncrement} hitSlop={hitSlop}>
          <Text style={styles.buttonText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    padding: 8,
    minWidth: 96,
    backgroundColor: '#111827',
    borderRadius: 12,
  },
  label: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 8,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  button: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#1F2937',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.16,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  buttonText: {
    color: '#F3F4F6',
    fontSize: 20,
    fontWeight: '600',
  },
  value: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    minWidth: 36,
    textAlign: 'center',
  },
});
