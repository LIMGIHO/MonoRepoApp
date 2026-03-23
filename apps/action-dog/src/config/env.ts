import Constants from 'expo-constants';

const DEFAULT_SUPABASE_URL = 'https://tpmnxbvhcebwlunfayll.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRwbW54YnZoY2Vid2x1bmZheWxsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQzMjkwODksImV4cCI6MjA3OTkwNTA4OX0.Xzspv_VEKdJF1DNnh9vSri6sFWd7hHYqm6Pyy_wV66s';

type ExtraConfig = {
  supabase?: {
    url?: string;
    anonKey?: string;
  };
};

const extra = (Constants.expoConfig?.extra ?? {}) as ExtraConfig;

export const SUPABASE_URL = extra.supabase?.url?.trim() || process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
export const SUPABASE_ANON_KEY =
  extra.supabase?.anonKey?.trim() ||
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
  DEFAULT_SUPABASE_ANON_KEY;
