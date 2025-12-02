import type { CommunityPost } from '../../domain/entities/community';

export type CreatePostInput = Omit<CommunityPost, 'id' | 'createdAt' | 'likes' | 'commentCount'>;

export interface CommunityRepository {
    getPosts(limit: number, after?: string): Promise<CommunityPost[]>;
    createPost(input: CreatePostInput): Promise<CommunityPost>;
    // Future methods: likePost, addComment, etc.
}
