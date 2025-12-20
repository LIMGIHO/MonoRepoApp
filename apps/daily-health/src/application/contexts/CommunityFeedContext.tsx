import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { onAuthStateChanged } from 'firebase/auth';

import type { CommunityPost } from '../../domain/entities/community';
import type { WorkoutProgram } from '../../domain/entities/program';
import type { CommunityRepository, CreatePostInput, CommunitySortOption } from '../../infrastructure/community/communityRepository';
import { FirebaseCommunityRepository } from '../../infrastructure/community/FirebaseCommunityRepository';
import { firebase } from '@packages/lib';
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
}

export const CommunityFeedProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user } = useAuthContext();
    const repository = useMemo<CommunityRepository>(() => {
        // 로그인 전/게스트일 땐 네트워크 호출을 막기 위해 noop 사용
        if (!user || user.provider === 'guest') {
            return new NoopCommunityRepository();
        }
        return new FirebaseCommunityRepository();
    }, [user?.id, user?.provider]);
    const [posts, setPosts] = useState<CommunityPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
    const [sortOption, setSortOption] = useState<CommunitySortOption>('latest');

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
            const firebaseUid = user ? await waitForFirebaseUid() : null;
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
            const firebaseUid = user ? await waitForFirebaseUid() : null;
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
            if (!user) {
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
        [repository]
    );

    const likePost = useCallback(
        async (postId: string) => {
            if (!user) {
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
        }),
        [createPost, incrementDownloads, likePost, loadMore, loading, posts, refresh, refreshing, sortOption]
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
