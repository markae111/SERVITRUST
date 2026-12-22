import { createClient } from "@supabase/supabase-js";

// A client that uses the Supabase SECRET key. It skips Row Level Security, so it must only ever run on the server
// (route handlers and server actions) and the key must never reach the browser.
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
}
