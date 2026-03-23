import { initSupabase } from '@packages/lib/supabase';

import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../config/env';

export const supabase = initSupabase(SUPABASE_URL, SUPABASE_ANON_KEY);
