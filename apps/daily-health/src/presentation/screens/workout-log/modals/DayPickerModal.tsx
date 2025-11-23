import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import type { ProgramDay } from '../../../../domain/entities/program';
import styles from '../styles';

type Props = {
  visible: boolean;
  programName: string;
  days: ProgramDay[];
  selectedDayId: string | null;
  onSelect: (dayId: string) => void;
  onClose: () => void;
};

export const DayPickerModal: React.FC<Props> = ({ visible, programName, days, selectedDayId, onSelect, onClose }) => {
  if (!visible) {
    return null;
  }
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.pickerOverlay}>
        <Pressable style={styles.pickerBackdrop} onPress={onClose} />
        <View style={styles.dayPickerCard}>
          <Text style={styles.dayPickerTitle}>분할 선택</Text>
          <Text style={styles.dayPickerSubtitle}>{programName}에서 전환할 분할을 선택하세요.</Text>
          <ScrollView style={styles.dayPickerScroll} contentContainerStyle={styles.dayPickerScrollContent}>
            {days.map((day) => {
              const isActive = selectedDayId === day.id;
              return (
                <Pressable
                  key={day.id}
                  style={[styles.dayPickerRow, isActive && styles.dayPickerRowSelected]}
                  onPress={() => onSelect(day.id)}
                >
                  <View>
                    <Text style={styles.dayPickerDayTitle}>{`Day ${day.order + 1}`}</Text>
                    <Text style={styles.dayPickerDaySubtitle}>{day.title}</Text>
                  </View>
                  {isActive ? <Text style={styles.dayPickerBadge}>선택됨</Text> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <Pressable style={styles.pickerCloseButton} onPress={onClose}>
            <Text style={styles.pickerCloseText}>닫기</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

export default DayPickerModal;
