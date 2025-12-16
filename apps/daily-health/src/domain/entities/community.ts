import type { WorkoutProgram } from './program';

export type CommunityPostAuthor = {
    id: string;
    name: string;
    avatarUrl?: string;
};

export type CommunityPostType = 'workout' | 'question';

export type CommunityPost = {
    id: string;
    type: CommunityPostType | 'legacy';
    title: string;
    difficulty?: 'beginner' | 'intermediate' | 'advanced';
    author: CommunityPostAuthor;
    content: string;
    createdAt: number;
    likes: number;
    commentCount: number;
    downloads?: number;
    images?: string[];
    workoutSessionId?: string;
    programId?: string;
    programName?: string;
    program?: WorkoutProgram;
    isLikedByCurrentUser?: boolean;
};
