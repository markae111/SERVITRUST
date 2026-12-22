# Setup, step by step

## 1. Install on your computer
- VS Code
- Node.js LTS (nodejs.org)
- Git (git-scm.com)
- The Claude Code extension for VS Code

## 2. Set up the folder
1. Make a folder called `servitrust`.
2. Put these files in it: `CLAUDE.md`, `.env.example`, `.gitignore`, and the `docs` and `supabase` folders.
3. Unzip the prototype into a subfolder called `prototype`.
4. Open the `servitrust` folder in VS Code.

## 3. Supabase
1. Go to supabase.com, sign up, create a project named `servitrust` (pick a region close to Nigeria, such as Europe West).
2. Save the database password somewhere safe.
3. Open SQL Editor. Paste the contents of `supabase/migrations/0001_init.sql` and run it. Then do the same with `0002_functions.sql`, then `0003_hardening.sql`, then `0004_security_and_payment_fixes.sql`, then `0005_loophole_fixes.sql`, then `0006_final_checks.sql`, then `0007_trust_score_scope_proof.sql`, then `0008_warranty_claims.sql`, then `0009_reliability_score_work_history.sql`, then `0010_work_history_private.sql`, then `0011_vendor_photo.sql`, then `0012_offer_range.sql`. Order matters. Each must say Success.
4. Project Settings -> API Keys: copy the Publishable key (sb_publishable_...). The Project URL is under the Connect button.
5. Copy `.env.example` to `.env.local` and fill in the values. The Secret key (sb_secret_...) goes only in `.env.local` as SUPABASE_SECRET_KEY, never in chat.

### Background jobs (cron)
`0006` tries to switch on pg_cron and schedule four jobs by itself. If you see "pg_cron could not be enabled", go to Database -> Extensions, switch on `pg_cron`, then re-run only the last block of 0006 (the `do $do$` part).
Check it worked: run `select * from cron.job;` (you should see 4 rows named servitrust-...) and later `select * from cron.job_run_details order by start_time desc limit 10;` (status should be succeeded). As an admin the app can also call `admin_cron_status()`.
If pg_cron is not available, use Vercel Cron instead (see docs/SERVER_RECIPES.md, section 6).

### Things the frontend must know
- Phone numbers are NOT on `profiles`. Read them from `profile_contacts` (visible to the other party only once the booking is paid).
- Never `select *` on `vendors`. Use `my_vendor_private()` (vendor) and `admin_list_vendors()` (admin).
- Suspending an account in the database does not end the person's login. The Next.js server must also ban them (docs/SERVER_RECIPES.md, section 1).
- Payout and refund references: once a payout or refund is paid, repeating it with the SAME reference is fine, a DIFFERENT reference is refused, and one reference can belong to only one booking. Show those errors to the admin.
- Payment recording can return `transaction_reused` when two requests race for the same transaction id. Treat it as "already handled" and check the booking status.

## 4. Flutterwave
Your test public key is already in `.env.example`.
Add the test secret key to `.env.local` as `FLW_SECRET_KEY`. Never paste it in chat.

## 5. Start building
Open Claude Code in VS Code and send:

> Read CLAUDE.md and docs/FLOW.md. Look at the prototype folder. Set up a Next.js (TypeScript, Tailwind) app in this folder, connect Supabase, and build stage 1: sign up, login, roles, and the vendor approval lock. Run it and tell me how to test it.

## 6. Git and Vercel (when stage 1 works)
1. Create a free GitHub account and a private repo named `servitrust`.
2. Ask Claude Code to commit and push.
3. On vercel.com, import the repo, add the same environment variables, deploy.

## Rules of thumb
- Review each stage before moving on.
- Keep secrets in `.env.local` and in Vercel settings only.
- Test payments only in Flutterwave test mode, with their test cards.
