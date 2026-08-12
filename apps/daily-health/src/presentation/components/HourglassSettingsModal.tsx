import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { ALARM_DURATION_OPTIONS } from '../../domain/hourglass/alarmSettings';

type Props = {
  visible: boolean;
  faceFlipEnabled: boolean;
  verticalInversionEnabled: boolean;
  soundDurationMs: number;
  vibrationDurationMs: number;
  onChangeFaceFlip: (value: boolean) => void;
  onChangeVerticalInversion: (value: boolean) => void;
  onChangeSoundDuration: (value: number) => void;
  onChangeVibrationDuration: (value: number) => void;
  onClose: () => void;
};

const durationLabel = (durationMs: number): string =>
  durationMs === 0 ? '끄기' : `${durationMs / 1_000}초`;

const DurationRow: React.FC<{
  label: string;
  hint: string;
  value: number;
  onChange: (value: number) => void;
}> = ({ label, hint, value, onChange }) => (
  <View style={styles.durationBlock}>
    <Text style={styles.label}>{label}</Text>
    <Text style={styles.hint}>{hint}</Text>
    <View style={styles.chipRow}>
      {ALARM_DURATION_OPTIONS.map((option) => (
        <Pressable
          key={option}
          accessibilityLabel={`${label} ${durationLabel(option)}`}
          accessibilityState={{ selected: value === option }}
          onPress={() => onChange(option)}
          style={[styles.chip, value === option && styles.chipSelected]}
        >
          <Text style={[styles.chipText, value === option && styles.chipTextSelected]}>
            {durationLabel(option)}
          </Text>
        </Pressable>
      ))}
    </View>
  </View>
);

export const HourglassSettingsModal: React.FC<Props> = ({
  visible,
  faceFlipEnabled,
  verticalInversionEnabled,
  soundDurationMs,
  vibrationDurationMs,
  onChangeFaceFlip,
  onChangeVerticalInversion,
  onChangeSoundDuration,
  onChangeVibrationDuration,
  onClose,
}) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <Pressable accessibilityLabel="설정 닫기" onPress={onClose} style={styles.backdrop}>
      {/* 시트 안쪽 탭이 배경까지 전달돼 팝업이 닫히지 않도록 막는다. */}
      <Pressable onPress={() => undefined} style={styles.sheet}>
        <ScrollView showsVerticalScrollIndicator={false}>
          <Text style={styles.title}>모래시계 설정</Text>

          <Text style={styles.sectionTitle}>뒤집기</Text>
          <View style={styles.row}>
            <View style={styles.labelGroup}>
              <Text style={styles.label}>앞뒤 뒤집기</Text>
              <Text style={styles.hint}>화면을 아래로 엎으면 새 알람을 시작해요.</Text>
            </View>
            <Switch value={faceFlipEnabled} onValueChange={onChangeFaceFlip} />
          </View>

          <View style={styles.row}>
            <View style={styles.labelGroup}>
              <Text style={styles.label}>상하 반전</Text>
              <Text style={styles.hint}>위아래를 뒤집거나, 바닥에 둔 채 반 바퀴 돌리면 시작해요.</Text>
            </View>
            <Switch value={verticalInversionEnabled} onValueChange={onChangeVerticalInversion} />
          </View>

          <Text style={styles.sectionTitle}>완료 알림</Text>
          <DurationRow
            label="소리 시간"
            hint="완료 소리를 이 시간 동안 반복해요."
            value={soundDurationMs}
            onChange={onChangeSoundDuration}
          />
          <DurationRow
            label="진동 시간"
            hint="완료 진동을 이 시간 동안 반복해요."
            value={vibrationDurationMs}
            onChange={onChangeVibrationDuration}
          />

          <Pressable onPress={onClose} style={styles.closeButton}>
            <Text style={styles.closeButtonText}>닫기</Text>
          </Pressable>
        </ScrollView>
      </Pressable>
    </Pressable>
  </Modal>
);

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  sheet: { backgroundColor: '#111827', borderRadius: 18, padding: 20, maxHeight: '85%' },
  title: { color: '#FFFFFF', fontSize: 18, fontWeight: '700', marginBottom: 8 },
  sectionTitle: { color: '#6EE7A8', fontSize: 12, fontWeight: '700', marginTop: 12, marginBottom: 4 },
  durationBlock: { paddingVertical: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  chip: { borderWidth: 1, borderColor: '#374151', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipSelected: { backgroundColor: '#27AE60', borderColor: '#27AE60' },
  chipText: { color: '#D1D5DB', fontSize: 13, fontWeight: '600' },
  chipTextSelected: { color: '#04140A' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, gap: 12 },
  labelGroup: { flex: 1 },
  label: { color: '#F3FFF8', fontSize: 15, fontWeight: '600' },
  hint: { color: '#9CA3AF', fontSize: 12, marginTop: 2 },
  closeButton: { marginTop: 18, borderRadius: 12, backgroundColor: '#1F2937', alignItems: 'center', paddingVertical: 12 },
  closeButtonText: { color: '#D1D5DB', fontSize: 15, fontWeight: '600' },
});
