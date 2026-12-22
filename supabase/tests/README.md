# Database tests

`smoke.mjs` runs all migrations on a real Postgres engine (PGlite, in memory, no Supabase needed)
with Supabase's auth and roles mocked, then tests row-level security, every booking state change,
payments (wrong amount, duplicates), disputes, suspension and notifications, including attack attempts.

    npm i @electric-sql/pglite
    node supabase/tests/smoke.mjs supabase/migrations

Re-run it after every change to the migrations. All tests must pass.
