import type { CommunityPost } from '../../domain/entities/community';
import type { WorkoutProgram } from '../../domain/entities/program';
import type { CommunityRepository, CreatePostInput } from './communityRepository';
import { createId } from '../../utils/id';
import { FirebaseCommunityRepository } from './FirebaseCommunityRepository';

const SAMPLE_PROGRAM: WorkoutProgram = {
    id: 'program-1',
    name: '하체 강화 3분할',
    splitCount: 3,
    days: [
        { id: 'day-1', title: '하체', order: 1, exercises: [] },
        { id: 'day-2', title: '상체', order: 2, exercises: [] },
        { id: 'day-3', title: '휴식', order: 3, exercises: [] },
    ],
    settings: {
        feedback: { voiceCues: true, haptics: true, hapticIntensity: 'medium' },
        rest: { autoStart: true, defaultSeconds: 90, backgroundNotifications: false, extensionSeconds: [30, 60] },
        oneHand: { enabled: false, primaryHand: 'right' },
        equipment: { barbellWeight: 20, availablePlates: [1.25, 2.5, 5, 10, 15, 20], minPlateWeight: 1.25 },
        autoProgressionEnabled: false,
    },
    createdAt: Date.now() - 1000 * 60 * 60 * 24 * 3,
    updatedAt: Date.now() - 1000 * 60 * 60 * 24 * 3,
};

const SAMPLE_PROGRAM_UPPER: WorkoutProgram = {
    ...SAMPLE_PROGRAM,
    id: 'program-2',
    name: '상체 집중 루틴',
};

const MOCK_POSTS: CommunityPost[] = [
    {
        id: 'post-1',
        type: 'workout',
        title: '하체 3분할 기록 공유',
        author: {
            id: 'user-1',
            name: '김철수',
        },
        difficulty: 'advanced',
        content: '오늘 3분할 하체 운동 완료! 스쿼트 100kg 달성했습니다 🔥',
        createdAt: Date.now() - 1000 * 60 * 60 * 2, // 2 hours ago
        likes: 12,
        commentCount: 3,
        programId: SAMPLE_PROGRAM.id,
        programName: SAMPLE_PROGRAM.name,
        program: SAMPLE_PROGRAM,
    },
    {
        id: 'post-2',
        type: 'question',
        title: '공복 유산소 시간대 질문',
        author: {
            id: 'user-2',
            name: '이영희',
        },
        difficulty: 'beginner',
        content: '아침 공복 유산소 30분.. 너무 힘들지만 상쾌하네요.',
        createdAt: Date.now() - 1000 * 60 * 60 * 5, // 5 hours ago
        likes: 24,
        commentCount: 5,
    },
    {
        id: 'post-3',
        type: 'workout',
        title: '벤치프레스 자극 제대로!',
        author: {
            id: 'user-3',
            name: '박지성',
        },
        difficulty: 'intermediate',
        content: '벤치프레스 자세 교정 받고 왔는데 자극이 훨씬 잘 오네요. 다들 자세 신경쓰세요!',
        createdAt: Date.now() - 1000 * 60 * 60 * 24, // 1 day ago
        likes: 8,
        commentCount: 0,
        programId: 'program-2',
        programName: SAMPLE_PROGRAM_UPPER.name,
        program: SAMPLE_PROGRAM_UPPER,
    },
];

export class MockCommunityRepository implements CommunityRepository {
    private posts: CommunityPost[] = [...MOCK_POSTS];

    async getPosts(limit: number, after?: string): Promise<CommunityPost[]> {
        // Simulate network delay
        await new Promise((resolve) => setTimeout(resolve, 500));

        let startIndex = 0;
        if (after) {
            const afterIndex = this.posts.findIndex((p) => p.id === after);
            if (afterIndex >= 0) {
                startIndex = afterIndex + 1;
            }
        }

        return this.posts.slice(startIndex, startIndex + limit);
    }

    async createPost(input: CreatePostInput): Promise<CommunityPost> {
        // Simulate network delay
        await new Promise((resolve) => setTimeout(resolve, 800));

        const newPost: CommunityPost = {
            id: createId('post'),
            ...input,
            createdAt: Date.now(),
            likes: 0,
            commentCount: 0,
            downloads: 0,
        };

        this.posts.unshift(newPost);
        return newPost;
    }

    async incrementDownloads(postId: string): Promise<void> {
        this.posts = this.posts.map((post) =>
            post.id === postId ? { ...post, downloads: (post.downloads ?? 0) + 1 } : post
        );
    }

    async likePost(postId: string, userId: string): Promise<boolean> {
        let isLiked = false;
        this.posts = this.posts.map((post) => {
            if (post.id === postId) {
                // Mock toggle behavior: always increment for simplicity in mock, 
                // or if we needed real toggle we'd need a separate map.
                // Let's assume it's a LIKE action for mock.
                isLiked = true;
                return { ...post, likes: (post.likes ?? 0) + 1 };
            }
            return post;
        });
        return Promise.resolve(isLiked);
    }

    async getLikedPostIds(userId: string): Promise<string[]> {
        return Promise.resolve([]);
    }

    async reportPost(postId: string, reporterId: string, reason: string, additionalReason?: string): Promise<void> {
        console.log('[MockCommunityRepository] reportPost', {
            postId,
            reporterId,
            reason,
            additionalReason: additionalReason ?? null,
        });
    }
}

export const createCommunityRepository = (): CommunityRepository => {
    const forceMock = process.env.EXPO_PUBLIC_USE_MOCK_COMMUNITY === 'true';

    if (!forceMock) {
        try {
            return new FirebaseCommunityRepository();
        } catch (error) {
            console.warn('[Community] Falling back to mock repository', error);
        }
    }

    return new MockCommunityRepository();
};
