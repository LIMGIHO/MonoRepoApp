import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { onAuthStateChanged } from 'firebase/auth';

import type { CommunityPost } from '../../domain/entities/community';
import type { WorkoutProgram } from '../../domain/entities/program';
import type { CommunityRepository, CreatePostInput, CommunitySortOption } from '../../infrastructure/community/communityRepository';
import { FirebaseCommunityRepository } from '../../infrastructure/community/FirebaseCommunityRepository';
import { firebase } from '@packages/lib';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { useAuthContext } from './AuthContext';
import { sanitizeProgramForShare } from './ProgramSharingContext';

type WorkoutPostPayload = {
    type: 'workout';
    title: string;
    content: string;
    difficulty: CommunityPost['difficulty'];
    programId: string;
    programName: string;
    program: WorkoutProgram;
};

type QuestionPostPayload = {
    type: 'question';
    title: string;
    content: string;
};

export type CreatePostPayload = WorkoutPostPayload | QuestionPostPayload;

type CommunityFeedContextValue = {
    posts: CommunityPost[];
    loading: boolean;
    refreshing: boolean;
    loadMore: () => Promise<void>;
    refresh: () => Promise<void>;
    createPost: (payload: CreatePostPayload) => Promise<void>;
    incrementDownloads: (postId: string) => Promise<void>;
    likePost: (postId: string) => Promise<void>;
    sortOption: CommunitySortOption;
    setSortOption: (option: CommunitySortOption) => void;
    blockedUserIds: Set<string>;
    reportedPostIds: Set<string>;
    blockUser: (userId: string, nickname?: string) => Promise<void>;
    unblockUser: (userId: string) => Promise<void>;
    removeReportedPostLocally: (postId: string) => Promise<void>;
    reportPost: (postId: string, userId: string, reason: string, additionalReason?: string, authorName?: string) => Promise<void>;
};

const CommunityFeedContext = createContext<CommunityFeedContextValue | undefined>(undefined);

class NoopCommunityRepository implements CommunityRepository {
    async getPosts(limit: number, after?: string, sort?: CommunitySortOption): Promise<CommunityPost[]> {
        return [];
    }
    async createPost(): Promise<CommunityPost> {
        throw new Error('로그인 후 이용해주세요.');
    }
    async incrementDownloads(): Promise<void> {
        return;
    }
    async likePost(): Promise<boolean> {
        throw new Error('로그인 후 이용해주세요.');
    }
    async getLikedPostIds(): Promise<string[]> {
        return [];
    }
    async reportPost(): Promise<void> {
        return;
    }
}

