import React from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { WorkoutProgram } from '../../../../domain/entities/program';

interface LogPickerModalProps {
  visible: boolean;
  programs: WorkoutProgram[];
  onSelectProgram: (programId: string) => void;
  onRequestClose: () => void;
}

export const LogPickerModal: React.FC<LogPickerModalProps> = ({ visible, programs, onSelectProgram, onRequestClose }) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onRequestClose}>
    <View style={styles.modalBackdrop}>
      <View style={styles.modalContent}>
        <Text style={styles.modalTitle}>어떤 프로그램으로 기록할까요?</Text>
        <Text style={styles.modalSubtitle}>선택 후 분할·일자를 고를 수 있어요.</Text>
        <FlatList
          data={programs}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.modalList}
          renderItem={({ item }) => (
            <Pressable style={styles.modalProgramButton} onPress={() => onSelectProgram(item.id)}>
              <View>
                <Text style={styles.modalProgramName}>{item.name}</Text>
                <Text style={styles.modalProgramMeta}>
                  {item.splitCount}분할 · {item.days.length}일 구성
                </Text>
              </View>
              <Text style={styles.modalProgramAction}>선택</Text>
            </Pressable>
          )}
        />
        <Pressable style={styles.modalCloseButton} onPress={onRequestClose}>
          <Text style={styles.modalCloseText}>닫기</Text>
        </Pressable>
      </View>
    </View>
  </Modal>
);

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  modalContent: {
    backgroundColor: '#0B1220',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1F2937',
    maxHeight: '80%',
  },
  modalTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '700',
  },
  modalSubtitle: {
    color: '#94A3B8',
    marginTop: 6,
    marginBottom: 16,
    fontSize: 13,
  },
  modalList: {
    gap: 12,
  },
  modalProgramButton: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 14,
    backgroundColor: '#101825',
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  modalProgramName: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '600',
  },
  modalProgramMeta: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 2,
  },
  modalProgramAction: {
    color: '#34D399',
    fontWeight: '600',
    fontSize: 13,
  },
  modalCloseButton: {
    marginTop: 4,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: '#1F2937',
  },
  modalCloseText: {
    color: '#F3F4F6',
    fontWeight: '600',
  },
});
