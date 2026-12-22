# ServiTrust: project instructions for Claude

ServiTrust is a marketplace in Nigeria that connects local service vendors (plumbers, electricians, cleaners, etc.) with customers. Customers offer a price, vendors accept or counter, ServiTrust holds the payment until the job is confirmed.

## Stack
- Next.js (App Router, TypeScript) + Tailwind
- Supabase: Postgres, Auth, Storage, Realtime (chat and notifications)
- Flutterwave: payments (test mode first)
- Hosting: Vercel

## Wording rules (strict)
- Always say **vendor** and **customer**. Never "provider" or "user" in anything the person sees.
- Status is never shown by colour alone. Always pair colour with a label or icon.
- Money is in Naira (₦), shown like ₦12,500. Offers, quotes, prices and fees are stored as whole-Naira integers, never floats. The payments table stores exactly what Flutterwave reported (numeric) so it can be audited.

## Design source of truth
The clickable prototype is in `/prototype` (55 `.dc.html` pages, `servitrust.tokens.css` holds colours, type and spacing). Match its layout, copy and tokens. Rebuild each page as a React component; do not copy the prototype's runtime. Read `docs/FLOW.md` for behaviour and `HANDOFF.md` in the prototype if present.

## Roles
- `customer`, `vendor`, `admin`. Enforce with Supabase Row Level Security, never only in the UI.
- A vendor has `status`: `pending`, `approved`, `rejected`.
  - `pending`: can edit their profile only. Menu items except Profile show a lock icon and a "This opens after approval" screen.
  - `rejected`: shows "Your application needs changes" with the admin's reason, and can resubmit.
  - Only `approved` vendors appear in search and can receive bookings.

## Booking and price flow (do not change without asking)
1. Vendor profile and search show a **starting price**. The Booking page does not.
2. Customer describes the problem (required) and offers a price (required).
3. Vendor can **accept**, **counter once**, or **decline**.
4. If countered, the customer **accepts** or **declines**. No second counter.
5. Customer may **withdraw** until the vendor has replied.
6. On agreement the chat unlocks for free text. Before agreement, chat is structured cards only.
7. Customer pays: agreed price + **10% service fee**. ServiTrust holds the money.
8. Vendor marks the job complete.
9. Customer confirms within 24 hours, otherwise payout is released automatically.
10. Customer can report a problem instead, which opens a dispute and freezes the payout.

Booking statuses: `requested`, `quoted`, `agreed`, `paid`, `complete`, `declined`, `withdrawn`, `disputed`, `released`.

## Payments rules
- The Flutterwave **public** key may be used in the browser (`NEXT_PUBLIC_FLW_PUBLIC_KEY`).
- The **secret** key lives only in server env vars. Never put it in client code, commits, logs or chat.
- Never trust the browser for payment success. Verify every transaction server-side with Flutterwave's verify endpoint, and also handle the webhook (check the `verif-hash` header). Make handlers idempotent.
- Compute the amount and the fee on the server from the booking row, never from client input.

