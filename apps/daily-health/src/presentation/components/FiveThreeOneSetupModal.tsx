import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import type { FiveThreeOneLift, FiveThreeOneProtocol, ProgramEquipmentSettings } from '../../domain/entities/program';
import {
  estimateFiveThreeOneTrainingMaxes,
  type FiveThreeOneSourceLift,
} from '../../domain/programProtocols/fiveThreeOne';

type Props = {
  visible: boolean;
  protocol?: FiveThreeOneProtocol | null;
  equipment: ProgramEquipmentSettings;
  onSave: (trainingMaxKg: Record<FiveThreeOneLift, number>, equipment: ProgramEquipmentSettings) => void;
  onClose: () => void;
};

const LIFTS: Array<{ id: FiveThreeOneLift; label: string }> = [
  { id: 'overhead-press', label: '오버헤드 프레스' },
  { id: 'deadlift', label: '데드리프트' },
  { id: 'bench-press', label: '벤치프레스' },
  { id: 'squat', label: '스쿼트' },
];

const SOURCE_LIFTS: Array<{ id: FiveThreeOneSourceLift; label: string }> = [
  { id: 'squat', label: '스쿼트' },
  { id: 'bench-press', label: '벤치프레스' },
  { id: 'deadlift', label: '데드리프트' },
];

const formatValue = (value: number | undefined) => (value && value > 0 ? String(value) : '');

