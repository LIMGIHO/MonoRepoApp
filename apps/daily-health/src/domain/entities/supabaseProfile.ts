export type SupabaseProfile = {
  user_id: string;
  data: {
    nickname?: string | null;
    heightCm?: number | null;
    weightKg?: number | null;
    bodyFatPercent?: number | null;
    restingHeartRate?: number | null;
    [key: string]: unknown;
  } | null;
  is_premium: boolean;
  premium_until: string | null;
  updated_at: number | string | null;
};

export type SupabaseProfileSnapshot = {
  exists: boolean;
  profile: SupabaseProfile | null;
};

export type SupabaseProfileUpdate = {
  nickname?: string;
  isPremium?: boolean;
  premiumUntil?: string | null;
};
