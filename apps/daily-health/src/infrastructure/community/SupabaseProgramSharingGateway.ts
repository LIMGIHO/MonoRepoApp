import { supabase as typedSupabase } from '../supabase/supabase';
const supabase = typedSupabase as any;
import type { ProgramSharingGateway, ProgramShareUpdatePayload } from '../../application/services/programSharingService';
import type {
    ProgramDiscoveryFilter,
    ProgramDownloadResult,
    PublishedProgramDetail,
    PublishedProgramSummary,
    PublishProgramRequest,
} from '../../domain/entities/sharedProgram';
import type { WorkoutProgram } from '../../domain/entities/program';
import { createId } from '../../utils/id';

export class SupabaseProgramSharingGateway implements ProgramSharingGateway {
    async listFeaturedPrograms(filter?: ProgramDiscoveryFilter): Promise<PublishedProgramSummary[]> {
        let query = supabase
            .from('programs')
            .select('*, profiles(nickname)')
            .order('created_at', { ascending: false });

        if (filter?.query) {
            query = query.ilike('title', `%${filter.query}%`);
        }
        if (filter?.difficulty && filter.difficulty !== 'all') {
            query = query.eq('difficulty', filter.difficulty);
        }
        // Note: Tags filtering in Supabase requires specific JSONB operators or a separate tags table.
        // For simplicity with JSONB tags:
        if (filter?.tags && filter.tags.length > 0) {
            // This is a simplified check; robust tag filtering might need a different schema or RPC.
            // query = query.contains('tags', filter.tags); 
        }

        const { data, error } = await query;
        if (error) throw error;

        return data.map((row: any) => this.mapRowToSummary(row));
    }

    async listMyPrograms(): Promise<PublishedProgramSummary[]> {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return [];

        const { data, error } = await supabase
            .from('programs')
            .select('*, profiles(nickname)')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (error) throw error;

        return data.map((row: any) => this.mapRowToSummary(row));
    }

    async getProgramDetail(programId: string): Promise<PublishedProgramDetail> {
        const { data, error } = await supabase
            .from('programs')
            .select('*, profiles(nickname)')
            .eq('id', programId)
            .single();

        if (error) throw error;

        return this.mapRowToDetail(data);
    }

    async publishProgram(payload: PublishProgramRequest): Promise<PublishedProgramDetail> {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('로그인이 필요합니다.');

        const { data, error } = await supabase
            .from('programs')
            .insert({
                user_id: user.id,
                title: payload.title,
                description: payload.description,
                difficulty: payload.difficulty,
                language: payload.language,
                tags: payload.tags, // Assuming tags is array of strings or objects
                content: payload.program,
            } as any)
            .select('*, profiles(nickname)')
            .single();

        if (error) throw error;

        return this.mapRowToDetail(data);
    }

    async updatePublishedProgram(payload: ProgramShareUpdatePayload): Promise<PublishedProgramDetail> {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('로그인이 필요합니다.');

        const updates: any = {};
        if (payload.title) updates.title = payload.title;
        if (payload.description) updates.description = payload.description;
        if (payload.difficulty) updates.difficulty = payload.difficulty;
        if (payload.visibility) updates.visibility = payload.visibility; // Note: Schema needs visibility if we use it

        const { data, error } = await supabase
            .from('programs')
            .update(updates as any)
            .eq('id', payload.id)
            .eq('user_id', user.id)
            .select('*, profiles(nickname)')
            .single();

        if (error) throw error;

        return this.mapRowToDetail(data);
    }

    async downloadProgram(programId: string): Promise<ProgramDownloadResult> {
        const detail = await this.getProgramDetail(programId);

        // The content is stored in the detail (mapped from row) or we might need to fetch it if not included in summary
        // In our mapRowToDetail, we will include the content.

        // We need to convert the stored content (WorkoutProgram) back to a draft format if needed,
        // or just return it as is.
        // The interface expects { detail, draft }.

        // Assuming 'content' field in DB holds the WorkoutProgram
        const programData = (detail as any)._originalContent as WorkoutProgram;

        return {
            detail,
            draft: {
                name: programData.name,
                splitCount: programData.splitCount,
                days: programData.days,
                settings: programData.settings,
            },
        };
    }

    async likeProgram(programId: string): Promise<void> {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('로그인이 필요합니다.');

        const { error } = await supabase
            .from('program_likes')
            .insert({ user_id: user.id, program_id: programId } as any);

        if (error) {
            // Ignore duplicate key error (already liked)
            if (error.code === '23505') return;
            throw error;
        }

        // Optimistically update likes count or let the trigger handle it?
        // For now, we rely on refresh or separate fetch.
        // Ideally, we should increment the counter in programs table too.
        await supabase.rpc('increment_likes', { row_id: programId } as any);
    }

    async unlikeProgram(programId: string): Promise<void> {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('로그인이 필요합니다.');

        const { error } = await supabase
            .from('program_likes')
            .delete()
            .match({ user_id: user.id, program_id: programId });

        if (error) throw error;

        await supabase.rpc('decrement_likes', { row_id: programId } as any);
    }

    private mapRowToSummary(row: any): PublishedProgramSummary {
        return {
            id: row.id,
            title: row.title,
            authorName: row.profiles?.nickname || 'Unknown',
            authorAvatarUrl: null,
            createdAt: new Date(row.created_at).getTime(),
            difficulty: row.difficulty as any,
            visibility: 'public', // Default
            tags: Array.isArray(row.tags) ? row.tags.map((t: any) => ({ id: t, label: t, category: 'general' })) : [],
            downloads: 0, // TODO: Implement counters
            likes: row.likes_count || 0,
            previewDays: 3, // Placeholder
        };
    }

    private mapRowToDetail(row: any): PublishedProgramDetail {
        const summary = this.mapRowToSummary(row);
        const content = row.content as WorkoutProgram;

        return {
            ...summary,
            description: row.description || '',
            language: row.language || 'ko',
            metadata: {
                focus: 'General',
                durationWeeks: 4,
                preferredLanguages: ['ko'],
                equipment: [],
            },
            previewWorkouts: content.days.slice(0, 3).map(day => ({
                dayTitle: day.title,
                exercises: day.exercises.map(e => e.name),
            })),
            // Store original content for download
            _originalContent: content,
        } as PublishedProgramDetail & { _originalContent: WorkoutProgram };
    }
}