## Database rules (already built in supabase/migrations, keep them)
- Clients can never write sensitive columns (role, vendor status, booking status, prices, fees, payment fields). Column-level grants enforce this.
- Every state change is a SECURITY DEFINER function called with `supabase.rpc(...)`: create_booking, vendor_accept_offer, vendor_counter_offer, vendor_decline_request, customer_respond_quote, withdraw_booking, prepare_payment, vendor_mark_complete, customer_confirm_job, open_dispute, submit_review, reply_to_review, submit_vendor_for_review, admin_review_vendor, admin_set_vendor_suspension, admin_set_user_suspension, admin_resolve_dispute. Call these; do not write to the tables directly.
- Notifications, system chat messages and audit entries are written by those functions automatically. Do not duplicate them in app code.
- Server-only functions (never call from the browser, use the Supabase secret key in a Next.js route): record_verified_payment, mark_payout(booking, status, ref), mark_refund(booking, status, ref), set_vendor_bank_account, get_payout_target, release_due_bookings, expire_stale_requests, flag_stale_paid_bookings, purge_old_notifications.
- Payment flow: browser calls prepare_payment (database decides amount and tx_ref) -> Flutterwave Inline -> server route verifies with Flutterwave's verify API (status, amount, currency, tx_ref) -> server calls record_verified_payment. Handle the webhook the same way. Check its return value: paid, already_processed, amount_mismatch, not_payable, duplicate_payment, transaction_reused, previously_rejected, missing_transaction_id, unknown_reference. Anything other than paid or already_processed needs logging and, for the last six, admin attention. A Flutterwave transaction id is single-use across all bookings.
- 0006 schedules these with pg_cron (verify with admin_cron_status()); fallback is Vercel Cron, see docs/SERVER_RECIPES.md. Jobs: release_due_bookings (every 15 min), expire_stale_requests (hourly), flag_stale_paid_bookings (daily), purge_old_notifications (daily).
- Payouts: money is collected into ServiTrust's own Flutterwave balance (NOT split payments, which would pay the vendor immediately). To pay a vendor, the server calls get_payout_target(booking). Only when out_status is 'ready' does it send a Flutterwave transfer, then mark_payout(booking, 'paid', transfer_ref). Bank accounts are saved only by the server via set_vendor_bank_account after Flutterwave resolves the account name, and any change holds payouts for 24 hours. Refunds: send via Flutterwave, then mark_refund(booking, 'refunded', ref). Paid and refunded are final, retries are idempotent.
- Internal helpers live in the `private` schema, which clients cannot call. Every function uses `set search_path = ''` and fully qualified names (public.bookings, private.notify). Keep it that way in new functions.
- Never edit a migration that has been applied. Add a new numbered file (0012_..., 0013_...). Current files: 0001_init, 0002_functions, 0003_hardening, 0004_security_and_payment_fixes, 0005_loophole_fixes, 0006_final_checks, 0007_trust_score_scope_proof, 0008_warranty_claims, 0009_reliability_score_work_history, 0010_work_history_private, 0011_vendor_photo, 0012_offer_range. The next new file is 0013.
- A trigger on bookings rejects invalid status moves and freezes offer, counter and agreed price. If you add a status or a transition, update `private.guard_booking_update` in a new migration.
- Pending vendors can edit their profile only. Services and opening hours need approval.
- There are two separate suspension switches. `profiles.suspended` is the person's account (admin_set_user_suspension). `vendors.suspended` is the vendor business (admin_set_vendor_suspension). Reinstating one never reinstates the other. A vendor is visible and bookable only when approved, not business-suspended and not account-suspended. Suspended accounts cannot write anything, and a suspended vendor cannot complete jobs, reply to reviews or edit the profile.
- Phone numbers live in `profile_contacts` (format +234..., unique per account) and are visible to the other party only once the booking is PAID. Until payment, chat blocks phone numbers, emails, links and app names, and is rate limited. Names are visible to the booking parties from the first request.
- Time windows: `respond_by` (vendor has 24h to reply, customer 24h to answer a counter) and `pay_by` (24h after the price is agreed). expire_stale_requests() expires all three cases.
- When suspending an account, the Next.js server must also ban the user in Supabase Auth (admin API, ban_duration) so existing sessions stop working. The database blocks actions, the ban ends the session.
- Every new table needs explicit grants and RLS, because new tables start with no client access. Policies must never select from their own table (use a SECURITY DEFINER helper instead).
- After any migration change run `node supabase/tests/smoke.mjs supabase/migrations`. All tests must pass.

- Never `select *` on `vendors` from the browser: internal columns (rejection and suspension reasons, reviewer) are not readable by clients. Vendors read their own through `my_vendor_private()`, admins through `admin_list_vendors()`.
- A vendor must upload an ID (vendor_documents, files in the private `vendor-documents` bucket under `<user id>/`) before submit_vendor_for_review works.
- A job can only be marked complete once its scheduled time has started. Accepting, answering or paying a booking whose time has passed is refused. Offers must be within the min/max in `settings`, and customers have caps on open requests (settings: max_open_bookings, max_open_per_vendor).
- Read docs/SECURITY_CHECKLIST.md before building payments, uploads or admin features.

## Trust Score, Agreed Scope and Proof of Work (migration 0007; the Trust Score itself was replaced by 0009, see below)
These are the project's distinctive features. Build them carefully and show them clearly in the UI.
- **Trust Score**: superseded by migration 0009 (see the 0009 section). Do not use the old breakdown keys.
- **Agreed Scope**: while a booking is 'requested', either party can call `add_scope_item(booking, text)` and remove their own items with `remove_scope_item(id)` (max 10 items). It locks when the vendor accepts or counters. Show it as a checklist on the booking page and on the request form ("What does this job include?"). Read from `booking_scope_items`.
- **Proof of Work**: while a booking is 'paid', the vendor uploads before and after photos to the private bucket `job-proofs` at the path `<vendor id>/<booking id>/<file name>`, then calls `add_job_proof(booking, 'before'|'after', path)`. Show photos to the booking's user and vendor with signed URLs (read from `booking_proofs`). Evidence is never edited or deleted. The admin dispute screen calls `admin_booking_evidence(booking)` and shows the scope and photos beside the dispute.
- Setting `require_completion_proof` (table `settings`): set it to 'true' in the admin Settings screen before the demo so a vendor cannot mark a job complete without an after photo. Default is 'false'.
- Wording: the app says "customer" and "vendor"; the written report says "user" and "vendor".

