import { AppStorage } from '../../infrastructure/storage/appStorage';
import { SupabaseService } from '@packages/lib';

export class HistorySyncService {
    private supabaseService: SupabaseService;

    constructor() {
        this.supabaseService = new SupabaseService();
    }

    async syncToCloud(userId?: string | null): Promise<void> {
        try {
            // 1. Fetch all local workout sessions
            const sessions = await AppStorage.getWorkoutSessions(userId ?? undefined);

            if (sessions.length === 0) {
                console.log('No local sessions to sync.');
                return;
            }

            // 2. Upload to Supabase
            await this.supabaseService.syncWorkoutHistory(sessions);
            console.log(`Successfully synced ${sessions.length} sessions to cloud.`);
        } catch (error) {
            console.error('Failed to sync to cloud:', error);
            throw error;
        }
    }

    async restoreFromCloud(userId?: string | null): Promise<void> {
        try {
            // 1. Fetch history from Supabase
            const cloudHistory = await this.supabaseService.restoreWorkoutHistory();

            if (cloudHistory.length === 0) {
                console.log('No cloud history to restore.');
                return;
            }

            // 2. Save to local storage
            // Note: This might overwrite existing local data with same IDs
            for (const session of cloudHistory) {
                await AppStorage.saveWorkoutSession(session, userId ?? undefined);
            }
            console.log(`Successfully restored ${cloudHistory.length} sessions from cloud.`);
        } catch (error) {
            console.error('Failed to restore from cloud:', error);
            throw error;
        }
    }
}
