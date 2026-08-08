import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { StrongLiftsFiveByFiveLift, StrongLiftsFiveByFiveProtocol } from '../../domain/entities/program';
import {
  estimateStrongLiftsStartingWeight,
  estimateStrongLiftsStartingWeightsFromOneRepMax,
  type StrongLiftsSourceLift,
} from '../../domain/programProtocols/strongLiftsFiveByFive';

type Props = {
  visible: boolean;
  protocol?: StrongLiftsFiveByFiveProtocol | null;
  onSave: (startingWeightsKg: Record<StrongLiftsFiveByFiveLift, number>) => void;
  onClose: () => void;
};

const LIFTS: Array<{ id: StrongLiftsFiveByFiveLift; label: string }> = [
  { id: 'squat', label: '스쿼트' },
  { id: 'bench-press', label: '벤치프레스' },
  { id: 'barbell-row', label: '바벨로우' },
  { id: 'overhead-press', label: '오버헤드 프레스' },
  { id: 'deadlift', label: '데드리프트' },
];

const SOURCE_LIFTS: Array<{ id: StrongLiftsSourceLift; label: string }> = [
  { id: 'squat', label: '스쿼트' },
  { id: 'bench-press', label: '벤치프레스' },
  { id: 'deadlift', label: '데드리프트' },
];

const emptyValues = (): Record<StrongLiftsFiveByFiveLift, string> => ({
  squat: '',
  'bench-press': '',
  'barbell-row': '',
  'overhead-press': '',
  deadlift: '',
});

const parseKg = (value: string): number => Math.max(0, Number.parseFloat(value.replace(',', '.')) || 0);
const formatKg = (value: number): string => (Number.isInteger(value) ? String(value) : value.toFixed(1));

