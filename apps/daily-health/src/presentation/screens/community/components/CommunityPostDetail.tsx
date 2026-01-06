import React, { useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { CommunityPost } from '../../../../domain/entities/community';
import type { WorkoutProgram } from '../../../../domain/entities/program';
import { useProgramContext } from '../../../../application/contexts/ProgramContext';
import { Ionicons } from '@expo/vector-icons';
import { usePremiumContext } from '../../../../application/contexts/PremiumContext';
import { useNonPremiumRewarded } from '../../../../infrastructure/ads/useNonPremiumRewarded';
import { communityImportedProgramId } from '../../../../utils/communityImport';

type Props = {
  post: CommunityPost;
  visible: boolean;
  onClose: () => void;
  onImport: (postId: string) => Promise<void>;
  onLike: (postId: string) => void;
  importDisabled?: boolean;
};

const isGenericDayTitle = (title: string, order: number): boolean => {
  const trimmed = title.trim();
  if (!trimmed) return true;
  return trimmed.toLowerCase() === `day ${order + 1}`;
};

const formatProgramSummaryLines = (program: WorkoutProgram): string[] => {
  const days = Array.isArray(program.days)
    ? [...program.days].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    : [];
  return days.flatMap((day, dayIndex) => {
    const order = day.order ?? 0;
    const baseLabel = `${order + 1}분할`;
    const title = (day.title ?? '').trim();
    const label = title && !isGenericDayTitle(title, order) ? `${baseLabel}(${title})` : baseLabel;

    const exercises = Array.isArray(day.exercises) ? day.exercises : [];
    const lines: string[] = [label];
    exercises.forEach((exercise) => {
      lines.push(`  - ${exercise.name} ${exercise.sets}세트`);
    });
    if (dayIndex < days.length - 1) {
      lines.push('');
    }
    return lines;
  });
};

export const CommunityPostDetail: React.FC<Props> = ({ post, visible, onClose, onImport, onLike, importDisabled }) => {
  const { programs } = useProgramContext();
  const { isActivePremium, loadingPremium } = usePremiumContext();
  const { showIfEligible: showRewarded } = useNonPremiumRewarded();
  const [importing, setImporting] = useState(false);
  const importedProgramId = communityImportedProgramId(post.id);
  const alreadyImportedProgram = programs.some((p) => p.id === importedProgramId);
  const alreadyHaveProgram = programs.some(
    (p) =>
      p.id === importedProgramId ||
      (post.programName && p.name.trim() === post.programName.trim()) ||
      (post.program && p.name.trim() === post.program.name.trim()) ||
      (post.program && p.id === post.program.id)
  );
  const typeLabel = post.type === 'workout' ? '운동 게시' : '질문/요청';
  const difficultyLabel =
    post.difficulty === 'advanced' ? '고급' : post.difficulty === 'intermediate' ? '중급' : '초급';
  const showDifficulty = post.type === 'workout';
  const showProgramSummary = post.type === 'workout' && Boolean(post.program);
  const programSummaryLines = showProgramSummary ? formatProgramSummaryLines(post.program as WorkoutProgram) : [];
  const showDownloadCount = post.type === 'workout';
  const metaLine = `${post.author.name} · ${new Date(post.createdAt).toLocaleDateString()} · 좋아요 ${post.likes}${showDownloadCount ? ` · 다운로드 ${post.downloads ?? 0}` : ''
    }`;

  const shouldShowAdNotice = post.type === 'workout' && !loadingPremium && !isActivePremium;

  const handleImport = async () => {
    if (importing || !post.program || importDisabled || alreadyHaveProgram) {
      return;
    }

    const executeImport = async () => {
      try {
        await onImport(post.id);
        Alert.alert('프로그램 가져오기', '내 프로그램 목록에 추가되었습니다.');
      } catch (error) {
        console.warn('[CommunityPostDetail] import failed', error);
        const message = error instanceof Error ? error.message : '가져오기에 실패했습니다.';
        Alert.alert('가져오기 실패', message);
      } finally {
        setImporting(false);
      }
    };

    if (!shouldShowAdNotice) {
      setImporting(true);
      await executeImport();
      return;
    }

    Alert.alert(
      '프로그램 가져오기',
      '광고를 끝까지 시청하면 이 프로그램을 가져올 수 있어요. 시청하시겠습니까?',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '광고 보고 가져오기',
          onPress: async () => {
            setImporting(true);
            try {
              const result = await showRewarded();
              if (!result.shown) {
                Alert.alert('광고 오류', '광고를 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
                setImporting(false);
                return;
              }
              if (!result.earned) {
                Alert.alert('가져오기 취소', '광고를 끝까지 시청해야 운동 프로그램을 가져올 수 있어요.');
                setImporting(false);
                return;
              }
              await executeImport();
            } catch (error) {
              console.warn('[Ads] Community import rewarded error', error);
              setImporting(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} />
        <View style={styles.card}>
          <View style={styles.header}>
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
            <Text style={styles.meta} numberOfLines={1} ellipsizeMode="tail">
              {metaLine}
            </Text>
          </View>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            <Text style={styles.content}>{post.content}</Text>
            {showDifficulty ? (
              <View style={styles.sectionRow}>
                <Text style={styles.sectionValue}>난이도 {difficultyLabel}</Text>
              </View>
            ) : null}
            {post.programName && post.type === 'workout' ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>프로그램</Text>
                <Text style={styles.sectionValue}>{post.programName}</Text>
              </View>
            ) : null}
            {showProgramSummary ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>운동 구성</Text>
                <Text style={styles.programSummaryText}>{programSummaryLines.join('\n')}</Text>
              </View>
            ) : null}
            {shouldShowAdNotice ? (
              <View style={styles.adNotice}>
                <Text style={styles.adNoticeText}>무료 사용자는 가져오기 전에 광고를 끝까지 시청해야 합니다.</Text>
              </View>
            ) : null}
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
                style={[
                  styles.actionButton,
                  (importing || importDisabled || alreadyHaveProgram || !post.program) && styles.actionDisabled,
                ]}
                onPress={() => {
                  void handleImport();
                }}
                disabled={importing || importDisabled || alreadyHaveProgram || !post.program}
              >
                <Text style={styles.actionText}>
                  {alreadyImportedProgram ? '가져온 운동' : alreadyHaveProgram ? '이미 보유' : importing ? '가져오는 중...' : '가져오기'}
                </Text>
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
    flexDirection: 'column',
  },
  header: {
    flexShrink: 0,
  },
  body: {
    flexGrow: 1,
    flexShrink: 1,
  },
  bodyContent: {
    paddingBottom: 6,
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
  programSummaryText: {
    color: '#E5E7EB',
    fontSize: 13,
    lineHeight: 19,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  adNotice: {
    marginTop: 4,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(234,179,8,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(234,179,8,0.35)',
  },
  adNoticeText: {
    color: '#FDE68A',
    fontSize: 12,
    fontWeight: '700',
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
