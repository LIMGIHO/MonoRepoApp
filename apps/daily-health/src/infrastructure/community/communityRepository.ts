import type { CommunityPost, CommunityPostType } from '../../domain/entities/community';
import type { WorkoutProgram } from '../../domain/entities/program';

type BaseCreatePostInput = {
    type: CommunityPostType;
    title: string;
    content: string;
    author: CommunityPost['author'];
    difficulty?: CommunityPost['difficulty'];
    images?: string[];
    workoutSessionId?: string;
};

type WorkoutCreatePostInput = BaseCreatePostInput & {
    type: 'workout';
    programId: string;
    programName: string;
    program: WorkoutProgram;
};

type QuestionCreatePostInput = BaseCreatePostInput & {
    type: 'question';
    programId?: undefined;
    programName?: undefined;
    program?: undefined;
};

export type CreatePostInput = WorkoutCreatePostInput | QuestionCreatePostInput;

export type CommunitySortOption = 'latest' | 'likes' | 'downloads';

export interface CommunityRepository {
    getPosts(limit: number, after?: string, sort?: CommunitySortOption): Promise<CommunityPost[]>;
    createPost(input: CreatePostInput): Promise<CommunityPost>;
    incrementDownloads(postId: string): Promise<void>;
    likePost(postId: string, userId: string): Promise<boolean>;
    getLikedPostIds(userId: string): Promise<string[]>;
    reportPost(postId: string, reporterId: string, reason: string, additionalReason?: string): Promise<void>;
    // Future methods: addComment, etc.
}
