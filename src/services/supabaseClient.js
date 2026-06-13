// ==========================================================================
// EcoStep – Supabase Real-Time Data Layer
// Provides a configured client, a live feed reader, and an eco-win logger.
// ==========================================================================

import { createClient } from '@supabase/supabase-js';

// Safe environment variable checking for both Vite and native browser runtime
let SUPABASE_URL = null;
let SUPABASE_ANON_KEY = null;

try {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
    SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
  }
} catch (e) {
  // Gracefully handle environments without import.meta.env
}

// Initialise once; gracefully handle missing credentials in dev mode.
let supabase = null;

if (SUPABASE_URL && SUPABASE_ANON_KEY &&
    !SUPABASE_URL.includes('your-project-id')) {
  supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} else {
  console.info(
    '[EcoStep] Supabase credentials not configured. ' +
    'Live feed and eco-win logging are disabled. ' +
    'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.'
  );
}

export { supabase };

/**
 * Fetch the 10 most recent eco-action entries from the live feed.
 * @returns {Promise<{data: Array|null, error: object|null}>}
 */
export async function getLiveFeed() {
  if (!supabase) return { data: null, error: { message: 'Supabase not configured.' } };

  const { data, error } = await supabase
    .from('eco_actions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(10);

  return { data, error };
}

/**
 * Insert a completed eco-win action into the live feed.
 * @param {string} username   - Display name of the user.
 * @param {string} actionText - Description of the eco action taken.
 * @param {number} co2Saved   - Kilograms of CO₂ avoided.
 * @returns {Promise<{data: object|null, error: object|null}>}
 */
export async function logEcoWin(username, actionText, co2Saved) {
  if (!supabase) return { data: null, error: { message: 'Supabase not configured.' } };

  const { data, error } = await supabase
    .from('eco_actions')
    .insert([{ username, action_text: actionText, co2_saved: co2Saved }]);

  return { data, error };
}
