import React, { useMemo, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';

import type { CommunityPost } from '../../../domain/entities/community';
import SwipeableTabContainer from '../../components/SwipeableTabContainer';
import { communityStyles as styles } from './communityStyles';
import { CommunityFeedProvider, useCommunityFeedContext } from '../../../application/contexts/CommunityFeedContext';
import { CommunityFeed } from './components/CommunityFeed';
import { CreatePostModal } from './components/CreatePostModal';
import { CommunityPostDetail } from './components/CommunityPostDetail';
import { useProgramContext } from '../../../application/contexts/ProgramContext';
import type { CommunityPostType } from '../../../domain/entities/community';
import { communityImportedProgramId } from '../../../utils/communityImport';
import { useAuthContext } from '../../../application/contexts/AuthContext';

export const CommunityScreen: React.FC = () => {
  return (
    <CommunityFeedProvider>
      <CommunityScreenContent />
    </CommunityFeedProvider>
  );
};

const CommunityScreenContent: React.FC = () => {
  const { incrementDownloads, likePost, posts, sortOption, setSortOption } = useCommunityFeedContext();
  const { programs, createProgram } = useProgramContext();
  const { user } = useAuthContext();
  const navigation = useNavigation();
  const resolveTabNavigation = (nav: any) => {
    let cursor = nav;
    for (let i = 0; i < 3; i += 1) {
      const routeNames = cursor?.getState?.()?.routeNames;
      if (Array.isArray(routeNames) && routeNames.includes('Home')) {
        return cursor;
      }
      cursor = cursor?.getParent?.();
    }
    return nav;
  };
  const tabNavigation = resolveTabNavigation(navigation as any);
  const route = useRoute();
  const params = (route.params as any) || {};

  const [createPostVisible, setCreatePostVisible] = useState(false);
  const [initialProgramId, setInitialProgramId] = useState<string | undefined>(undefined);

  React.useEffect(() => {
    if (params.initialProgramId) {
      setInitialProgramId(params.initialProgramId);
      setCreatePostVisible(true);
      // Clear params to avoid reopening on re-focus
      navigation.setParams({ initialProgramId: undefined } as any);
    }
  }, [params.initialProgramId, navigation]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CommunityPostType>('workout');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | 'beginner' | 'intermediate' | 'advanced'>('all');
  const [difficultyModalVisible, setDifficultyModalVisible] = useState(false);
  const isGuest = !user || user.provider === 'guest';

  const difficultyLabels: Record<string, string> = {
    all: '전체 난이도',
    beginner: '초급',
    intermediate: '중급',
    advanced: '고급',
  };

  const checkAlreadyHave = (post: CommunityPost | undefined) => {
    if (!post) return false;
    const importedProgramId = communityImportedProgramId(post.id);
    return programs.some(
      (p) =>
        p.id === importedProgramId ||
        (post.programName && p.name.trim() === post.programName.trim()) ||
        (post.program && p.name.trim() === post.program.name.trim()) ||
        (post.program && p.id === post.program.id)
    );
  };

  const programOptions = useMemo(
    () =>
      programs
        .filter((program) => !program.isDefault)
        .map((program) => ({ label: program.name, value: program.id, program })),
    [programs]
  );

  return (
    <SwipeableTabContainer currentTab="Community" navigation={tabNavigation}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.container}>
        <View style={{ flex: 1 }}>
          <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 }}>
            <Text style={{ color: '#E5E7EB', fontSize: 18, fontWeight: '700', marginBottom: 8 }}>커뮤니티</Text>
            <TextInput
              placeholder="작성자나 내용을 검색하세요"
              placeholderTextColor="#6B7280"
              style={[styles.input, { backgroundColor: '#0B1220' }]}
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
              autoCapitalize="none"
            />
            <View style={styles.filterRow}>
              {([
                { label: '운동 게시', value: 'workout' },
                { label: '질문/요청', value: 'question' },
              ] as { label: string; value: CommunityPostType }[]).map((option) => {
                const active = selectedCategory === option.value;
                return (
                  <Pressable
                    key={option.value}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => {
                      setSelectedCategory(option.value);
                      if (option.value === 'question') {
                        setDifficultyFilter('all');
                      }
                    }}
                  >
                    <Text style={[styles.filterChipLabel, active && styles.filterChipLabelActive]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={[styles.filterRow, { marginTop: 8 }]}>
              {/* Sort Options */}
              {[
                { label: '최신순', value: 'latest' },
                { label: '좋아요 Top 5', value: 'likes' },
                { label: '다운로드 Top 5', value: 'downloads' },
              ].map((option) => {
                const active = sortOption === option.value;
                return (
                  <Pressable
                    key={option.value}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => setSortOption(option.value as any)}
                  >
                    <Text style={[styles.filterChipLabel, active && styles.filterChipLabelActive]}>
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}

              {/* Difficulty Dropdown Trigger */}
              {selectedCategory === 'workout' && (
                <Pressable
                  style={[styles.filterChip, { marginLeft: 'auto', backgroundColor: '#1F2937', borderColor: '#374151', borderWidth: 1 }]}
                  onPress={() => setDifficultyModalVisible(true)}
                >
                  <Text style={[styles.filterChipLabel, { color: '#E5E7EB' }]}>
                    {difficultyLabels[difficultyFilter]} ▼
                  </Text>
                </Pressable>
              )}
            </View>
          </View>

          {/* Difficulty Selection Modal */}
          <Modal
            visible={difficultyModalVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setDifficultyModalVisible(false)}
          >
            <Pressable style={styles.publishOverlay} onPress={() => setDifficultyModalVisible(false)}>
              <View style={{ backgroundColor: '#1F2937', padding: 16, borderRadius: 12, width: 200 }}>
                <Text style={{ color: '#9CA3AF', marginBottom: 12, fontSize: 14 }}>난이도 선택</Text>
                {Object.entries(difficultyLabels).map(([key, label]) => (
                  <Pressable
                    key={key}
                    style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#374151' }}
                    onPress={() => {
                      setDifficultyFilter(key as any);
                      setDifficultyModalVisible(false);
                    }}
                  >
                    <Text style={{ color: difficultyFilter === key ? '#3B82F6' : '#E5E7EB', fontWeight: difficultyFilter === key ? 'bold' : 'normal' }}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Pressable>
          </Modal>

          <CommunityFeed
            searchQuery={searchQuery}
            category={selectedCategory}
            difficulty={selectedCategory === 'workout' ? difficultyFilter : 'all'}
            onSelectPost={(id) => setSelectedPostId(id)}
          />

          {!isGuest && (
            <View style={styles.fabContainer}>
              <Pressable
                style={styles.fabButton}
                onPress={() => setCreatePostVisible(true)}
              >
                <Text style={styles.fabIcon}>+</Text>
              </Pressable>
            </View>
          )}

          {/* Create Post Modal */}
          <Modal
            visible={createPostVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setCreatePostVisible(false)}
          >
            <View style={styles.publishOverlay}>
              <Pressable style={styles.publishBackdrop} onPress={() => setCreatePostVisible(false)} />
              <View style={styles.publishCard}>
                <CreatePostModal
                  programOptions={programOptions}
                  onClose={() => {
                    setCreatePostVisible(false);
                    setInitialProgramId(undefined);
                  }}
                  onSuccess={() => {
                    setCreatePostVisible(false);
                    setInitialProgramId(undefined);
                  }}
                  initialType={selectedCategory}
                  initialProgramId={initialProgramId}
                />
              </View>
            </View>
          </Modal>

          {selectedPostId ? (
            <CommunityPostDetail
              visible={Boolean(posts.some((p) => p.id === selectedPostId))}
              post={posts.find((p) => p.id === selectedPostId)!}
              onClose={() => setSelectedPostId(null)}
              onImport={async (postId) => {
                const post = posts.find((p) => p.id === postId);
                if (!post || !post.program) return;

                if (checkAlreadyHave(post)) return;

                const cleanTitle = (post.program.name ?? post.programName ?? '').trim();
                const author = post.author?.name ?? 'Unknown';
                createProgram({
                  id: communityImportedProgramId(postId),
                  name: `${cleanTitle || post.program.name} by ${author}`,
                  splitCount: post.program.splitCount,
                  days: post.program.days,
                  settings: post.program.settings,
                  protocol: post.program.protocol,
                });
                // 다운로드 수 업데이트는 실패해도 "가져오기" 성공에는 영향이 없어야 함
                incrementDownloads(postId).catch((e) => {
                  console.warn('[Community] incrementDownloads failed', e);
                });
              }}
              onLike={likePost}
              importDisabled={checkAlreadyHave(posts.find((p) => p.id === selectedPostId))}
            />
          ) : null}

        </View>
      </SafeAreaView>
    </SwipeableTabContainer>
  );
};