## Service Warranty and Complaints (migration 0008)
- **Warranty per service**: the vendor types any number of days (0 to 365, 0 = no warranty) in `vendor_services.warranty_days`, and an optional `included` list that pre-fills the job scope on the booking form. Show the warranty on the vendor profile service list and on the booking form.
- The warranty is copied to the booking when it is paid (`bookings.warranty_days`) and starts when it is released (`bookings.warranty_until`). It is automatic: no extra step for the customer.
- **Claims** (table `warranty_claims`): customer calls `open_warranty_claim(booking, reason, details)` (reason: same_problem, new_fault, incomplete, other; photos optional, one active claim per job). The vendor has 3 days: `vendor_respond_claim(claim, text)` marks it fixed. Customer then calls `customer_review_fix(claim, true|false)`; false sends it to an admin. Admin calls `admin_open_claims()` and `admin_resolve_claim(claim, upheld, note)`. `expire_warranty_claims()` (cron, service role only) marks unanswered claims 'ignored'.
- **Remedy is rework only.** No refund for warranty claims in this version (future work: hold back part of the payout).
- **Claims and the score**: since 0009 warranty claims no longer change the Trust Score. They are shown in the warranty details and claim history only.
- Never compute any of this in the client. Never show status by colour alone.

## Engineering rules
- Work in small steps. After each stage, run lint, type-check and the app, then summarise what changed.
- Ask before adding a new paid service or a big dependency.
- Write migrations as numbered SQL files in `supabase/migrations`. Never edit the database by hand without recording it.
- Every table has RLS on. Write a policy for each role and test it.
- Admin actions (approve, reject, suspend, resolve dispute) must write a row to `audit_log`.
- Keep `.env.local` out of git. Update `.env.example` whenever a variable is added.

## Loading, error and slow-network states (build these, do not forget)
Add them only where a real wait happens, as in real-world apps. Not every click needs one.
- **Needs a loading state:** login, sign-up, forgot and reset password, verify code, submit booking request, send offer, vendor accept, counter or decline, customer accept, Flutterwave checkout and the post-payment check, mark job complete, confirm job, submit review or report, admin approve, reject and resolve, image uploads, and first load of lists (search, bookings, messages, notifications, earnings).
- **Does not need one:** tabs, filters on data already loaded, opening a menu, simple navigation.
- Buttons: show a spinner and a label like "Signing in…", and disable the button so a double tap cannot submit twice. This matters most for payments.
- Lists and pages: skeleton placeholders, not a blank screen.
- Failures and slow networks (many users are on mobile data): a clear message with a Retry button, and a "taking longer than usual" note after about 5 seconds.
- Payment: after Flutterwave returns, show "Confirming your payment…" and only show success once the server has verified it.
- Chat: show "Sending…", then delivered, with Retry if it fails.
- Announce loading and errors to screen readers (aria-busy, role="status"), and never use colour alone.

## Known gaps from the prototype to build for real
- Real audit log entries on approve and reject
- Suspend actually blocks login and hides the vendor
- Admin dashboard lists the pending verification queue
- Vendor decline reason is shown to the customer
- Availability hours match the profile hours (one source of truth)
- Payments, booking state and vendor status live in the database, not browser storage

## Build order
1. Project setup, auth, roles, vendor approval lock
2. Vendor profile, services, availability, search
3. Booking, offer and counter chat (Realtime)
4. Flutterwave test payment, 10% fee, escrow-style hold, release
5. Reviews, reports and disputes, notifications
6. Admin: verification, vendors, bookings, disputes, audit log, settings
7. Polish, accessibility pass, go-live checklist

## Server recipes
Read docs/SERVER_RECIPES.md before writing the payment, payout, bank-account and suspension routes. Check the current Flutterwave docs before relying on any endpoint detail. Suspending an account must also ban the Supabase Auth user (admin.updateUserById), reinstating must unban. Payout/refund references are final once paid and unique per booking.

