import { supabase } from '../../infrastructure/supabase/supabase';
import type { SupabaseProfile, SupabaseProfileSnapshot } from '../../domain/entities/supabaseProfile';

const PROFILE_FIELDS = 'user_id, data, is_premium, premium_until, updated_at';

const normalizeProfile = (row: any | null): SupabaseProfile | null => {
  if (!row) return null;
  return {
    user_id: row.user_id,
    data: row.data ?? null,
    is_premium: Boolean(row.is_premium),
    premium_until: row.premium_until ?? null,
    updated_at: row.updated_at ?? null,
  };
};

export const SupabaseProfileService = {
  async getCurrentUserId(): Promise<string | null> {
    const { data: { user } } = await supabase.auth.getUser();
    return user?.id ?? null;
  },

  // Legacy compatibility: currently 동일한 동작으로 fetchProfile만 수행
  async ensureProfile(initialNickname?: string | null): Promise<SupabaseProfileSnapshot> {
    return this.fetchProfile();
  },

  async fetchProfile(): Promise<SupabaseProfileSnapshot> {
    const userId = await this.getCurrentUserId();
    if (!userId) return { exists: false, profile: null };
    const { data, error } = await supabase
      .from('profiles')
      .select(PROFILE_FIELDS)
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') {
      throw error;
    }

    if (error && error.code === 'PGRST116') {
      return { exists: false, profile: null };
    }

    return { exists: true, profile: normalizeProfile(data) };
  },
};
