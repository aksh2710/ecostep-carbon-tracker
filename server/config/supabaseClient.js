// ==========================================================================
// EcoStep Backend – Supabase Client Configurations
// ==========================================================================
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
// Use service role key if available for administrative tasks, fallback to public anon
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

let supabase = null;

if (SUPABASE_URL && SUPABASE_KEY && 
    !SUPABASE_URL.includes('your-project-id') && 
    !SUPABASE_KEY.includes('your-anon-public-key')) {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
} else {
  console.warn(
    '[EcoStep Server] Supabase environment variables are missing or default placeholders. ' +
    'Backend DB operations will fail. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your env configuration.'
  );
}

export { supabase };
