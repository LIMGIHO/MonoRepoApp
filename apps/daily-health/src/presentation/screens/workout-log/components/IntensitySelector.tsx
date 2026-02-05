import React from 'react';
import { Pressable, Text, View } from 'react-native';

import type { PerceivedIntensity } from '../../../../domain/entities/workoutLog';
import styles from '../styles';
import { INTENSITY_OPTIONS } from '../utils/constants';

type Props = {
  selected: PerceivedIntensity | null;
  onSelect: (value: PerceivedIntensity) => void;
  helper: string;
  disabled?: boolean;
};

export const IntensitySelector: React.FC<Props> = ({ selected, onSelect, helper, disabled = false }) => (
  <View style={styles.section}>
    <Text style={styles.sectionLabel}>오늘 완료한 운동 강도는 어땠나요?</Text>
    <View style={styles.intensityRow}>
      {INTENSITY_OPTIONS.map((option) => (
        <Pressable
          key={option.value}
          style={[
            styles.intensityChip,
            selected === option.value && styles.intensityChipSelected,
            disabled && styles.intensityChipDisabled,
          ]}
          disabled={disabled}
          onPress={() => onSelect(option.value)}
        >
          <Text
            style={[
              styles.intensityChipText,
              selected === option.value && styles.intensityChipTextSelected,
              disabled && styles.intensityChipTextDisabled,
            ]}
          >
            {option.label}
          </Text>
        </Pressable>
      ))}
    </View>
    <Text style={styles.intensityHelper}>{helper}</Text>
  </View>
);

export default IntensitySelector;
