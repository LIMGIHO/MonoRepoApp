import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface ProgramListHeaderProps {
  onCloneBackup: () => void;
  onCreate: () => void;
  isGuest: boolean;
}

export const ProgramListHeader: React.FC<ProgramListHeaderProps> = ({ onCloneBackup, onCreate, isGuest }) => (
  <View style={styles.listHeader}>
    <Text style={styles.listTitle}>내 프로그램</Text>
    <View style={styles.listHeaderActions}>
      {/* <Pressable style={styles.ghostButton} onPress={onCloneBackup}>
        <Text style={styles.ghostButtonText}>백업 불러오기</Text>
      </Pressable> */}
      <Pressable style={[styles.ghostButton, isGuest && styles.ghostButtonDisabled]} onPress={onCreate} disabled={isGuest}>
        <Text style={styles.ghostButtonText}>＋ 새 프로그램</Text>
      </Pressable>
    </View>
  </View>
);

const styles = StyleSheet.create({
  listHeader: {
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listTitle: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
  },
  listHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-end',
  },
  ghostButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#111C30',
    borderWidth: 1,
    borderColor: '#1E2F4E',
  },
  ghostButtonDisabled: {
    opacity: 0.3,
  },
  ghostButtonText: {
    color: '#7DD3FC',
    fontSize: 13,
    fontWeight: '600',
  },
});
