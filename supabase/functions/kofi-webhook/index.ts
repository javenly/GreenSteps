// Supabase Edge Function: Ko-fi Webhook Receiver
// Deploy with: supabase functions deploy kofi-webhook --no-verify-jwt
// Set secret:  supabase secrets set KOFI_VERIFICATION_TOKEN=your-kofi-token
//
// Ko-fi sends POST application/x-www-form-urlencoded with a `data` field containing JSON:
// { verification_token, message_id, timestamp, type, from_name, amount, currency, kofi_transaction_id, ... }

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface KofiPayload {
  verification_token?: string;
  message_id?: string;
  type?: string;
  from_name?: string;
  amount?: string;
  currency?: string;
  kofi_transaction_id?: string;
}

const SUPPORTER_TITLE_ID = 'kofi_supporter';

Deno.serve(async (req) => {
  if (Deno.env.get('use_kofi')?.trim().toLowerCase() === 'false') {
    return new Response('Ko-fi integration disabled', { status: 404 });
  }

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  const expectedToken = Deno.env.get('KOFI_VERIFICATION_TOKEN');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!expectedToken || !supabaseUrl || !serviceKey) {
    return new Response('Server not configured', { status: 500 });
  }

  let payload: KofiPayload;
  try {
    const bodyText = await req.text();
    const params = new URLSearchParams(bodyText);
    const rawData = params.get('data');
    if (!rawData) {
      return new Response('Missing data field', { status: 400 });
    }
    payload = JSON.parse(rawData) as KofiPayload;
  } catch {
    return new Response('Invalid payload', { status: 400 });
  }

  if (payload.verification_token !== expectedToken) {
    return new Response('Unauthorized', { status: 401 });
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  // Normalize supporter name to match app username (lowercase, no leading @)
  const rawName = (payload.from_name ?? '').trim();
  const normalizedUsername = rawName.replace(/^@/, '').toLowerCase();

  let matchedUserId: string | null = null;
  if (normalizedUsername) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('username', normalizedUsername)
      .maybeSingle();

    if (profile?.id) {
      matchedUserId = profile.id as string;
      await supabase
        .from('user_titles')
        .upsert(
          { user_id: matchedUserId, title_id: SUPPORTER_TITLE_ID },
          { onConflict: 'user_id,title_id', ignoreDuplicates: true },
        );
    }
  }

  const txId = payload.kofi_transaction_id || payload.message_id || crypto.randomUUID();
  await supabase
    .from('kofi_donations')
    .upsert(
      {
        kofi_transaction_id: txId,
        from_name: rawName,
        matched_user_id: matchedUserId,
        type: payload.type ?? 'Donation',
        amount: payload.amount ?? null,
        currency: payload.currency ?? null,
      },
      { onConflict: 'kofi_transaction_id', ignoreDuplicates: true },
    );

  // Always return 200 OK so Ko-fi marks the webhook delivered
  return new Response(JSON.stringify({ ok: true, matched: Boolean(matchedUserId) }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
