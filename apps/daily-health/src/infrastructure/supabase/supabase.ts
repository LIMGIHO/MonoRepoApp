import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../config/env';
import { supabase as sharedSupabase } from '@packages/lib';

// Initialize the shared Supabase client with app-specific credentials
export const supabase = sharedSupabase.initSupabase(SUPABASE_URL, SUPABASE_ANON_KEY);
