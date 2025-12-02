import { createClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';

// These should be passed from the app or loaded from a config
// For now, we'll export a function to initialize or just export the client if we assume env vars are available globally or passed in.
// A better pattern for a shared lib is to export a setup function or a singleton that is initialized by the app.

let supabaseInstance: ReturnType<typeof createClient> | null = null;

export const initSupabase = (url: string, key: string) => {
    if (supabaseInstance) return supabaseInstance;

    supabaseInstance = createClient(url, key, {
        auth: {
            storage: AsyncStorage,
            autoRefreshToken: true,
            persistSession: true,
            detectSessionInUrl: false,
        },
    });
    return supabaseInstance;
};

export const getSupabase = () => {
    if (!supabaseInstance) {
        throw new Error('Supabase not initialized. Call initSupabase first.');
    }
    return supabaseInstance;
};
