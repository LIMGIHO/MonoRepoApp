import React, { useState, useEffect } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

type NumericStepperProps = {
  label?: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  suffix?: string;
  helperText?: string;
  orientation?: 'horizontal' | 'vertical';
  size?: 'default' | 'compact';
  editable?: boolean;
};

export const NumericStepper: React.FC<NumericStepperProps> = ({
  label,
  value,
  onChange,
  step = 1,
  min = 0,
  max,
  suffix = '',
  helperText,
  orientation = 'horizontal',
  size = 'default',
  editable = false,
}) => {
  const isVertical = orientation === 'vertical';
  const isCompact = size === 'compact';
  const hitSlop = { top: 12, bottom: 12, left: 12, right: 12 };
  const [inputValue, setInputValue] = useState(String(value));

  useEffect(() => {
    setInputValue(String(value));
  }, [value]);

  const parseAndClamp = (raw: string): number | null => {
    const parsed = Number.parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(parsed)) {
      return null;
    }
    let clamped = Math.max(min, parsed);
    if (max != null) {
      clamped = Math.min(max, clamped);
    }
    return Math.round(clamped * 100) / 100;
  };

  const handleDecrement = () => {
    const next = value - step;
    onChange(next < min ? min : Math.round(next * 100) / 100);
  };

  const handleIncrement = () => {
    const next = value + step;
    const capped = max != null ? Math.min(max, next) : next;
    onChange(Math.round(capped * 100) / 100);
  };

  const handleCommitInput = () => {
    const clamped = parseAndClamp(inputValue);
    if (clamped !== null) {
      onChange(clamped);
      setInputValue(String(clamped));
    } else {
      setInputValue(String(value));
    }
  };

  const handleChangeText = (text: string) => {
    setInputValue(text);
    const clamped = parseAndClamp(text);
    if (clamped !== null) {
      onChange(clamped);
    }
  };

  return (
    <View
      style={[
        styles.container,
        isCompact && styles.containerCompact,
        isVertical && styles.containerVertical,
      ]}
    >
      {(label || helperText) && (
        <View style={styles.labelRow}>
          {label ? <Text style={styles.label}>{label}</Text> : <View />}
          {helperText ? <Text style={styles.helperText}>{helperText}</Text> : null}
        </View>
      )}
      <View style={[styles.controls, isVertical && styles.controlsVertical]}>
        <Pressable
          style={[
            styles.button,
            isCompact && styles.buttonCompact,
            isVertical && styles.buttonVertical,
          ]}
          onPress={handleDecrement}
          hitSlop={hitSlop}
        >
          <Text style={styles.buttonText}>-</Text>
        </Pressable>
        {editable ? (
          <TextInput
            style={[styles.valueInput, isVertical && styles.valueVertical]}
            keyboardType="decimal-pad"
            value={inputValue}
            onChangeText={handleChangeText}
            onBlur={handleCommitInput}
            onSubmitEditing={handleCommitInput}
            selectTextOnFocus
          />
        ) : (
          <Text style={[styles.value, isVertical && styles.valueVertical]}>
            {value}
            {suffix}
          </Text>
        )}
        <Pressable
          style={[
            styles.button,
            isCompact && styles.buttonCompact,
            isVertical && styles.buttonVertical,
          ]}
          onPress={handleIncrement}
          hitSlop={hitSlop}
        >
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
  containerCompact: {
    minWidth: 0,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  containerVertical: {
    alignItems: 'stretch',
  },
  labelRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  label: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  helperText: {
    color: '#6B7280',
    fontSize: 11,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  controlsVertical: {
    flexDirection: 'column',
    gap: 8,
    alignItems: 'center',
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
  buttonCompact: {
    width: 34,
    height: 34,
  },
  buttonVertical: {
    width: '100%',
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
  valueVertical: {
    fontSize: 20,
  },
  valueInput: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    minWidth: 46,
    textAlign: 'center',
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: '#0B1220',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
});
