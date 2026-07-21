import React, { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';

import type { WorkoutSessionLog } from '../../../../domain/entities/workoutLog';
import { addDaysToDateKey } from '../../../../domain/sessionDate';
import { formatDisplayDate } from '../utils/helpers';
import styles from '../styles';

type Props = {
  session: WorkoutSessionLog | null;
  onConfirm: (dateKey: string) => void;
  onDismiss: () => void;
};

const SHIFTS: { label: string; days: number }[] = [
  { label: '-7일', days: -7 },
  { label: '-1일', days: -1 },
  { label: '+1일', days: 1 },
  { label: '+7일', days: 7 },
];

export const ChangeSessionDateModal: React.FC<Props> = ({ session, onConfirm, onDismiss }) => {
  const [draftDate, setDraftDate] = useState(session?.date ?? '');

  useEffect(() => {
    setDraftDate(session?.date ?? '');
  }, [session?.id, session?.date]);

  if (!session) {
    return null;
  }

  const changed = draftDate !== session.date;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onDismiss}>
      <View style={styles.setModalOverlay}>
        <Pressable style={styles.setModalBackdrop} onPress={onDismiss} />
        <View style={styles.setModalCard}>
          <View style={styles.setModalHeader}>
            <View>
              <Text style={styles.setModalEyebrow}>운동 날짜 변경</Text>
              <Text style={styles.setModalTitle}>{formatDisplayDate(draftDate)}</Text>
            </View>
          </View>
          <Text style={styles.setModalSubtitle}>
            {changed
              ? `${formatDisplayDate(session.date)} → ${formatDisplayDate(draftDate)}`
              : '옮길 날짜를 골라주세요. 시작·종료 시각도 같이 옮겨져요.'}
          </Text>
          <View style={styles.setModalControls}>
            {SHIFTS.map((shift) => (
              <Pressable
                key={shift.label}
                style={styles.setModalButton}
                onPress={() => setDraftDate((current) => addDaysToDateKey(current, shift.days))}
              >
                <Text style={styles.setModalButtonText}>{shift.label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.setModalActionRow}>
            <Pressable style={[styles.setModalActionButton, styles.setModalResetButton]} onPress={onDismiss}>
              <Text style={styles.setModalActionText}>취소</Text>
            </Pressable>
            <Pressable
              style={[styles.setModalActionButton, styles.setModalCloseButton]}
              onPress={() => (changed ? onConfirm(draftDate) : onDismiss())}
            >
              <Text style={styles.setModalActionText}>{changed ? '옮기기' : '닫기'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

export default ChangeSessionDateModal;
