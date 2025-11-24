import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';

import styles from '../styles';
import { dateKeyToUtcDate, formatDisplayDate, getTodayKey } from '../utils/helpers';

type Props = {
  date: string;
  onChange: (next: string) => void;
};

export const DateSelector: React.FC<Props> = ({ date, onChange }) => {
  const shiftDate = useCallback(
    (days: number) => {
      const current = dateKeyToUtcDate(date);
      const next = new Date(current.getTime() + days * 24 * 60 * 60 * 1000);
      onChange(next.toISOString().slice(0, 10));
    },
    [date, onChange]
  );

  return (
    <View style={styles.dateSelector}>
      <Pressable style={styles.dateButton} onPress={() => shiftDate(-1)}>
        <Text style={styles.dateButtonText}>◀︎ 이전</Text>
      </Pressable>
      <Pressable onPress={() => onChange(getTodayKey())}>
        <Text style={styles.dateText}>{formatDisplayDate(date)}</Text>
      </Pressable>
      <Pressable style={styles.dateButton} onPress={() => shiftDate(1)}>
        <Text style={styles.dateButtonText}>다음 ▶︎</Text>
      </Pressable>
    </View>
  );
};

export default DateSelector;