export const FiveThreeOneSetupModal: React.FC<Props> = ({ visible, protocol, equipment, onSave, onClose }) => {
  const [values, setValues] = useState<Record<FiveThreeOneLift, string>>({
    squat: '',
    'bench-press': '',
    deadlift: '',
    'overhead-press': '',
  });
  const [sourceLift, setSourceLift] = useState<FiveThreeOneSourceLift>('squat');
  const [oneRepMaxKg, setOneRepMaxKg] = useState('');
  const [autoFillComplete, setAutoFillComplete] = useState(false);
  const [barbellWeightKg, setBarbellWeightKg] = useState('');
  const [minPlateWeightKg, setMinPlateWeightKg] = useState('');
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (!visible) return;
    setValues({
      squat: formatValue(protocol?.trainingMaxKg.squat),
      'bench-press': formatValue(protocol?.trainingMaxKg['bench-press']),
      deadlift: formatValue(protocol?.trainingMaxKg.deadlift),
      'overhead-press': formatValue(protocol?.trainingMaxKg['overhead-press']),
    });
    setAutoFillComplete(false);
    setBarbellWeightKg(formatValue(equipment.barbellWeight));
    setMinPlateWeightKg(formatValue(equipment.minPlateWeight));
  }, [equipment, protocol, visible]);

  const save = () => {
    const trainingMaxKg = Object.fromEntries(
      LIFTS.map(({ id }) => [id, Math.max(0, Number.parseFloat(values[id].replace(',', '.')) || 0)])
    ) as Record<FiveThreeOneLift, number>;
    if (Object.values(trainingMaxKg).some((value) => value <= 0)) {
      return;
    }
    const barbellWeight = Number.parseFloat(barbellWeightKg.replace(',', '.'));
    const minPlateWeight = Number.parseFloat(minPlateWeightKg.replace(',', '.'));
    if (!Number.isFinite(barbellWeight) || barbellWeight < 0 || !Number.isFinite(minPlateWeight) || minPlateWeight < 0.25) {
      return;
    }
    const nextEquipment: ProgramEquipmentSettings = {
      ...equipment,
      barbellWeight,
      minPlateWeight,
    };
    onSave(trainingMaxKg, nextEquipment);
  };

  const fillTrainingMaxes = () => {
    const estimated = estimateFiveThreeOneTrainingMaxes({
      sourceLift,
      oneRepMaxKg: Number.parseFloat(oneRepMaxKg.replace(',', '.')),
    });
    if (!estimated) {
      return;
    }
    setValues(
      Object.fromEntries(Object.entries(estimated).map(([lift, value]) => [lift, String(value)])) as Record<
        FiveThreeOneLift,
        string
      >
    );
    setAutoFillComplete(true);
  };

  const complete = LIFTS.every(({ id }) => (Number.parseFloat(values[id].replace(',', '.')) || 0) > 0);
  const hasValidOneRepMax = (Number.parseFloat(oneRepMaxKg.replace(',', '.')) || 0) > 0;
  const hasValidEquipment =
    Number.isFinite(Number.parseFloat(barbellWeightKg.replace(',', '.'))) &&
    Number.parseFloat(barbellWeightKg.replace(',', '.')) >= 0 &&
    Number.isFinite(Number.parseFloat(minPlateWeightKg.replace(',', '.'))) &&
    Number.parseFloat(minPlateWeightKg.replace(',', '.')) >= 0.25;
  const scrollToEquipmentInputs = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 120);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
          <Text style={styles.eyebrow}>Strength Cycle 설정</Text>
          <Text style={styles.title}>Training Max 입력</Text>
          <Text style={styles.copy}>TM을 직접 입력하거나, SBD 중 하나의 1RM으로 보수적인 시작값을 자동 채울 수 있어요.</Text>
          <View style={styles.autoFillCard}>
            <Text style={styles.autoFillTitle}>기준 1RM으로 자동 채우기</Text>
            <View style={styles.sourceLiftRow}>
              {SOURCE_LIFTS.map(({ id, label }) => (
                <Pressable
                  key={id}
                  onPress={() => {
                    setSourceLift(id);
                    setAutoFillComplete(false);
                  }}
                  style={[styles.sourceLiftButton, sourceLift === id && styles.sourceLiftButtonActive]}
                >
                  <Text style={[styles.sourceLiftText, sourceLift === id && styles.sourceLiftTextActive]}>{label}</Text>
                </Pressable>
              ))}
            </View>
            <View style={styles.oneRepMaxRow}>
              <TextInput
                value={oneRepMaxKg}
                onChangeText={(value) => {
                  setOneRepMaxKg(value);
                  setAutoFillComplete(false);
                }}
                keyboardType="decimal-pad"
                placeholder={`${SOURCE_LIFTS.find((lift) => lift.id === sourceLift)?.label} 1RM (kg)`}
                placeholderTextColor="#64748B"
                style={styles.oneRepMaxInput}
              />
              <Pressable
                style={[
                  styles.fillButton,
                  autoFillComplete && styles.fillButtonComplete,
                  !hasValidOneRepMax && styles.fillButtonDisabled,
                ]}
                disabled={!hasValidOneRepMax}
                onPress={fillTrainingMaxes}
              >
                <Text style={styles.fillButtonText}>{autoFillComplete ? '✓ TM 채움' : 'TM 자동 채우기'}</Text>
              </Pressable>
            </View>
            {autoFillComplete ? (
              <Text style={styles.autoFillSuccess}>✓ 4개 리프트 TM을 자동으로 채웠어요. 아래에서 확인·수정할 수 있어요.</Text>
            ) : null}
            <Text style={styles.autoFillNotice}>자동값은 시작점이니, 본인 기록에 맞게 수정하세요.</Text>
          </View>
          <View style={styles.inputs}>
            {LIFTS.map(({ id, label }) => (
              <View key={id} style={styles.inputRow}>
                <Text style={styles.inputLabel}>{label}</Text>
                <TextInput
                  value={values[id]}
                  onChangeText={(value) => setValues((current) => ({ ...current, [id]: value }))}
                  keyboardType="decimal-pad"
                  placeholder="kg"
                  placeholderTextColor="#64748B"
                  style={styles.input}
                />
              </View>
            ))}
          </View>
          <View style={styles.equipmentCard}>
            <Text style={styles.equipmentTitle}>장비 기준</Text>
            <Text style={styles.equipmentCopy}>아래 장비값으로 메인 세트와 보충 세트의 실제 세팅 중량을 계산합니다.</Text>
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>바벨 무게(kg)</Text>
              <TextInput
                value={barbellWeightKg}
                onChangeText={setBarbellWeightKg}
                keyboardType="decimal-pad"
                placeholder="20"
                placeholderTextColor="#64748B"
                style={styles.input}
                onFocus={scrollToEquipmentInputs}
              />
            </View>
            <View style={styles.inputRow}>
              <Text style={styles.inputLabel}>최소 원판 무게(kg)</Text>
              <TextInput
                value={minPlateWeightKg}
                onChangeText={setMinPlateWeightKg}
                keyboardType="decimal-pad"
                placeholder="1.25"
                placeholderTextColor="#64748B"
                style={styles.input}
                onFocus={scrollToEquipmentInputs}
              />
            </View>
          </View>
          {!complete ? <Text style={styles.notice}>네 리프트의 TM을 모두 입력해야 시작할 수 있어요.</Text> : null}
          <View style={styles.actions}>
            <Pressable style={styles.cancelButton} onPress={onClose}><Text style={styles.cancelText}>취소</Text></Pressable>
            <Pressable
              style={[styles.saveButton, (!complete || !hasValidEquipment) && styles.saveButtonDisabled]}
              disabled={!complete || !hasValidEquipment}
              onPress={save}
            >
              <Text style={styles.saveText}>TM 저장</Text>
            </Pressable>
          </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: 20 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.78)' },
  card: { maxHeight: '92%', backgroundColor: '#0B1424', borderRadius: 20, borderWidth: 1, borderColor: '#26364D' },
  content: { padding: 20, gap: 12 },
  eyebrow: { color: '#60A5FA', fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  title: { color: '#F8FAFC', fontSize: 22, fontWeight: '800' },
  copy: { color: '#CBD5E1', fontSize: 13, lineHeight: 20 },
  autoFillCard: { backgroundColor: '#10233D', borderWidth: 1, borderColor: '#1D4E89', borderRadius: 12, padding: 12, gap: 9 },
  autoFillTitle: { color: '#DBEAFE', fontSize: 13, fontWeight: '800' },
  sourceLiftRow: { flexDirection: 'row', gap: 6 },
  sourceLiftButton: { flex: 1, alignItems: 'center', borderWidth: 1, borderColor: '#334155', borderRadius: 8, paddingVertical: 8 },
  sourceLiftButtonActive: { backgroundColor: '#2563EB', borderColor: '#60A5FA' },
  sourceLiftText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  sourceLiftTextActive: { color: '#FFFFFF' },
  oneRepMaxRow: { flexDirection: 'row', gap: 8 },
  oneRepMaxInput: { flex: 1, backgroundColor: '#111F36', color: '#F8FAFC', borderRadius: 9, borderWidth: 1, borderColor: '#334155', paddingHorizontal: 10, paddingVertical: 9 },
  fillButton: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#1D4E89', borderRadius: 9, paddingHorizontal: 12 },
  fillButtonComplete: { backgroundColor: '#15803D' },
  fillButtonDisabled: { opacity: 0.45 },
  fillButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  autoFillSuccess: { color: '#86EFAC', fontSize: 12, fontWeight: '800', lineHeight: 17 },
  autoFillNotice: { color: '#BFDBFE', fontSize: 11, lineHeight: 16 },
  inputs: { gap: 8 },
  equipmentCard: { backgroundColor: '#10233D', borderWidth: 1, borderColor: '#1D4E89', borderRadius: 12, padding: 12, gap: 8 },
  equipmentTitle: { color: '#DBEAFE', fontSize: 13, fontWeight: '800' },
  equipmentCopy: { color: '#BFDBFE', fontSize: 11, lineHeight: 16 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inputLabel: { flex: 1, color: '#E2E8F0', fontSize: 14, fontWeight: '700' },
  input: { width: 88, backgroundColor: '#111F36', color: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#334155', paddingHorizontal: 12, paddingVertical: 10, textAlign: 'right' },
  notice: { color: '#FCD34D', fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelButton: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: '#1E293B' },
  cancelText: { color: '#E2E8F0', fontWeight: '800' },
  saveButton: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: '#2563EB' },
  saveButtonDisabled: { opacity: 0.45 },
  saveText: { color: '#FFFFFF', fontWeight: '800' },
});
