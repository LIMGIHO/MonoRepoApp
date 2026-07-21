import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ExerciseCardMenuAction } from './exerciseCardMenu';
import { getExerciseCardDescription } from './exerciseCardDescription';

type ExerciseCardActionSheetProps = {
  visible: boolean;
  exerciseName: string;
  description?: string | null;
  actions: ExerciseCardMenuAction[];
  onAction: (actionId: ExerciseCardMenuAction['id']) => void;
  onClose: () => void;
};

export const ExerciseCardActionSheet: React.FC<ExerciseCardActionSheetProps> = ({
  visible,
  exerciseName,
  description: rawDescription,
  actions,
  onAction,
  onClose,
}) => {
  const description = getExerciseCardDescription(rawDescription);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View>
              <Text style={styles.eyebrow}>운동 옵션</Text>
              <Text style={styles.title} numberOfLines={1}>{exerciseName}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="운동 옵션 닫기"
              hitSlop={8}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Text style={styles.closeButtonText}>X</Text>
            </Pressable>
          </View>
          {description ? (
            <View style={styles.descriptionBox}>
              <Text style={styles.descriptionLabel}>운동 설명</Text>
              <Text style={styles.descriptionText} numberOfLines={3}>{description}</Text>
            </View>
          ) : null}
          <View style={styles.actionList}>
            {actions.map((action) => {
              const destructive = action.id === 'remove';
              return (
                <Pressable
                  key={action.id}
                  accessibilityRole="button"
                  onPress={() => onAction(action.id)}
                  style={[styles.actionButton, destructive && styles.actionButtonDestructive]}
                >
                  <Text style={[styles.actionLabel, destructive && styles.actionLabelDestructive]}>{action.label}</Text>
                  <Text style={[styles.actionArrow, destructive && styles.actionArrowDestructive]}>&gt;</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(2, 6, 23, 0.78)',
  },
  sheet: {
    backgroundColor: '#0B1220',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#26364D',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 28,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155',
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 16,
  },
  eyebrow: {
    color: '#60A5FA',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  title: {
    color: '#F8FAFC',
    fontSize: 20,
    fontWeight: '800',
    marginTop: 3,
    maxWidth: 280,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#26364D',
  },
  closeButtonText: {
    color: '#CBD5E1',
    fontSize: 25,
    fontWeight: '300',
    lineHeight: 28,
  },
  descriptionBox: {
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#26364D',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
  },
  descriptionLabel: {
    color: '#60A5FA',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  descriptionText: {
    color: '#CBD5E1',
    fontSize: 13,
    lineHeight: 19,
  },
  actionList: {
    gap: 8,
  },
  actionButton: {
    minHeight: 54,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#111C31',
    borderWidth: 1,
    borderColor: '#26364D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionButtonDestructive: {
    backgroundColor: '#271315',
    borderColor: '#5F2228',
  },
  actionLabel: {
    color: '#DBEAFE',
    fontSize: 15,
    fontWeight: '700',
  },
  actionLabelDestructive: {
    color: '#FCA5A5',
  },
  actionArrow: {
    color: '#60A5FA',
    fontSize: 26,
    lineHeight: 28,
  },
  actionArrowDestructive: {
    color: '#F87171',
  },
});
