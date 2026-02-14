import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { WorkoutProgram } from '../../../../domain/entities/program';

type ActionVariant = 'default' | 'danger' | 'success';

interface ProgramCardProps {
  program: WorkoutProgram;
  onPress: () => void;
  onDuplicate: () => void;
  onDelete?: () => void;
  onLog: () => void;
  cardRef?: React.RefObject<View | null>;
}

export const ProgramCard: React.FC<ProgramCardProps> = ({ program, onPress, onDuplicate, onDelete, onLog, cardRef }) => {
  const updatedText = useMemo(() => new Date(program.updatedAt).toLocaleDateString(), [program.updatedAt]);
  const actions = useMemo(
    () =>
      [
        { key: 'duplicate', label: '복사', variant: 'default', onPress: onDuplicate },
        onDelete ? { key: 'delete', label: '삭제', variant: 'danger', onPress: onDelete } : null,
        { key: 'log', label: '기록', variant: 'success', onPress: onLog },
      ].filter((action): action is ActionConfig => Boolean(action)),
    [onDelete, onDuplicate, onLog]
  );

  return (
    <Pressable style={styles.programCard} onPress={onPress} ref={cardRef as React.Ref<View>} collapsable={false}>
      <View style={styles.programCardHeader}>
        <View style={styles.programTitle}>
          <Text style={styles.programName}>{program.name}</Text>
          <Text style={styles.programMeta}>{formatSplit(program)}</Text>
        </View>
        <View style={styles.actionGroup}>
          {actions.map((action) => (
            <Pressable
              key={action.key}
              style={[styles.actionChip, styles[action.variant]]}
              onPress={(event) => {
                event.stopPropagation?.();
                action.onPress();
              }}
            >
              <Text style={[styles.actionText, { color: actionTextColors[action.variant] }]}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <Text style={styles.programMeta}>
        {program.days.length}일 구성 · 최근 수정 {updatedText}
      </Text>
    </Pressable>
  );
};

type ActionConfig = {
  key: string;
  label: string;
  variant: ActionVariant;
  onPress: () => void;
};

const formatSplit = (program: WorkoutProgram): string => `${program.splitCount}분할`;

const actionTextColors: Record<ActionVariant, string> = {
  default: '#7DD3FC',
  danger: '#F87171',
  success: '#6EE7B7',
};

const styles = StyleSheet.create({
  programCard: {
    backgroundColor: '#101825',
    padding: 12,
    borderRadius: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: '#192439',
  },
  programCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  programTitle: {
    flexShrink: 1,
    flexBasis: '55%',
  },
  programName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    flexShrink: 1,
  },
  programMeta: {
    color: '#9CA3AF',
    fontSize: 12.5,
  },
  actionGroup: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    flexShrink: 0,
  },
  actionChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  actionText: {
    fontSize: 11,
    fontWeight: '600',
  },
  default: {
    borderColor: '#1D2B3F',
    backgroundColor: '#111C30',
  },
  danger: {
    borderColor: '#4C1D1D',
    backgroundColor: '#220909',
  },
  success: {
    borderColor: '#10B981',
    backgroundColor: '#042F1A',
  },
});
