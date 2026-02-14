import { supabase } from '../../infrastructure/supabase/supabase';
import type { SupabaseProfile, SupabaseProfileSnapshot } from '../../domain/entities/supabaseProfile';

const PROFILE_FIELDS_BY_USER_ID = 'user_id, email, data, is_premium, premium_until, updated_at';
const PROFILE_FIELDS_BY_ID = 'id, email, data, is_premium, premium_until, updated_at';

const isMissingColumnError = (error: any): boolean => {
  const message = typeof error?.message === 'string' ? error.message : '';
  return error?.code === '42703' || /column .* does not exist/i.test(message);
};

const isRowLevelSecurityError = (error: any): boolean => {
  const message = typeof error?.message === 'string' ? error.message : '';
  return error?.code === '42501' || /row-level security/i.test(message);
};

const normalizeProfile = (row: any | null): SupabaseProfile | null => {
  if (!row) return null;
  return {
    user_id: row.user_id ?? row.id,
    email: row.email ?? null,
    data: row.data ?? null,
    is_premium: Boolean(row.is_premium),
    premium_until: row.premium_until ?? null,
    updated_at: row.updated_at ?? null,
  };
};

type ProfileUpsertPayload = {
  email?: string | null;
  is_premium?: boolean;
  premium_until?: string | null;
  data?: Record<string, unknown> | null;
  updated_at?: number;
};

const tryUpsertProfile = async (
  userId: string,
  payload: ProfileUpsertPayload,
  column: 'user_id' | 'id'
): Promise<void> => {
  const { error } = await (supabase as any)
    .from('profiles')
    .upsert({
      [column]: userId,
      ...payload,
    });

  if (error) {
    throw error;
  }
};

export const SupabaseProfileService = {
  async getCurrentUserId(): Promise<string | null> {
    const { data: { user } } = await supabase.auth.getUser();
    return user?.id ?? null;
  },

  async ensureProfile(initialNickname?: string | null): Promise<SupabaseProfileSnapshot> {
    const snapshot = await this.fetchProfile();
    if (snapshot.exists) {
      return snapshot;
    }
    const userId = await this.getCurrentUserId();
    if (!userId) {
      return snapshot;
    }
    const nickname = initialNickname?.trim() || '사용자';
    try {
      await this.upsertProfile(userId, {
        data: { nickname },
        updated_at: Date.now(),
      });
    } catch (error) {
      console.warn('[SupabaseProfileService] ensureProfile upsert failed', error);
    }
    return this.fetchProfile();
  },

  async fetchProfile(): Promise<SupabaseProfileSnapshot> {
    const userId = await this.getCurrentUserId();
    if (!userId) return { exists: false, profile: null };

    const fetchByColumn = async (
      column: 'user_id' | 'id',
      fields: string
    ): Promise<{ snapshot: SupabaseProfileSnapshot; missingColumn: boolean }> => {
      const { data, error } = await supabase
        .from('profiles')
        .select(fields)
        .eq(column, userId)
        .order('updated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        if (error.code === 'PGRST116') {
          return { snapshot: { exists: false, profile: null }, missingColumn: false };
        }
        if (isMissingColumnError(error)) {
          return { snapshot: { exists: false, profile: null }, missingColumn: true };
        }
        throw error;
      }

      return { snapshot: { exists: true, profile: normalizeProfile(data) }, missingColumn: false };
    };

    const byUserId = await fetchByColumn('user_id', PROFILE_FIELDS_BY_USER_ID);
    if (byUserId.snapshot.exists) {
      return byUserId.snapshot;
    }

    const byId = await fetchByColumn('id', PROFILE_FIELDS_BY_ID);
    if (byId.snapshot.exists) {
      return byId.snapshot;
    }

    if (!byUserId.missingColumn) {
      return byUserId.snapshot;
    }

    return byId.snapshot;
  },

  async upsertProfile(userId: string, payload: ProfileUpsertPayload): Promise<void> {
    try {
      await tryUpsertProfile(userId, payload, 'user_id');
      return;
    } catch (error) {
      if (isMissingColumnError(error) || isRowLevelSecurityError(error)) {
        await tryUpsertProfile(userId, payload, 'id');
        return;
      }
      throw error;
    }
  },

  async updatePremiumStatus(
    userId: string,
    isPremium: boolean,
    premiumUntil: string | null,
    data?: Record<string, unknown> | null
  ): Promise<void> {
    let mergedData: Record<string, unknown> | null = data ?? null;
    if (data) {
      try {
        const snapshot = await this.fetchProfile();
        const existing = snapshot.profile?.data ?? null;
        if (existing) {
          mergedData = { ...existing, ...data };
        }
      } catch (error) {
        console.warn('[SupabaseProfileService] updatePremiumStatus fetch failed', error);
      }
    }
    await this.upsertProfile(userId, {
      is_premium: isPremium,
      premium_until: premiumUntil,
      data: mergedData,
      updated_at: Date.now(),
    });
  },

  async updateEmail(userId: string, email: string): Promise<void> {
    const tryUpdate = async (column: 'user_id' | 'id'): Promise<void> => {
      const { error } = await (supabase as any)
        .from('profiles')
        .update({ email, updated_at: Date.now() })
        .eq(column, userId);
      if (error) {
        throw error;
      }
    };

    try {
      await tryUpdate('user_id');
      return;
    } catch (error) {
      if (isMissingColumnError(error) || isRowLevelSecurityError(error)) {
        await tryUpdate('id');
        return;
      }
      throw error;
    }
  },
};
