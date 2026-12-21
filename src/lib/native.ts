import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { StatusBar, Style } from '@capacitor/status-bar';
import { HotCodePush } from '@hotcodepush/capacitor-live-updates';
import { supabase } from './supabase';

export const isNative = Capacitor.isNativePlatform();
const rawUseKofi = (import.meta.env.use_kofi ?? import.meta.env.VITE_USE_KOFI) as string | undefined;
export const USE_KOFI = rawUseKofi?.trim().toLowerCase() !== 'false';
export const KOFI_URL = (import.meta.env.VITE_KOFI_URL as string | undefined) ?? 'https://ko-fi.com';
export const NATIVE_REDIRECT = (import.meta.env.VITE_NATIVE_REDIRECT as string | undefined) ?? 'com.javenly.greensteps://auth-callback';

export async function openExternal(url: string) {
  if (isNative) await Browser.open({ url });
  else window.open(url, '_blank', 'noopener');
}

export async function checkLiveUpdates() {
  if (!isNative) return null;
  try {
    return await HotCodePush.sync();
  } catch {
    return null;
  }
}

export async function initNative() {
  if (!isNative) return;
  try {
    await StatusBar.setStyle({ style: Style.Light });
    await StatusBar.setBackgroundColor({ color: '#fbfaf5' });
  } catch { /* iOS ignores background colour */ }

  // Complete OAuth: the system browser hands control back through our deep link.
  App.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith(NATIVE_REDIRECT)) return;
    try { await Browser.close(); } catch { /* already closed */ }
    const parsed = new URL(url.replace('#', '?'));
    const code = parsed.searchParams.get('code');
    if (code) await supabase.auth.exchangeCodeForSession(code);
  });
}
