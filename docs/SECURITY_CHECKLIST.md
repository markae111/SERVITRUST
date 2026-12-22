# ServiTrust security checklist

The database enforces its own rules (see `supabase/migrations`, 244 automated checks). This list covers what the
database cannot: the Next.js app, dashboards, payments and business decisions. Work through it before going live.

## 1. How the money actually works (read this first)
- Flutterwave **split payments pay the vendor's share automatically** when Flutterwave settles. They do NOT hold money until the
  customer confirms the job. Do not use splits for ServiTrust's flow.
- ServiTrust's flow: the customer pays the full amount (price + 10% fee) into **ServiTrust's own Flutterwave balance**.
  After release, the server pays the vendor with the **Flutterwave Transfers API**, using `get_payout_target`, then calls
  `mark_payout` with the transfer reference.
- Transfers need a funded balance and, on live accounts, an IP allowlist. Vercel's IPs change, so use a static-IP proxy or a small
  server for payouts. Plan this early.
- Flutterwave charges fees on collection and on transfers. Revenue per job is 10% minus those costs. Model it before setting prices.
- **Holding customers' money may need a licence or a licensed escrow/settlement partner in Nigeria.** Get advice from a
  Nigerian fintech lawyer and Flutterwave before taking live payments. Test mode is safe.

## 2. Payments (server code)
- Never trust the browser or the redirect URL (`status=successful` in the query string means nothing).
- Always verify with Flutterwave's verify endpoint using the secret key. Check status, amount, currency and tx_ref, then call
  `record_verified_payment`. Handle every return value (paid, already_processed, amount_mismatch, not_payable,
  duplicate_payment, transaction_reused, previously_rejected, missing_transaction_id, unknown_reference).
- Webhook route: compare the `verif-hash` header to your secret hash with a constant-time comparison, respond 200 fast,
  and make processing idempotent (the database already is). Log and alert on any result other than paid or already_processed.
- Amounts come from `prepare_payment`, never from the client.
- Before every payout call `get_payout_target`. Only pay when `out_status = 'ready'`, then `mark_payout(..., 'paid', reference)`.
  On a failed transfer call `mark_payout(..., 'failed')`, and retry later.
- Bank accounts: resolve the account name with Flutterwave first, check it is sensibly close to the vendor's name, then call
  `set_vendor_bank_account` from a server route that has verified the signed-in vendor. Any change holds payouts for 24 hours.
- Use separate Flutterwave test and live keys, in separate environments.

## 3. Supabase dashboard settings
- Auth: **require email confirmation**. Set the Site URL and the redirect allow-list to your real domains only.
- Auth: minimum password length 8+, enable leaked-password protection if your plan has it, turn on **CAPTCHA** (Cloudflare Turnstile)
  for sign-up, login and password reset, and keep Supabase's rate limits on.
- Admins must use **MFA**. Never give admin rights through the app. Promote with SQL only.
- API settings: **Exposed schemas = `public` only**. Never expose `private` or `storage` tables beyond the defaults.
- Never put the secret key (`sb_secret_...`) in anything prefixed `NEXT_PUBLIC_`, in git, in logs or in chat.
- Turn on daily backups (and point-in-time recovery when you can afford it). Test a restore once.
- Enable `pg_cron` and schedule: `release_due_bookings` every 15 minutes, `expire_stale_requests` hourly, `flag_stale_paid_bookings`
  daily, `purge_old_notifications` daily. If the jobs stop, money stops flowing, so alert on failures.
- When an admin suspends an account, also **ban the user in Supabase Auth** (admin API) so open sessions end.

## 4. Next.js app rules
- Server code: use `supabase.auth.getUser()`, not `getSession()`, to decide who someone is.
- Check the user's role on the server for every admin and vendor route and server action. Hiding a menu is not security.
- Browser code uses only the publishable key. `select` explicit columns on `vendors` (never `*`). Private reasons come from
  `my_vendor_private()` and `admin_list_vendors()`.
- Render chat, reviews, bios and addresses as text. Never `dangerouslySetInnerHTML`. Set a Content-Security-Policy and the other
  security headers.
- Uploads: files go to `<user id>/<file name>` in these buckets: `vendor-documents` (private, show via short-lived signed URLs, admin
  and owner only), `vendor-photos` and `review-photos` (public). Check type and size on the client and trust only the bucket limits.
  Strip image metadata (GPS) before storing.
- Add rate limits on server routes (login, sign-up, payment start, webhook, uploads), for example with Upstash or Vercel.
- Do not log secrets, tokens, bank details or full phone numbers.
- Error messages from the database are written to be shown to people. Show them, but never show raw SQL errors.
- Keep dependencies updated and enable GitHub's Dependabot and secret scanning.

## 5. Business loopholes still open (your decisions)
| Risk | Today | Suggested action |
| --- | --- | --- |
| Taking the deal off-platform | Phone numbers, emails and links are blocked in chat until payment. People can still write numbers in words. | Accept some leakage. The real defence is value: payment protection, reviews, repeat-booking discounts. Report and ban cheaters. |
| Customer address is visible to a vendor as soon as they request | Needed to price the job. | Later: show only the area until payment, full address after. |
| Fake reviews and wash trading (own vendor and customer accounts) | Reviews need a paid, completed booking, so faking costs the 10% fee. Phone numbers are unique per account. | Add device or BVN checks if abuse appears. Watch for vendor/customer pairs repeating. |
| Editing or deleting a review (the UI promises 7 days) | No function yet. | Add `edit_review` and `delete_review` in a new migration when you build reviews. |
| Account deletion and data rights (Nigeria Data Protection Act) | No erase function. Financial records must be kept. | Add an `anonymize_account` function that removes personal data but keeps booking and payment records. |
| One admin can refund or release money | Every admin action is audited. | Require a second admin for large amounts once you have two admins. |
| Customer wants to cancel a paid job, or the vendor never shows | Open a dispute while paid, and an admin decides. A stale paid job is flagged after 3 days. | Add a clear cancel-with-refund rule to the Terms. |
| Fake or look-alike vendor names | Admin reviews every vendor and ID before approval. | Keep the checks strict. Reject names that copy another business or ServiTrust. |

## 6. Before real money
- [ ] Run the migration tests (`supabase/tests`). All pass.
- [ ] Test the full flow in Flutterwave test mode with their test cards, including a failed payment, a duplicate webhook and a wrong amount.
- [ ] Business registered, Flutterwave live account approved, legal advice on holding funds taken.
- [ ] Terms, Privacy Policy and the refund and dispute rules reviewed by a Nigerian lawyer.
- [ ] Admin accounts have MFA, backups are on, cron jobs are running and alerting.
- [ ] Try to break your own app: another user's booking ID, someone else's receipt, a vendor URL while pending, an admin URL as a customer.
