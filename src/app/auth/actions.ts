"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { loadAreaGroups } from "@/lib/availableAreas";
import { placeFor } from "@/lib/areas";

export type FormState = {
  error?: string;
  network?: boolean; // true when the problem is the internet connection, not the person's details
  notice?: string;
  fields?: Record<string, string>;
  fieldErrors?: Record<string, string>;
};

async function siteUrl() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return process.env.NEXT_PUBLIC_SITE_URL || `${proto}://${host}`;
}

const NETWORK_MSG = "We could not reach ServiTrust. Check your internet connection and try again.";

type AuthErr = { name?: string; message?: string; status?: number; code?: string };

function isNetworkError(e: AuthErr | unknown) {
  const x = (e ?? {}) as AuthErr;
  return (
    x.name === "AuthRetryableFetchError" ||
    x.status === 0 ||
    /fetch failed|failed to fetch|network|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|timed? ?out/i.test(String(x.message ?? ""))
  );
}

// Turns a Supabase error into a plain message a person can act on.
function explain(e: AuthErr, fallback: string): { error: string; network?: boolean } {
  if (isNetworkError(e)) return { error: NETWORK_MSG, network: true };
  if (e.status === 429 || /rate limit|too many/i.test(e.message ?? "")) {
    return { error: "Too many attempts. Wait a minute, then try again." };
  }
  return { error: fallback };
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// 0803 000 0000 or +234 803 000 0000 -> +2348030000000
function toE164(input: string): string | null {
  const d = input.replace(/[\s\-()]/g, "");
  if (/^0[789][01]\d{8}$/.test(d)) return "+234" + d.slice(1);
  if (/^\+234[789][01]\d{8}$/.test(d)) return d;
  return null;
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const fieldErrors: Record<string, string> = {};
  if (!EMAIL.test(email)) fieldErrors.email = "Enter a valid email address.";
  if (!password) fieldErrors.password = "Enter your password.";
  if (Object.keys(fieldErrors).length) return { fieldErrors, fields: { email } };

  const supabase = await createClient();
  let error: AuthErr | null = null;
  try {
    ({ error } = await supabase.auth.signInWithPassword({ email, password }));
  } catch (e) {
    error = e as AuthErr;
  }
  if (error) {
    if (isNetworkError(error)) return { fields: { email }, error: NETWORK_MSG, network: true };
    if (error.code === "email_not_confirmed" || /not confirmed/i.test(error.message ?? "")) {
      return { fields: { email }, error: "Your email is not confirmed yet. Open the confirmation link we sent you, then log in." };
    }
    if (error.code === "user_banned" || /banned/i.test(error.message ?? "")) {
      return { fields: { email }, error: "This account is suspended. Contact ServiTrust support." };
    }
    if (error.code === "invalid_credentials" || /invalid login credentials/i.test(error.message ?? "")) {
      // One message for a wrong email and a wrong password, so nobody can probe which emails have accounts.
      return { fields: { email }, error: "That email or password is not right. Check them and try again, or reset your password." };
    }
    return { fields: { email }, ...explain(error, "Something went wrong on our side. Please try again in a moment.") };
  }
  redirect("/dashboard");
}

export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const role = formData.get("role") === "vendor" ? "vendor" : "customer";
  const fullName = String(formData.get("full_name") ?? "").trim();
  const phoneRaw = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const businessName = String(formData.get("business_name") ?? "").trim();
  const categoryId = Number(formData.get("category_id"));
  const areas = [...new Set(formData.getAll("areas").map((a) => String(a)))];
  const agreed = formData.get("agree") === "on";
  const fields = { role, full_name: fullName, phone: phoneRaw, email, business_name: businessName, category_id: String(formData.get("category_id") ?? ""), areas: areas.join("|") };
  const groups = role === "vendor" ? await loadAreaGroups() : [];
  const allowed = new Set(groups.flatMap(([, o]) => o.map(([k]) => k)));

  const fieldErrors: Record<string, string> = {};
  if (fullName.length < 2 || fullName.length > 120) fieldErrors.full_name = "Enter your full name.";
  const phone = toE164(phoneRaw);
  if (!phone) fieldErrors.phone = "Enter a Nigerian phone number with 11 digits, like 0803 000 0000.";
  if (!EMAIL.test(email)) fieldErrors.email = "Enter a valid email address.";
  if (password.length < 8) fieldErrors.password = "Use at least 8 characters.";
  if (role === "vendor") {
    if (businessName.length < 2 || businessName.length > 120) fieldErrors.business_name = "Enter your business name.";
    if (!Number.isInteger(categoryId) || categoryId <= 0) fieldErrors.category_id = "Choose a category.";
    if (areas.length === 0) fieldErrors.areas = "Choose at least one area you serve.";
    else if (areas.some((a) => !allowed.has(a))) fieldErrors.areas = "Choose areas from the list.";
  }
  if (!agreed) fieldErrors.agree = "Tick the box to agree to the Terms and Privacy Policy.";
  if (Object.keys(fieldErrors).length) return { fieldErrors, fields };

  const supabase = await createClient();
  let data: Awaited<ReturnType<typeof supabase.auth.signUp>>["data"] | null = null;
  let error: AuthErr | null = null;
  try {
    ({ data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${await siteUrl()}/auth/callback`,
      // The database trigger reads full_name and role from here. Only customer or vendor can be chosen.
      // Vendor business details ride along and are saved to the vendors table on the first sign-in.
      data: role === "vendor"
        ? { full_name: fullName, role, phone, business_name: businessName, category_id: categoryId, areas, city: placeFor(areas).city, state: placeFor(areas).state }
        : { full_name: fullName, role, phone },
    },
  }));
  } catch (e) {
    error = e as AuthErr;
  }
  if (error || !data) {
    const exists = /already registered|already exists/i.test(error?.message ?? "");
    if (exists) return { fields, error: "An account with this email already exists. Try logging in instead." };
    return { fields, ...explain(error ?? {}, "We could not create your account. Please try again in a moment.") };
  }
  // With email confirmation on, an existing email returns a user with no identities.
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return { fields, error: "An account with this email already exists. Try logging in instead." };
  }
  if (data.session) redirect("/dashboard");
  return {
    notice: "Account created. We sent a confirmation link to your email. Open it to finish, then log in.",
    fields: { role },
  };
}

export async function forgotPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { fieldErrors: { email: "Enter a valid email address." }, fields: { email } };
  const supabase = await createClient();
  let error: AuthErr | null = null;
  try {
    ({ error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${await siteUrl()}/auth/callback?next=/reset-password`,
    }));
  } catch (e) {
    error = e as AuthErr;
  }
  if (error && (isNetworkError(error) || error.status === 429 || /rate limit/i.test(error.message ?? ""))) {
    return { fields: { email }, ...explain(error, "Something went wrong. Please try again.") };
  }
  // Same answer whether or not the email exists, so nobody can probe for accounts.
  return { notice: "If an account exists for that email, we have sent a link to reset the password.", fields: { email } };
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const fieldErrors: Record<string, string> = {};
  if (password.length < 8) fieldErrors.password = "Use at least 8 characters.";
  if (confirm !== password) fieldErrors.confirm = "The passwords do not match.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };
  const supabase = await createClient();
  let error: AuthErr | null = null;
  try {
    ({ error } = await supabase.auth.updateUser({ password }));
  } catch (e) {
    error = e as AuthErr;
  }
  if (error) {
    if (isNetworkError(error)) return { error: NETWORK_MSG, network: true };
    return { error: "We could not change your password. The link may have expired. Request a new one." };
  }
  await supabase.auth.signOut();
  redirect("/login?reset=1");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
