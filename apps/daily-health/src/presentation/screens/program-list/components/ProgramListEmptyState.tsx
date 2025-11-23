import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

interface ProgramListEmptyStateProps {
  onCreate: () => void;
  canCreate: boolean;
}

export const ProgramListEmptyState: React.FC<ProgramListEmptyStateProps> = ({ onCreate, canCreate }) => (
  <View style={styles.emptyContainer}>
    <Text style={styles.emptyTitle}>아직 등록된 프로그램이 없어요</Text>
    <Text style={styles.emptySubtitle}>
      {canCreate ? '새 운동 프로그램을 만들어 루틴을 구성해보세요.' : '게스트 모드에서는 프로그램을 만들 수 없어요.'}
    </Text>
    <Pressable style={[styles.primaryButton, !canCreate && styles.primaryButtonDisabled]} onPress={onCreate} disabled={!canCreate}>
      <Text style={styles.primaryButtonText}>새 프로그램 만들기</Text>
    </Pressable>
    {!canCreate ? <Text style={styles.emptyDisabledText}>로그인하면 직접 프로그램을 만들 수 있어요.</Text> : null}
  </View>
);

const styles = StyleSheet.create({
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '600',
  },
  emptySubtitle: {
    color: '#94A3B8',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  primaryButton: {
    backgroundColor: '#27AE60',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryButtonDisabled: {
    backgroundColor: '#1F2937',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  emptyDisabledText: {
    color: '#9CA3AF',
    fontSize: 12,
    textAlign: 'center',
  },
});
