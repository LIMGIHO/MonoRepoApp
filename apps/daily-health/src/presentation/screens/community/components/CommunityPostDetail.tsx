import React from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CommunityPost } from '../../../../domain/entities/community';
import { useProgramContext } from '../../../../application/contexts/ProgramContext';
import { Ionicons } from '@expo/vector-icons';

type Props = {
  post: CommunityPost;
  visible: boolean;
  onClose: () => void;
  onImport: (postId: string) => void;
  onLike: (postId: string) => void;
  importDisabled?: boolean;
};

export const CommunityPostDetail: React.FC<Props> = ({ post, visible, onClose, onImport, onLike, importDisabled }) => {
  const { programs } = useProgramContext();
  const alreadyHaveProgram = programs.some(
    (p) =>
      (post.programName && p.name.trim() === post.programName.trim()) ||
      (post.program && p.name.trim() === post.program.name.trim()) ||
      (post.program && p.id === post.program.id)
  );
  const typeLabel = post.type === 'workout' ? '운동 게시' : '질문/요청';
  const difficultyLabel =
    post.difficulty === 'advanced' ? '고급' : post.difficulty === 'intermediate' ? '중급' : '초급';

  const handleImport = () => {
    if (!post.program || importDisabled || alreadyHaveProgram) {
      return;
    }
    onImport(post.id);
    Alert.alert('프로그램 가져오기', '내 프로그램 목록에 추가되었습니다.');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <ScrollView>
            <View style={styles.typeBadgeRow}>
              <View
                style={[
                  styles.typeBadge,
                  post.type === 'workout' ? styles.typeBadgeWorkout : styles.typeBadgeQuestion,
                ]}
              >
                <Text
                  style={[
                    styles.typeBadgeText,
                    post.type === 'question' && styles.typeBadgeTextQuestion,
                  ]}
                >
                  {typeLabel}
                </Text>
              </View>
            </View>
            <Text style={styles.title}>{post.title}</Text>
            <Text style={styles.meta}>{post.author.name} · {new Date(post.createdAt).toLocaleDateString()}</Text>
            <Text style={styles.content}>{post.content}</Text>
            <View style={styles.sectionRow}>
              <Text style={styles.sectionValue}>난이도 {difficultyLabel}</Text>
            </View>
            {post.programName && post.type === 'workout' ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>프로그램</Text>
                <Text style={styles.sectionValue}>{post.programName}</Text>
              </View>
            ) : null}
            <View style={styles.sectionRow}>
              <Text style={styles.sectionValue}>좋아요 {post.likes}</Text>
              {post.type === 'workout' ? (
                <Text style={styles.sectionValue}>다운로드 {post.downloads ?? 0}</Text>
              ) : null}
            </View>
          </ScrollView>
          <View style={styles.actions}>
            <Pressable style={[styles.actionButton, styles.secondary]} onPress={onClose}>
              <Text style={styles.actionText}>닫기</Text>
            </Pressable>
            <Pressable style={[styles.actionButton, styles.secondary]} onPress={() => onLike(post.id)}>
              <Ionicons
                name={post.isLikedByCurrentUser ? "heart" : "heart-outline"}
                size={16}
                color={post.isLikedByCurrentUser ? "#EF4444" : "#F8FAFC"}
              />
              <Text style={[styles.actionText, post.isLikedByCurrentUser && { color: "#EF4444" }]}>좋아요</Text>
            </Pressable>
            {post.type === 'workout' ? (
              <Pressable
                style={[styles.actionButton, (importDisabled || alreadyHaveProgram || !post.program) && styles.actionDisabled]}
                onPress={handleImport}
                disabled={importDisabled || alreadyHaveProgram || !post.program}
              >
                <Text style={styles.actionText}>{alreadyHaveProgram ? '이미 보유' : '가져오기'}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    backgroundColor: '#0B1220',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  title: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
  },
  meta: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 12,
  },
  content: {
    color: '#E5E7EB',
    fontSize: 15,
    lineHeight: 22,
    marginBottom: 16,
  },
  typeBadgeRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  typeBadgeWorkout: {
    backgroundColor: 'rgba(59,130,246,0.12)',
    borderColor: '#2563EB',
  },
  typeBadgeQuestion: {
    backgroundColor: 'rgba(234,179,8,0.12)',
    borderColor: '#F59E0B',
  },
  typeBadgeText: {
    color: '#BFDBFE',
    fontSize: 12,
    fontWeight: '700',
  },
  typeBadgeTextQuestion: {
    color: '#FDE68A',
  },
  section: {
    marginBottom: 12,
  },
  sectionLabel: {
    color: '#93C5FD',
    fontSize: 12,
    marginBottom: 4,
  },
  sectionValue: {
    color: '#F1F5F9',
    fontSize: 14,
    fontWeight: '600',
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 12,
  },
  actionButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  secondary: {
    backgroundColor: '#1F2937',
  },
  actionDisabled: {
    opacity: 0.4,
  },
  actionText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
  },
});

export default CommunityPostDetail;
