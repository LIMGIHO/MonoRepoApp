import type { WorkoutProgram } from './program';

export type CommunityPostAuthor = {
    id: string;
    name: string;
    avatarUrl?: string;
};

export type CommunityPost = {
    id: string;
    author: CommunityPostAuthor;
    content: string;
    createdAt: number;
    likes: number;
    commentCount: number;
    images?: string[];
    workoutSessionId?: string;
    programId?: string;
    programName?: string;
    program?: WorkoutProgram;
};
