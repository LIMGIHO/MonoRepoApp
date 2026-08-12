import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { parseDurationInput, splitDuration } from '../../domain/hourglass/durationInput';

type Props = {
  visible: boolean;
  durationMs: number;
  onSubmit: (durationMs: number) => void;
  onClose: () => void;
};

const FIELDS = [
  { key: 'hours', label: '시간' },
  { key: 'minutes', label: '분' },
  { key: 'seconds', label: '초' },
] as const;

export const HourglassDurationInput: React.FC<Props> = ({
  visible,
  durationMs,
  onSubmit,
  onClose,
}) => {
  const [fields, setFields] = useState(() => splitDuration(durationMs));

  // 열 때마다 지금 설정된 값에서 시작해야 고치기 쉽다.
  useEffect(() => {
    if (visible) {
      setFields(splitDuration(durationMs));
    }
  }, [durationMs, visible]);

  const submit = () => {
    onSubmit(parseDurationInput(fields.hours, fields.minutes, fields.seconds));
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="직접 입력 닫기" onPress={onClose} style={styles.backdrop}>
        <Pressable onPress={() => undefined} style={styles.sheet}>
          <Text style={styles.title}>시간 직접 입력</Text>

          <View style={styles.fieldRow}>
            {FIELDS.map(({ key, label }) => (
              <View key={key} style={styles.field}>
                <TextInput
                  accessibilityLabel={`${label} 입력`}
                  keyboardType="number-pad"
                  maxLength={3}
                  onChangeText={(text) => setFields((current) => ({ ...current, [key]: text }))}
                  selectTextOnFocus
                  style={styles.input}
                  value={fields[key]}
                />
                <Text style={styles.fieldLabel}>{label}</Text>
              </View>
            ))}
          </View>

          <View style={styles.actions}>
            <Pressable onPress={onClose} style={[styles.action, styles.cancel]}>
              <Text style={styles.cancelText}>취소</Text>
            </Pressable>
            <Pressable onPress={submit} style={[styles.action, styles.confirm]}>
              <Text style={styles.confirmText}>확인</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: '#111827', borderRadius: 18, padding: 20 },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginBottom: 18 },
  fieldRow: { flexDirection: 'row', justifyContent: 'center', gap: 14 },
  field: { alignItems: 'center' },
  input: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    minWidth: 86,
    borderBottomWidth: 2,
    borderBottomColor: '#27AE60',
    paddingVertical: 8,
  },
  fieldLabel: { color: '#9CA3AF', fontSize: 12, marginTop: 6 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 24 },
  action: { flex: 1, borderRadius: 12, alignItems: 'center', paddingVertical: 14 },
  cancel: { backgroundColor: '#1F2937' },
  cancelText: { color: '#D1D5DB', fontSize: 15, fontWeight: '700' },
  confirm: { backgroundColor: '#27AE60' },
  confirmText: { color: '#04140A', fontSize: 15, fontWeight: '800' },
});
