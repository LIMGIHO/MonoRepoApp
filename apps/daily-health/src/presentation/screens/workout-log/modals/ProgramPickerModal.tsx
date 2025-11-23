import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import type { WorkoutProgram } from '../../../../domain/entities/program';
import styles from '../styles';

type Props = {
  visible: boolean;
  programs: WorkoutProgram[];
  selectedProgramId: string | null;
  selectedDayId: string | null;
  onSelectProgram: (programId: string) => void;
  onSelectDay: (dayId: string) => void;
  onClose: () => void;
};

export const ProgramPickerModal: React.FC<Props> = ({
  visible,
  programs,
  selectedProgramId,
  selectedDayId,
  onSelectProgram,
  onSelectDay,
  onClose,
}) => {
  if (!visible) {
    return null;
  }
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.pickerOverlay}>
        <Pressable style={styles.pickerBackdrop} onPress={onClose} />
        <View style={styles.pickerCard}>
          <Text style={styles.pickerTitle}>운동 프로그램 선택</Text>
          {programs.length === 0 ? (
            <Text style={styles.pickerEmptyText}>등록된 프로그램이 없습니다.</Text>
          ) : (
            <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.pickerScrollContent}>
              {programs.map((program) => {
                const isSelected = selectedProgramId === program.id;
                const orderedDays = [...program.days].sort((a, b) => a.order - b.order);
                return (
                  <View key={program.id} style={[styles.pickerProgramItem, isSelected && styles.pickerProgramItemSelected]}>
                    <Pressable style={styles.pickerProgramHeader} onPress={() => onSelectProgram(program.id)}>
                      <View>
                        <Text style={styles.pickerProgramName}>{program.name}</Text>
                        <Text style={styles.pickerProgramMeta}>
                          {program.splitCount}분할 · {program.days.length}일
                        </Text>
                      </View>
                      {isSelected ? <Text style={styles.pickerProgramIndicator}>선택됨</Text> : null}
                    </Pressable>
                    {isSelected && orderedDays.length > 0 ? (
                      <View style={styles.pickerDayRow}>
                        {orderedDays.map((day) => (
                          <Pressable
                            key={day.id}
                            style={[styles.pickerDayChip, selectedDayId === day.id && styles.pickerDayChipSelected]}
                            onPress={() => onSelectDay(day.id)}
                          >
                            <Text
                              style={[
                                styles.pickerDayChipText,
                                selectedDayId === day.id && styles.pickerDayChipTextSelected,
                              ]}
                            >
                              {day.title}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </ScrollView>
          )}
          <Pressable style={styles.pickerCloseButton} onPress={onClose}>
            <Text style={styles.pickerCloseText}>닫기</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

export default ProgramPickerModal;
