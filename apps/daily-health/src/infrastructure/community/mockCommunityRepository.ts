import type { CommunityPost } from '../../domain/entities/community';
import type { CommunityRepository, CreatePostInput } from './communityRepository';
import { createId } from '../../utils/id';
import { FirebaseCommunityRepository } from './FirebaseCommunityRepository';

const MOCK_POSTS: CommunityPost[] = [
    {
        id: 'post-1',
        author: {
            id: 'user-1',
            name: '김철수',
        },
        content: '오늘 3분할 하체 운동 완료! 스쿼트 100kg 달성했습니다 🔥',
        createdAt: Date.now() - 1000 * 60 * 60 * 2, // 2 hours ago
        likes: 12,
        commentCount: 3,
    },
    {
        id: 'post-2',
        author: {
            id: 'user-2',
            name: '이영희',
        },
        content: '아침 공복 유산소 30분.. 너무 힘들지만 상쾌하네요.',
        createdAt: Date.now() - 1000 * 60 * 60 * 5, // 5 hours ago
        likes: 24,
        commentCount: 5,
    },
    {
        id: 'post-3',
        author: {
            id: 'user-3',
            name: '박지성',
        },
        content: '벤치프레스 자세 교정 받고 왔는데 자극이 훨씬 잘 오네요. 다들 자세 신경쓰세요!',
        createdAt: Date.now() - 1000 * 60 * 60 * 24, // 1 day ago
        likes: 8,
        commentCount: 0,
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
        };

        this.posts.unshift(newPost);
        return newPost;
    }
}

export const createCommunityRepository = (): CommunityRepository => {
    // Try Firestore first; fall back to mock if something goes wrong during init.
    try {
        return new FirebaseCommunityRepository();
    } catch (error) {
        console.warn('[Community] Falling back to mock repository', error);
        return new MockCommunityRepository();
    }
};
