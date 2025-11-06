import React, { useCallback, useMemo } from 'react';
import { FlatList, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useAuthContext } from '../../application/contexts/AuthContext';
import { useProgramContext } from '../../application/contexts/ProgramContext';
import type { WorkoutProgram } from '../../domain/entities/program';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Programs'>;

const formatSplit = (program: WorkoutProgram): string => `${program.splitCount}분할`;

const ProgramListEmpty = ({ onCreate }: { onCreate: () => void }) => (
  <View style={styles.emptyContainer}>
    <Text style={styles.emptyTitle}>아직 등록된 프로그램이 없어요</Text>
    <Text style={styles.emptySubtitle}>새 운동 프로그램을 만들어 루틴을 구성해보세요.</Text>
    <Pressable style={styles.primaryButton} onPress={onCreate}>
      <Text style={styles.primaryButtonText}>새 프로그램 만들기</Text>
    </Pressable>
  </View>
);

export const ProgramListScreen: React.FC<Props> = ({ navigation }) => {
  const { programs, removeProgram } = useProgramContext();
  const { user, signOut } = useAuthContext();

  const sortedPrograms = useMemo(
    () => [...programs].sort((a, b) => b.updatedAt - a.updatedAt),
    [programs]
  );

  const handleCreate = useCallback(() => {
    navigation.navigate('ProgramEditor', {});
  }, [navigation]);

  const handleOpenProgram = useCallback(
    (programId: string) => {
      navigation.navigate('ProgramEditor', { programId });
    },
    [navigation]
  );

  const handleRemove = useCallback(
    (programId: string) => {
      removeProgram(programId);
    },
    [removeProgram]
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>
            {user?.name ? `${user.name}님의` : '나의'} 데일리 루틴
          </Text>
          <Text style={styles.subGreeting}>운동 프로그램을 만들고, 분할별로 세부 루틴을 구성하세요.</Text>
        </View>
        <Pressable style={styles.secondaryButton} onPress={signOut}>
          <Text style={styles.secondaryButtonText}>로그아웃</Text>
        </Pressable>
      </View>

      {sortedPrograms.length === 0 ? (
        <ProgramListEmpty onCreate={handleCreate} />
      ) : (
        <>
          <Pressable style={[styles.primaryButton, styles.createButton]} onPress={handleCreate}>
            <Text style={styles.primaryButtonText}>새 프로그램 만들기</Text>
          </Pressable>
          <FlatList
            data={sortedPrograms}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => (
                  <Pressable style={styles.programCard} onPress={() => handleOpenProgram(item.id)}>
                    <View style={styles.programCardHeader}>
                      <Text style={styles.programName}>{item.name}</Text>
                      <Pressable
                        style={styles.deleteButton}
                        onPress={(event) => {
                          event.stopPropagation?.();
                          handleRemove(item.id);
                        }}
                      >
                        <Text style={styles.deleteButtonText}>삭제</Text>
                      </Pressable>
                    </View>
                <Text style={styles.programMeta}>{formatSplit(item)}</Text>
                <Text style={styles.programMeta}>
                  {item.days.length}일 구성 · 최근 수정 {new Date(item.updatedAt).toLocaleDateString()}
                </Text>
              </Pressable>
            )}
          />
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050607',
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  header: {
    marginBottom: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  greeting: {
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subGreeting: {
    marginTop: 4,
    color: '#8F9BB3',
    fontSize: 14,
  },
  primaryButton: {
    backgroundColor: '#27AE60',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  secondaryButton: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1F2937',
  },
  secondaryButtonText: {
    color: '#E5E7EB',
    fontSize: 13,
  },
  createButton: {
    marginBottom: 16,
  },
  listContent: {
    paddingBottom: 24,
    gap: 16,
  },
  programCard: {
    backgroundColor: '#101825',
    padding: 18,
    borderRadius: 16,
    gap: 8,
  },
  programCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  programName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    flexShrink: 1,
  },
  deleteButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1F2937',
  },
  deleteButtonText: {
    color: '#F87171',
    fontSize: 12,
    fontWeight: '500',
  },
  programMeta: {
    color: '#9CA3AF',
    fontSize: 13,
  },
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
});
