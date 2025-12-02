import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';

import type { CommunityPost } from '../../domain/entities/community';
import type { WorkoutProgram } from '../../domain/entities/program';
import type { CommunityRepository, CreatePostInput } from '../../infrastructure/community/communityRepository';
import { createCommunityRepository } from '../../infrastructure/community/mockCommunityRepository';
import { useAuthContext } from './AuthContext';

type CommunityFeedContextValue = {
    posts: CommunityPost[];
    loading: boolean;
    refreshing: boolean;
    loadMore: () => Promise<void>;
    refresh: () => Promise<void>;
    createPost: (payload: { content: string; programId?: string; programName?: string; program?: WorkoutProgram }) => Promise<void>;
};

const CommunityFeedContext = createContext<CommunityFeedContextValue | undefined>(undefined);

export const CommunityFeedProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user } = useAuthContext();
    const repository = useMemo<CommunityRepository>(() => createCommunityRepository(), []);
    const [posts, setPosts] = useState<CommunityPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const loadInitial = useCallback(async () => {
        setLoading(true);
        try {
            const initialPosts = await repository.getPosts(20);
            setPosts(initialPosts);
        } catch (error) {
            console.error(error);
            Alert.alert('오류', '게시글을 불러오지 못했어요.');
        } finally {
            setLoading(false);
        }
    }, [repository]);

    useEffect(() => {
        loadInitial();
    }, [loadInitial]);

    const refresh = useCallback(async () => {
        setRefreshing(true);
        try {
            const initialPosts = await repository.getPosts(20);
            setPosts(initialPosts);
        } catch (error) {
            console.error(error);
            Alert.alert('오류', '새로고침에 실패했어요.');
        } finally {
            setRefreshing(false);
        }
    }, [repository]);

    const loadMore = useCallback(async () => {
        if (loading || refreshing || posts.length === 0) {
            return;
        }
        const lastPost = posts[posts.length - 1];
        try {
            const morePosts = await repository.getPosts(10, lastPost.id);
            if (morePosts.length > 0) {
                setPosts((prev) => [...prev, ...morePosts]);
            }
        } catch (error) {
            console.error(error);
        }
    }, [loading, posts, refreshing, repository]);

    const createPost = useCallback(
        async ({
            content,
            programId,
            programName,
            program,
        }: {
            content: string;
            programId?: string;
            programName?: string;
            program?: WorkoutProgram;
        }) => {
            if (!user) {
                Alert.alert('로그인이 필요합니다', '게시글을 작성하려면 로그인해주세요.');
                throw new Error('not-authenticated');
            }
            try {
                const newPost = await repository.createPost({
                    author: {
                        id: user.id,
                        name: user.name ?? '사용자',
                        avatarUrl: user.avatar ?? undefined,
                    },
                    content,
                    programId,
                    programName,
                    program,
                });
                setPosts((prev) => [newPost, ...prev]);
            } catch (error) {
                console.error(error);
                throw error;
            }
        },
        [repository, user]
    );

    const value = useMemo(
        () => ({
            posts,
            loading,
            refreshing,
            loadMore,
            refresh,
            createPost,
        }),
        [createPost, loadMore, loading, posts, refresh, refreshing]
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
