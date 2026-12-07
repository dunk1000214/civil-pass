import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { WorkbenchState } from '../types';
import { normalizeState } from './srs';

const SUPABASE_CONFIG_KEY = 'civil_pass_supabase_cfg_v1';

export interface SupabaseRuntimeConfig {
  url: string;
  anonKey: string;
  source: 'env' | 'local' | 'none';
}

export function getSupabaseConfig(): SupabaseRuntimeConfig {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey, source: 'env' };
  }
  try {
    const raw = localStorage.getItem(SUPABASE_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { url?: string; anonKey?: string };
      if (parsed.url && parsed.anonKey) {
        return { url: parsed.url.trim(), anonKey: parsed.anonKey.trim(), source: 'local' };
      }
    }
  } catch {
    // ignore
  }
  return { url: '', anonKey: '', source: 'none' };
}

export function saveLocalSupabaseConfig(url: string, anonKey: string): void {
  localStorage.setItem(
    SUPABASE_CONFIG_KEY,
    JSON.stringify({ url: url.trim(), anonKey: anonKey.trim() })
  );
  cachedClient = null;
}

export function clearLocalSupabaseConfig(): void {
  localStorage.removeItem(SUPABASE_CONFIG_KEY);
  cachedClient = null;
}

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient) return cachedClient;
  const cfg = getSupabaseConfig();
  if (!cfg.url || !cfg.anonKey) return null;
  cachedClient = createClient(cfg.url, cfg.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true
    }
  });
  return cachedClient;
}

export async function getCurrentUser(): Promise<User | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const { data } = await client.auth.getUser();
  return data.user ?? null;
}

export async function pullCloudState(userId: string): Promise<{
  state: WorkbenchState | null;
  updatedAt: string | null;
  error: string | null;
}> {
  const client = getSupabaseClient();
  if (!client) return { state: null, updatedAt: null, error: '尚未設定 Supabase' };

  const { data, error } = await client
    .from('civil_pass_state')
    .select('payload, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    return { state: null, updatedAt: null, error: error.message };
  }
  if (!data || !data.payload) {
    return { state: null, updatedAt: null, error: null };
  }
  return {
    state: normalizeState(data.payload as WorkbenchState),
    updatedAt: (data.updated_at as string) || null,
    error: null
  };
}

export async function pushCloudState(
  userId: string,
  state: WorkbenchState
): Promise<{ error: string | null }> {
  const client = getSupabaseClient();
  if (!client) return { error: '尚未設定 Supabase' };

  const { error } = await client.from('civil_pass_state').upsert(
    {
      user_id: userId,
      payload: state,
      updated_at: state.updatedAt || new Date().toISOString()
    },
    { onConflict: 'user_id' }
  );

  return { error: error ? error.message : null };
}
