# Server recipes (Next.js route handlers)

Starting points for Claude Code. Adjust to the real code. Check the current Flutterwave docs (https://developer.flutterwave.com) before relying on any endpoint detail. All of these run on the server only, using `SUPABASE_SECRET_KEY` and `FLW_SECRET_KEY`. Never expose either to the browser.

A server client with the secret key:

```ts
import { createClient } from '@supabase/supabase-js';
export const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
```

## 1. Suspend and reinstate an account (with Auth ban)
The database blocks a suspended person's actions, but their login session stays alive until the server bans them.

```ts
// POST /api/admin/suspend  { userId, suspend: boolean, reason }
// 1. Check the caller is an admin (read their profile with the normal user client, role = 'admin').
// 2. Call the database function AS THE ADMIN (user client), so the audit log names them:
await userClient.rpc('admin_set_user_suspension', { p_user: userId, p_suspend: suspend, p_reason: reason });
// 3. Then change the Auth ban with the secret-key client:
await admin.auth.admin.updateUserById(userId, { ban_duration: suspend ? '87600h' : 'none' });
```
If step 3 fails after step 2 succeeded, return an error and let the admin retry. The retry is safe. Same pattern for vendor-only suspension: `admin_set_vendor_suspension` needs no Auth ban (the customer side of that person still works).

## 2. Verify a Flutterwave payment (callback and webhook)
```ts
async function verifyAndRecord(txId: string) {
  const r = await fetch(`https://api.flutterwave.com/v3/transactions/${txId}/verify`, { headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` } });
  const j = await r.json();
  if (j.status !== 'success' || j.data?.status !== 'successful') return 'not_successful';
  const d = j.data;
  const { data } = await admin.rpc('record_verified_payment', { p_tx_ref: d.tx_ref, p_flw_tx_id: String(d.id), p_amount: d.amount, p_currency: d.currency, p_raw: j });
  return data; // paid | already_processed | amount_mismatch | not_payable | duplicate_payment | transaction_reused | previously_rejected | missing_transaction_id | unknown_reference
}
```
- The amount and currency come from Flutterwave's reply, never from the browser. The database compares them with what it expects.
- Webhook: reject the request unless header `verif-hash` equals `FLW_WEBHOOK_SECRET_HASH`. Then call `verifyAndRecord(body.data.id)`. Answer 200 quickly. The callback page and the webhook may both run: that is fine, the second gets `already_processed` or `transaction_reused`.
- `transaction_reused` means a competing request handled it. Re-read the booking and show its real status.

## 3. Save a vendor bank account
```ts
// 1. Resolve the name: POST https://api.flutterwave.com/v3/accounts/resolve  { account_number, account_bank }
// 2. Show the resolved name to the vendor to confirm it is theirs.
// 3. Save with the secret-key client:
await admin.rpc('set_vendor_bank_account', { p_vendor: vendorId, p_bank_code, p_account_number, p_account_name: resolvedName });
```
A bank change starts a 24 hour payout hold (get_payout_target returns `on_hold`).

## 4. Pay a vendor (payout job)
```ts
// For each released booking with payout_status 'none' or 'failed':
const { data: t } = await admin.rpc('get_payout_target', { p_booking: id });
// proceed only when t.out_status === 'ready'
// POST https://api.flutterwave.com/v3/transfers  { account_bank, account_number, amount, currency: 'NGN', reference: `ST-PAYOUT-${id}`, narration }
// Use a fixed reference per booking so a retry cannot pay twice.
// On success: await admin.rpc('mark_payout', { p_booking: id, p_status: 'paid', p_ref: reference });
// On failure: mark_payout(..., 'failed') then retry later.
```
Enable "Transfer via API" in the Flutterwave dashboard first. Same pattern for refunds with `mark_refund`. A different reference on an already paid booking is refused on purpose.

## 5. Webhook for transfers
Transfer results can arrive later. On a transfer webhook, check `verif-hash`, then confirm status with Flutterwave before calling `mark_payout`/`mark_refund`.

## 6. Vercel Cron fallback (only if pg_cron is unavailable)
`vercel.json`:
```json
{ "crons": [
  { "path": "/api/cron/release", "schedule": "*/15 * * * *" },
  { "path": "/api/cron/hourly",  "schedule": "0 * * * *" },
  { "path": "/api/cron/daily",   "schedule": "0 6 * * *" } ] }
```
Each route checks `Authorization: Bearer ${process.env.CRON_SECRET}` (Vercel sends it), then calls with the secret-key client: release -> `release_due_bookings`; hourly -> `expire_stale_requests`; daily -> `flag_stale_paid_bookings` and `purge_old_notifications`. Do not run both pg_cron and Vercel Cron.