## Provider Reliability Assessment and Digital Service History (migration 0009)
These are two of the report's three distinctive features (the third is warranty and complaints, 0008). Wording in the app: "customer" and "vendor".
- **Trust Score has five measures**, from recorded activity only: customer satisfaction (average rating, 30 points), booking completion (20), on-time arrivals (20), response rate (15) and jobs not cancelled by the vendor (15). Warranty terms, proof photos and complaint outcomes are NOT part of the score. Call `vendor_trust(vendor_id)` (public, jsonb). It returns `label`, `score`, `finished_jobs`, `completed_jobs`, `avg_rating`, `review_count`, `completion_percent`, `on_time_percent`, `response_percent`, `not_cancelled_percent`. Vendors with fewer than 3 finished jobs show 'New' with no number. Show the ring or number, the label, and five tiles (value, detail, bar). Never show status by colour alone. Never compute the score in the client.
- **Recorded facts**: `bookings.vendor_responded_at` is set automatically by a trigger on the vendor's first reply (accept, counter or decline); a reply within 2 hours counts as fast. `bookings.arrived_at` is set by `vendor_mark_arrived(booking)` (paid booking, from 2 hours before the scheduled time); on time means up to 15 minutes after the scheduled time, and a job with no arrival record counts as late, so the vendor screen must show an 'I have arrived' button. `vendor_cancel_job(booking, reason)` lets a vendor cancel an agreed or paid job (reason of at least 5 characters). A paid job becomes `refunded` with `refund_status = 'pending'`: the server then sends the Flutterwave refund and calls `mark_refund`. An agreed job becomes `expired`. Both are recorded in `vendor_cancelled_at`.
- **Digital Service History** (private, migration 0010): `vendor_work_history(vendor_id, limit)` returns a jsonb array, newest first, max 20, of the vendor's finished jobs without a dispute: `booking`, `service`, `date`, `price`, `photos` (count) and `confirmed_by` ('customer' or 'automatic'). ONLY the vendor it belongs to and admins can call it (everyone else gets 'Not allowed'; anonymous gets permission denied). Customers must never see it. Show it as 'Your work history' on the vendor dashboard and as 'Vendor work history' (with a vendor picker) on the admin Vendors screen. Do not put it on the public vendor profile. Text for the confirmation column, not colour only. The proof photos stay private to the booking's parties and admin.
- Vendor screens to add: 'I have arrived' on a paid booking, and 'Cancel this job' with a reason box (warn that it lowers the Trust Score and the customer is refunded).

## Vendor screens for arrival and cancelling (matches the prototype)
On the vendor booking detail page, for a paid booking:
- **I have arrived** button calls `vendor_mark_arrived(booking)`. Show 'Arrival recorded' afterwards. It works from 2 hours before the booked time. On time means up to 15 minutes after.
- **Cancel this job** opens a dialog that asks for a reason (at least 5 characters, same rule as the database) and warns that it counts against the Trust Score and the customer is refunded in full. It calls `vendor_cancel_job(booking, reason)`. A paid job becomes refunded with refund_status 'pending'; an agreed but unpaid job just expires.
- The customer's booking then shows 'Cancelled by vendor, refunded' with the reason. Never rely on colour alone for the status.

## Vendor display picture (migration 0011)
- The file goes in the PUBLIC bucket `vendor-photos` at `<vendor id>/<file name>` (JPG, PNG or WebP, up to 5 MB). Use a new file name on every upload (for example with a timestamp), then delete the old file.
- `vendors.photo_path` stores the path (it must start with the vendor's own id). Anyone can read it; only the vendor writes it. Show the picture with `supabase.storage.from('vendor-photos').getPublicUrl(path)`. With no picture, show the initials.
- Show it on the vendor's own screens, in search cards, on the public profile and in the admin verification queue. Give it alt text (the business name).

## Services, hours and search (Stage 2, no new migration)
- `vendor_hours.weekday`: 0 = Sunday ... 6 = Saturday. A closed day has no row. Show Monday first.
- `vendor_services` names are unique per vendor (checked in the app, case-insensitive) because a booking finds its warranty by service name.
- Search shows only vendors that are approved and not suspended, and uses `vendor_trust()` for the score. Work history is never shown here (vendor and admin only).

## Offer range (migration 0012)
- A service's listed price is its top price. A customer's offer must be from `min_offer_percent` (default 50) of it up to that price, and the service must be one the vendor has listed. `create_booking` enforces this. Counter offers are not limited by it.
