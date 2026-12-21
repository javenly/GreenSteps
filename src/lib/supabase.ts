import { createClient } from '@supabase/supabase-js';
import { Capacitor } from '@capacitor/core';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isConfigured = Boolean(
  url &&
    publishableKey &&
    !url.includes('YOUR-PROJECT') &&
    !publishableKey.includes('YOUR_KEY'),
);

export const supabase = createClient(
  url ?? 'http://localhost:54321',
  publishableKey ?? 'sb_publishable_missing',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      flowType: 'pkce',
      detectSessionInUrl: !Capacitor.isNativePlatform(),
    },
    realtime: { params: { eventsPerSecond: 5 } },
  },
);

export function errMsg(e: unknown): string {
  if (!e) return 'Something went wrong';
  if (typeof e === 'string') return e;
  const m = (e as { message?: string }).message;
  return m ?? 'Something went wrong';
}
