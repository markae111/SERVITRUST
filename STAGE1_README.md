# Stage 1: sign-up, login, roles and the vendor approval lock

## 1. Copy the files
Unzip this folder over your project root (`SERVITRUST`). Choose "replace" when asked. These existing files are replaced:
- `next.config.ts` (turns off Cache Components, which needs extra code on every page; not needed for this app)
- `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`
- `src/lib/supabase/client.ts` and `server.ts` if they exist

## 2. Install
In the VS Code terminal, in the project root:
```
npm install @supabase/ssr @supabase/supabase-js
```

## 3. Environment (`.env.local`)
Needs these two (names as in your file; either publishable-key name works):
```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...   (or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
```
Restart `npm run dev` after any change to `.env.local`.

## 4. Supabase settings
Authentication -> Sign In / Providers -> Email.
- For easy testing, switch OFF "Confirm email". Then sign-up logs you straight in.
- If you leave it ON, the confirmation email opens http://localhost:3000/auth/callback. Add `http://localhost:3000/**` under Authentication -> URL Configuration -> Redirect URLs.

## 5. Make yourself an admin (once)
Sign up normally with the email you want for admin, then run this in the Supabase SQL editor (use your email):
```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'YOUR-ADMIN-EMAIL');
```

## 6. Test, in this order
1. Sign up as a customer -> you land on the customer home. Log out, log back in.
2. Sign up as a vendor (a different email). You land on the vendor Overview: "Set up your vendor profile". Every menu item except Overview and Profile shows Locked.
3. Open Profile and verification, save the business details, upload an ID photo, press Submit for review. Overview now says Pending approval. Type /vendor/bookings in the address bar: it sends you to the locked page.
4. Log in as the admin -> Verification queue. Open "View ID", then Approve (or Send back with a reason).
5. Log in as the vendor again: Overview says "You are live" and the menu is open. If you sent it back, the vendor sees the reason and can resubmit.
6. Check Forgot password sends the email and the reset link works.

Nothing here edits the database structure. Do not change files in supabase/migrations.
