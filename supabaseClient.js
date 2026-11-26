import { createClient } from '@supabase/supabase-js';

let cachedClient = null;
let cachedKey = '';

export function getSupabaseClient() {
  const url = localStorage.getItem('pro_sb_url') || import.meta.env.VITE_SUPABASE_URL || '';
  const key = localStorage.getItem('pro_sb_key') || import.meta.env.VITE_SUPABASE_ANON_KEY || '';
  if (!url || !key) return null;
  const sig = `${url}|${key}`;
  if (cachedClient && cachedKey === sig) return cachedClient;
  cachedClient = createClient(url, key);
  cachedKey = sig;
  return cachedClient;
}
