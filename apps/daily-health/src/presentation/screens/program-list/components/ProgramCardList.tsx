import React from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import type { WorkoutProgram } from '../../../../domain/entities/program';
import { ProgramCard } from './ProgramCard';

interface ProgramCardListProps {
  programs: WorkoutProgram[];
  onOpenProgram: (program: WorkoutProgram) => void;
  onDuplicate: (program: WorkoutProgram) => void;
  onDelete: (programId: string) => void;
  onLog: (programId: string) => void;
  firstCardRef?: React.RefObject<View | null>;
}

export const ProgramCardList: React.FC<ProgramCardListProps> = ({
  programs,
  onOpenProgram,
  onDuplicate,
  onDelete,
  onLog,
  firstCardRef,
}) => (
  <FlatList
    data={programs}
    keyExtractor={(item) => item.id}
    contentContainerStyle={styles.listContent}
    renderItem={({ item, index }) => (
      <ProgramCard
        program={item}
        onPress={() => onOpenProgram(item)}
        onDuplicate={() => onDuplicate(item)}
        onDelete={item.isDefault ? undefined : () => onDelete(item.id)}
        onLog={() => onLog(item.id)}
        cardRef={index === 0 ? firstCardRef : undefined}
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
