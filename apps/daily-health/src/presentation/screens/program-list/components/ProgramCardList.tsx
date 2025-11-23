import React from 'react';
import { FlatList, StyleSheet } from 'react-native';

import type { WorkoutProgram } from '../../../../domain/entities/program';
import { ProgramCard } from './ProgramCard';

interface ProgramCardListProps {
  programs: WorkoutProgram[];
  onOpenProgram: (program: WorkoutProgram) => void;
  onDuplicate: (program: WorkoutProgram) => void;
  onDelete: (programId: string) => void;
  onLog: (programId: string) => void;
}

export const ProgramCardList: React.FC<ProgramCardListProps> = ({
  programs,
  onOpenProgram,
  onDuplicate,
  onDelete,
  onLog,
}) => (
  <FlatList
    data={programs}
    keyExtractor={(item) => item.id}
    contentContainerStyle={styles.listContent}
    renderItem={({ item }) => (
      <ProgramCard
        program={item}
        onPress={() => onOpenProgram(item)}
        onDuplicate={() => onDuplicate(item)}
        onDelete={item.name === '5x5 베이식 프로그램' ? undefined : () => onDelete(item.id)}
        onLog={() => onLog(item.id)}
      />
    )}
  />
);

const styles = StyleSheet.create({
  listContent: {
    paddingBottom: 24,
    gap: 16,
  },
});