export const CommunityFeedProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user } = useAuthContext();
    const repository = useMemo<CommunityRepository>(() => {
        // 완전 비로그인 상태(!user)에서는 네트워크 호출을 막기 위해 noop 사용
        // (게스트는 게시글 "보기"는 가능해야 하므로 Firebase repo 사용)
        if (!user) {
            return new NoopCommunityRepository();
        }
        return new FirebaseCommunityRepository();
    }, [user?.id, user?.provider]);
    const [posts, setPosts] = useState<CommunityPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
    const [sortOption, setSortOption] = useState<CommunitySortOption>('latest');
    const [blockedUserIds, setBlockedUserIds] = useState<Set<Set<string>['has'] extends (val: string) => boolean ? string : any>>(new Set());
    const [reportedPostIds, setReportedPostIds] = useState<Set<string>>(new Set());

    // Load blocked/reported data
    useEffect(() => {
        const loadBlockedData = async () => {
            const [blocked, reported] = await Promise.all([
                AppStorage.getBlockedUserIds(),
                AppStorage.getReportedPostIds()
            ]);
            setBlockedUserIds(new Set(blocked));
            setReportedPostIds(new Set(reported));
        };
        loadBlockedData();
    }, []);

    const waitForFirebaseUid = useCallback(async (timeoutMs = 1500) => {
        const auth = firebase.getFirebaseAuth();
        if (auth.currentUser?.uid) {
            return auth.currentUser.uid;
        }
        return await new Promise<string | null>((resolve) => {
            const timeout = setTimeout(() => {
                unsubscribe();
                resolve(auth.currentUser?.uid ?? null);
            }, timeoutMs);
            const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
                clearTimeout(timeout);
                unsubscribe();
                resolve(nextUser?.uid ?? null);
            });
        });
    }, []);

    const mergeWithLikes = useCallback((newPosts: CommunityPost[], likedIds: Set<string>) => {
        return newPosts.map((post) => ({
            ...post,
            isLikedByCurrentUser: likedIds.has(post.id),
        }));
    }, []);

    const loadInitial = useCallback(async () => {
        setLoading(true);
        try {
            const firebaseUid = user && user.provider !== 'guest' ? await waitForFirebaseUid() : null;
            const [initialPosts, likedIds] = await Promise.all([
                repository.getPosts(20, undefined, sortOption),
                firebaseUid
                    ? repository.getLikedPostIds(firebaseUid).catch((e) => {
                        console.warn('좋아요 목록 로드 실패', e);
                        return [];
                    })
                    : Promise.resolve([]),
            ]);

            const likedSet = new Set(likedIds);
            setLikedPostIds(likedSet);
            setPosts(mergeWithLikes(initialPosts, likedSet));
        } catch (error) {
            console.error("[CommunityFeed]", error);
            const message = error instanceof Error ? error.message : '게시글을 불러오지 못했어요.';
            // 초기 로딩 중 Auth가 잠시 유실되어 발생하는 권한 오류인 경우 Alert를 생략하고 조용히 넘김
            if (message.includes('firebaseUid: null')) {
                console.warn('[CommunityFeed] Permission denied due to null firebaseUid, skipping alert');
                setLoading(false);
                return;
            }
            Alert.alert('오류', message);
        } finally {
            setLoading(false);
        }
    }, [repository, user, mergeWithLikes, sortOption]);

    useEffect(() => {
        loadInitial();
    }, [loadInitial]);

    const refresh = useCallback(async () => {
        setRefreshing(true);
        try {
            const firebaseUid = user && user.provider !== 'guest' ? await waitForFirebaseUid() : null;
            const [initialPosts, likedIds] = await Promise.all([
                repository.getPosts(20, undefined, sortOption),
                firebaseUid
                    ? repository.getLikedPostIds(firebaseUid).catch((e) => {
                        console.warn('좋아요 목록 로드 실패', e);
                        return [];
                    })
                    : Promise.resolve([]),
            ]);

            const likedSet = new Set(likedIds);
            setLikedPostIds(likedSet);
            setPosts(mergeWithLikes(initialPosts, likedSet));
        } catch (error) {
            console.error(error);
            const message = error instanceof Error ? error.message : '새로고침에 실패했어요.';
            Alert.alert('오류', message);
        } finally {
            setRefreshing(false);
        }
    }, [repository, user, mergeWithLikes, sortOption]);

    const loadMore = useCallback(async () => {
        if (loading || refreshing || posts.length === 0) {
            return;
        }
        const lastPost = posts[posts.length - 1];
        try {
            const morePosts = await repository.getPosts(10, lastPost.id, sortOption);
            if (morePosts.length > 0) {
                setPosts((prev) => [...prev, ...mergeWithLikes(morePosts, likedPostIds)]);
            }
        } catch (error) {
            console.error(error);
        }
    }, [loading, posts, refreshing, repository, sortOption]);

    const createPost = useCallback(
        async (payload: CreatePostPayload) => {
            if (!user || user.provider === 'guest') {
                Alert.alert('로그인이 필요합니다', '게시글을 작성하려면 로그인해주세요.');
                throw new Error('not-authenticated');
            }
            try {
                const baseInput: CreatePostInput =
                    payload.type === 'workout'
                        ? {
                            ...payload,
                            difficulty: payload.difficulty ?? 'beginner',
                            program: sanitizeProgramForShare(payload.program),
                            author: {
                                id: user.id,
                                name: user.name ?? '사용자',
                                avatarUrl: user.avatar ?? undefined,
                            },
                        }
                        : {
                            ...payload,
                            author: {
                                id: user.id,
                                name: user.name ?? '사용자',
                                avatarUrl: user.avatar ?? undefined,
                            },
                        };
                const newPost = await repository.createPost(baseInput);
                setPosts((prev) => [newPost, ...prev]);
            } catch (error) {
                console.error(error);
                throw error;
            }
        },
        [repository, user]
    );

    const incrementDownloads = useCallback(
        async (postId: string) => {
            // 게스트/비로그인은 다운로드 수 업데이트(서버 반영)를 하지 않음.
            // 가져오기(로컬 저장) 자체는 가능해야 하므로 여기서 실패 팝업을 띄우지 않는다.
            if (!user || user.provider === 'guest') {
                return;
            }

            setPosts((prev) =>
                prev.map((post) => (post.id === postId ? { ...post, downloads: (post.downloads ?? 0) + 1 } : post))
            );
            try {
                await repository.incrementDownloads(postId);
            } catch (error) {
                console.warn('[CommunityFeed] incrementDownloads failed', error);
                // 개발/운영에서 원인 파악이 가능하도록 사용자에게도 명확히 알림
                const message = error instanceof Error ? error.message : '다운로드 수 업데이트에 실패했습니다.';
                Alert.alert('다운로드 수 업데이트 실패', message);
            }
        },
        [repository, user]
    );

    const likePost = useCallback(
        async (postId: string) => {
            if (!user || user.provider === 'guest') {
                Alert.alert('로그인 필요', '좋아요를 누르려면 로그인이 필요합니다.');
                return;
            }
            const firebaseUid = await waitForFirebaseUid();
            if (!firebaseUid) {
                Alert.alert('로그인 필요', '커뮤니티 좋아요는 Firebase 로그인 상태가 필요합니다. 잠시 후 다시 시도해주세요.');
                return;
            }
            const targetUserId = firebaseUid;

            // 1. Optimistic Update
            const isCurrentlyLiked = likedPostIds.has(postId);
            const nextLikedState = !isCurrentlyLiked;

            setLikedPostIds((prev) => {
                const next = new Set(prev);
                if (nextLikedState) next.add(postId);
                else next.delete(postId);
                return next;
            });

            setPosts((prev) =>
                prev.map((post) =>
                    post.id === postId
                        ? {
                            ...post,
                            likes: (post.likes ?? 0) + (nextLikedState ? 1 : -1),
                            isLikedByCurrentUser: nextLikedState,
                        }
                        : post
                )
            );

            // 2. Server Sync
            try {
                const result = await repository.likePost(postId, targetUserId);
                // 만약 서버 결과가 UI 예측과 다르다면 롤백/보정
                if (result !== nextLikedState) {
                    setLikedPostIds((prev) => {
                        const next = new Set(prev);
                        if (result) next.add(postId);
                        else next.delete(postId);
                        return next;
                    });
                    setPosts((prev) =>
                        prev.map((post) =>
                            post.id === postId
                                ? {
                                    ...post,
                                    // 예측했던 증감분을 되돌리고 실제 결과 반영 
                                    // (복잡하므로 간단히 서버 결과 기준으로 재계산은 어려움, 여기선 단순히 상태만 맞춤. 
                                    // 개수 불일치는 새로고침 시 해결됨)
                                    likes: (post.likes ?? 0) + (result ? 1 : -1) - (nextLikedState ? 1 : -1),
                                    isLikedByCurrentUser: result,
                                }
                                : post
                        )
                    );
                }
            } catch (error: any) {
                console.error(error);
                const uidForDebug = firebase.getFirebaseAuth().currentUser?.uid ?? 'unknown';
                Alert.alert('좋아요 오류', `${error?.message ?? '좋아요 처리에 실패했습니다.'}\n(Firebase UID: ${uidForDebug})`);
                // 에러 시 롤백
                setLikedPostIds((prev) => {
                    const next = new Set(prev);
                    if (isCurrentlyLiked) next.add(postId);
                    else next.delete(postId);
                    return next;
                });
                setPosts((prev) =>
                    prev.map((post) =>
                        post.id === postId
                            ? {
                                ...post,
                                likes: (post.likes ?? 0) + (isCurrentlyLiked ? 1 : -1) - (nextLikedState ? 1 : -1),
                                isLikedByCurrentUser: isCurrentlyLiked,
                            }
                            : post
                    )
                );
            }
        },
        [repository, user, likedPostIds]
    );

    const blockUser = useCallback(async (userId: string, nickname?: string) => {
        await AppStorage.addBlockedUserId(userId, nickname);
        setBlockedUserIds(prev => new Set(prev).add(userId));
        Alert.alert('차단 완료', '해당 사용자의 콘텐츠가 블라인드 처리됩니다.');
    }, []);

    const unblockUser = useCallback(async (userId: string) => {
        await AppStorage.removeBlockedUserId(userId);
        setBlockedUserIds(prev => {
            const next = new Set(prev);
            next.delete(userId);
            return next;
        });
        Alert.alert('차단 해제', '해당 사용자의 콘텐츠를 다시 볼 수 있습니다.');
    }, []);

    const reportPost = useCallback(async (postId: string, authorId: string, reason: string, additionalReason?: string, authorName?: string) => {
        if (!user || user.provider === 'guest') {
            Alert.alert('로그인 필요', '신고 기능을 이용하려면 로그인이 필요합니다.');
            return;
        }

        // 1. Check daily limit (Local-only block)
        const dailyCount = await AppStorage.getDailyReportCount();
        if (dailyCount >= 3) {
            Alert.alert(
                '신고 횟수 초과',
                '신고 기능은 하루 최대 3회로 제한됩니다. 악의적인 신고를 방지하기 위한 조치이니 양해 부탁드립니다.'
            );
            return;
        }

        try {
            const firebaseUid = await waitForFirebaseUid();
            if (!firebaseUid) throw new Error('Firebase authentication failed');

            await repository.reportPost(postId, firebaseUid, reason, additionalReason);
            await AppStorage.addReportedPostId(postId);
            setReportedPostIds(prev => new Set(prev).add(postId));

            // 2. Increment daily count
            await AppStorage.incrementDailyReportCount();

            Alert.alert(
                '신고 접수',
                '신고가 정상적으로 접수되었습니다. 부적절한 콘텐츠는 24시간 이내에 검토 후 조치됩니다.\n\n해당 사용자를 차단하시겠습니까?',
                [
                    { text: '아니오', style: 'cancel' },
                    { text: '네 (차단)', onPress: () => blockUser(authorId, authorName) }
                ]
            );
        } catch (error) {
            console.error('[Community] Report failed', error);
            Alert.alert('오류', '신고 처리에 실패했습니다. 잠시 후 다시 시도해주세요.');
        }
    }, [repository, user, blockUser]);

    const value = useMemo(
        () => ({
            posts,
            loading,
            refreshing,
            loadMore,
            refresh,
            createPost,
            incrementDownloads,
            likePost,
            sortOption,
            setSortOption,
            blockedUserIds,
            reportedPostIds,
            blockUser,
            unblockUser,
            removeReportedPostLocally: async (postId: string) => {
                await AppStorage.removeReportedPostId(postId);
                setReportedPostIds(prev => {
                    const next = new Set(prev);
                    next.delete(postId);
                    return next;
                });
            },
            reportPost,
        }),
        [createPost, incrementDownloads, likePost, loadMore, loading, posts, refresh, refreshing, sortOption, blockedUserIds, reportedPostIds, blockUser, unblockUser, reportPost]
    );

    return <CommunityFeedContext.Provider value={value}>{children}</CommunityFeedContext.Provider>;
};

export const useCommunityFeedContext = (): CommunityFeedContextValue => {
    const value = useContext(CommunityFeedContext);
    if (!value) {
        throw new Error('useCommunityFeedContext must be used within CommunityFeedProvider');
    }
    return value;
};
