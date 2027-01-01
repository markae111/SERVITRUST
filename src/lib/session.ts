import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "customer" | "vendor" | "admin";

export type Session = {
  id: string;
  email: string;
  role: Role;
  fullName: string;
  suspended: boolean;
};

// Who is signed in, read once per request. The role comes from the database, never from the browser.
export const getSession = cache(async (): Promise<Session | null> => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const user = auth?.claims?.sub ? { id: auth.claims.sub, email: (auth.claims.email as string | undefined) ?? "" } : null;
  if (!user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name, suspended")
    .eq("id", user.id)
    .single();
  if (!profile) return null;
  return {
    id: user.id,
    email: user.email,
    role: profile.role as Role,
    fullName: profile.full_name ?? "",
    suspended: !!profile.suspended,
  };
});

export function homeFor(role: Role) {
  return role === "admin" ? "/admin" : role === "vendor" ? "/vendor" : "/customer";
}

// Public pages are for customers and visitors. A signed-in vendor or admin goes straight to their own side.
export async function customersOnly() {
  const s = await getSession();
  if (s && !s.suspended && s.role !== "customer") redirect(homeFor(s.role));
}

// Use at the top of every private page and server action.
export async function requireRole(role: Role): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.suspended) redirect("/suspended");
  if (s.role !== role) redirect(homeFor(s.role));
  return s;
}

export type VendorState = {
  exists: boolean;
  status: "pending" | "approved" | "rejected" | "suspended" | null;
  suspended: boolean;
  rejectionReason: string | null;
  suspensionReason: string | null;
  submittedAt: string | null;
};

// The vendor's own approval state, from the private database function (never select * on vendors).
export const getVendorState = cache(async (): Promise<VendorState> => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("my_vendor_private");
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) {
    return { exists: false, status: null, suspended: false, rejectionReason: null, suspensionReason: null, submittedAt: null };
  }
  return {
    exists: true,
    status: row.status,
    suspended: !!row.suspended,
    rejectionReason: row.rejection_reason ?? null,
    suspensionReason: row.suspension_reason ?? null,
    submittedAt: row.submitted_at ?? null,
  };
});

export function vendorIsLive(v: VendorState) {
  return v.exists && v.status === "approved" && !v.suspended;
}
