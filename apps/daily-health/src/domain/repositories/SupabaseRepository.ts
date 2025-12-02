import type { WorkoutProgram } from '../entities/program';
import type { WorkoutSessionLog } from '../entities/workoutLog';

export interface SupabaseRepository {
    // Community
    uploadProgram(program: WorkoutProgram, title: string): Promise<string>; // Returns program ID
    fetchPrograms(filter?: { limit?: number; offset?: number }): Promise<any[]>;
    likeProgram(programId: string): Promise<void>;
    unlikeProgram(programId: string): Promise<void>;

    // Premium Sync
    syncHistory(localHistory: WorkoutSessionLog[]): Promise<void>;
    fetchHistory(): Promise<WorkoutSessionLog[]>;
}