export const StrongLiftsSetupModal: React.FC<Props> = ({ visible, protocol, onSave, onClose }) => {
  const [oneRepMaxes, setOneRepMaxes] = useState<Record<StrongLiftsFiveByFiveLift, string>>(emptyValues);
  const [startingWeights, setStartingWeights] = useState<Record<StrongLiftsFiveByFiveLift, string>>(emptyValues);
  const [sourceLift, setSourceLift] = useState<StrongLiftsSourceLift>('squat');
  const [sourceOneRepMaxKg, setSourceOneRepMaxKg] = useState('');
  const [autoFillComplete, setAutoFillComplete] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setOneRepMaxes(emptyValues());
    setSourceOneRepMaxKg('');
    setAutoFillComplete(false);
    setStartingWeights(
      Object.fromEntries(
        LIFTS.map(({ id }) => [id, protocol?.startingWeightsKg[id] ? formatKg(protocol.startingWeightsKg[id]) : '']),
      ) as Record<StrongLiftsFiveByFiveLift, string>,
    );
  }, [protocol, visible]);

  const updateOneRepMax = (id: StrongLiftsFiveByFiveLift, value: string) => {
    setOneRepMaxes((current) => ({ ...current, [id]: value }));
    const oneRepMax = parseKg(value);
    if (oneRepMax > 0) {
      setStartingWeights((current) => ({ ...current, [id]: formatKg(estimateStrongLiftsStartingWeight(oneRepMax)) }));
    }
  };

  const fillStartingWeights = () => {
    const estimated = estimateStrongLiftsStartingWeightsFromOneRepMax({
      sourceLift,
      oneRepMaxKg: parseKg(sourceOneRepMaxKg),
    });
    if (!estimated) return;
    setOneRepMaxes({ ...emptyValues(), [sourceLift]: sourceOneRepMaxKg });
    setStartingWeights(
      Object.fromEntries(LIFTS.map(({ id }) => [id, formatKg(estimated[id])])) as Record<StrongLiftsFiveByFiveLift, string>,
    );
    setAutoFillComplete(true);
  };

  const complete = LIFTS.every(({ id }) => parseKg(startingWeights[id]) > 0);
  const hasValidSourceOneRepMax = parseKg(sourceOneRepMaxKg) > 0;

  const save = () => {
    if (!complete) return;
    onSave(
      Object.fromEntries(LIFTS.map(({ id }) => [id, parseKg(startingWeights[id])])) as Record<
        StrongLiftsFiveByFiveLift,
        number
      >,
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <Text style={styles.eyebrow}>StrongLifts 5×5 설정</Text>
          <Text style={styles.title}>1RM으로 시작 중량 채우기</Text>
          <Text style={styles.copy}>SBD 중 하나의 1RM을 기준으로 다섯 운동의 첫 세션 중량을 약 10RM(1RM의 75%) 수준으로 자동 계산해요. 아래 시작 중량은 직접 수정할 수 있어요.</Text>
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
            <View style={styles.autoFillInputRow}>
              <TextInput
                value={sourceOneRepMaxKg}
                onChangeText={(value) => {
                  setSourceOneRepMaxKg(value);
                  setAutoFillComplete(false);
                }}
                keyboardType="decimal-pad"
                placeholder={`${SOURCE_LIFTS.find((lift) => lift.id === sourceLift)?.label} 1RM (kg)`}
                placeholderTextColor="#64748B"
                style={styles.sourceOneRepMaxInput}
              />
              <Pressable
                style={[styles.fillButton, autoFillComplete && styles.fillButtonComplete, !hasValidSourceOneRepMax && styles.fillButtonDisabled]}
                disabled={!hasValidSourceOneRepMax}
                onPress={fillStartingWeights}
              >
                <Text style={styles.fillButtonText}>{autoFillComplete ? '✓ 시작 중량 채움' : '시작 중량 자동 채우기'}</Text>
              </Pressable>
            </View>
            {autoFillComplete ? <Text style={styles.autoFillSuccess}>✓ 다섯 운동의 시작 중량을 채웠어요. 아래에서 확인·수정할 수 있어요.</Text> : null}
          </View>
          <View style={styles.tableHeader}>
            <Text style={[styles.label, styles.exerciseLabel]}>운동</Text>
            <Text style={styles.columnLabel}>1RM</Text>
            <Text style={styles.columnLabel}>시작</Text>
          </View>
          <View style={styles.inputs}>
            {LIFTS.map(({ id, label }) => (
              <View key={id} style={styles.row}>
                <Text style={[styles.label, styles.exerciseLabel]}>{label}</Text>
                <TextInput
                  value={oneRepMaxes[id]}
                  onChangeText={(value) => updateOneRepMax(id, value)}
                  keyboardType="decimal-pad"
                  placeholder="1RM"
                  placeholderTextColor="#64748B"
                  style={styles.input}
                />
                <TextInput
                  value={startingWeights[id]}
                  onChangeText={(value) => setStartingWeights((current) => ({ ...current, [id]: value }))}
                  keyboardType="decimal-pad"
                  placeholder="kg"
                  placeholderTextColor="#64748B"
                  style={styles.input}
                />
              </View>
            ))}
          </View>
          {!complete ? <Text style={styles.notice}>다섯 운동의 시작 중량을 모두 채워야 운동을 시작할 수 있어요.</Text> : null}
          <View style={styles.actions}>
            <Pressable style={styles.cancelButton} onPress={onClose}><Text style={styles.cancelText}>나중에</Text></Pressable>
            <Pressable style={[styles.saveButton, !complete && styles.saveButtonDisabled]} disabled={!complete} onPress={save}>
              <Text style={styles.saveText}>시작 중량 저장</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', padding: 20 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.78)' },
  card: { backgroundColor: '#0B1424', borderRadius: 20, padding: 20, gap: 12, borderWidth: 1, borderColor: '#26364D' },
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
  autoFillInputRow: { flexDirection: 'row', gap: 8 },
  sourceOneRepMaxInput: { flex: 1, backgroundColor: '#111F36', color: '#F8FAFC', borderRadius: 9, borderWidth: 1, borderColor: '#334155', paddingHorizontal: 10, paddingVertical: 9 },
  fillButton: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#1D4E89', borderRadius: 9, paddingHorizontal: 12 },
  fillButtonComplete: { backgroundColor: '#15803D' },
  fillButtonDisabled: { opacity: 0.45 },
  fillButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  autoFillSuccess: { color: '#86EFAC', fontSize: 12, fontWeight: '800', lineHeight: 17 },
  tableHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  inputs: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { color: '#E2E8F0', fontSize: 12, fontWeight: '700' },
  exerciseLabel: { flex: 1.35 },
  columnLabel: { width: 72, color: '#94A3B8', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  input: { width: 72, backgroundColor: '#111F36', color: '#F8FAFC', borderRadius: 9, borderWidth: 1, borderColor: '#334155', paddingHorizontal: 8, paddingVertical: 9, textAlign: 'right' },
  notice: { color: '#FCD34D', fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  cancelButton: { flex: 1, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: '#1E293B' },
  cancelText: { color: '#E2E8F0', fontWeight: '800' },
  saveButton: { flex: 1.4, alignItems: 'center', paddingVertical: 12, borderRadius: 12, backgroundColor: '#2563EB' },
  saveButtonDisabled: { opacity: 0.45 },
  saveText: { color: '#FFFFFF', fontWeight: '800' },
});
