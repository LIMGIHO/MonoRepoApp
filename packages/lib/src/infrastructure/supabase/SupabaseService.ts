import { getSupabase } from './client';

// We need to define types here or import them from a shared domain package.
// Since domain entities are currently in the app, we might need to duplicate them or move them to lib/domain.
// For now, let's use `any` or generic types to avoid circular dependencies if domain is not shared yet.
// Ideally, domain entities should also be in packages/lib/src/domain.

// Let's assume we pass the types or use generic interfaces.
// Or we can move the interfaces to packages/lib/src/interfaces.

export class SupabaseService {
    async uploadProgram(program: any, title: string): Promise<string> {
        const supabase = getSupabase();
        const { data: userData, error: userError } = await supabase.auth.getUser();
        if (userError || !userData.user) throw new Error('User not authenticated');

        const { data, error } = await supabase
            .from('programs')
            .insert({
                user_id: userData.user.id,
                title: title,
                content: program,
            } as any)
            .select()
            .single();

        if (error) throw error;
        return (data as any).id;
    }

    async fetchPrograms(filter?: { limit?: number; offset?: number }): Promise<any[]> {
        const supabase = getSupabase();
        let query = supabase
            .from('programs')
            .select('*, profiles(nickname)')
            .order('created_at', { ascending: false });

        if (filter?.limit) {
            query = query.limit(filter.limit);
        }
        if (filter?.offset) {
            query = query.range(filter.offset, filter.offset + (filter.limit || 10) - 1);
        }

        const { data, error } = await query;
        if (error) throw error;
        return data;
    }

    async syncWorkoutHistory(history: any[]): Promise<void> {
        const supabase = getSupabase();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('User not authenticated');

        // Upsert history items
        // We assume history item has an 'id' that matches the local ID or we use a composite key.
        // If local ID is UUID, we can use it directly.

        const { error } = await supabase
            .from('workout_history')
            .upsert(
                history.map(item => ({
                    id: item.id,
                    user_id: user.id,
                    performed_at: new Date(item.updatedAt).toISOString(), // Using updatedAt as performed_at for now
                    duration_seconds: 0, // Placeholder, need to calculate or pass
                    exercises: item, // Storing the whole log as JSON
                    updated_at: new Date().toISOString(),
                })) as any
            );

        if (error) throw error;
    }

    async restoreWorkoutHistory(): Promise<any[]> {
        const supabase = getSupabase();
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) throw new Error('User not authenticated');

        const { data, error } = await supabase
            .from('workout_history')
            .select('*')
            .eq('user_id', user.id);

        if (error) throw error;

        // Map back to local format
        return data.map((row: any) => row.exercises);
    }
}
