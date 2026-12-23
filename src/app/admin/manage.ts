"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/session";
import { roleKey, ROLE_LABEL } from "@/lib/admin";

const clean = (e: { code?: string; message: string }) => (e.code === "P0001" ? e.message : "Something went wrong. Please try again.");
const go = (path: string, key: "done" | "err", msg: string, extra = ""): never => { revalidatePath(path); redirect(`${path}?${key}=${encodeURIComponent(msg)}${extra}`); };

// ---- categories
export async function saveCategory(id: number | null, name: string, active: boolean, icon: string | null): Promise<{ error?: string }> {
  await requireRole("admin");
  const { error } = await (await createClient()).rpc("admin_save_category", { p_id: id, p_name: name, p_active: active, p_icon: icon });
  if (error) return { error: clean(error) };
  revalidatePath("/admin/categories"); revalidatePath("/");
  return {};
}
export async function toggleCategory(fd: FormData) {
  await requireRole("admin");
  const id = Number(fd.get("id")), name = String(fd.get("name") ?? ""), show = fd.get("show") === "yes";
  const { error } = await (await createClient()).rpc("admin_save_category", { p_id: id, p_name: name, p_active: show, p_icon: null });
  if (error) go("/admin/categories", "err", clean(error));
  revalidatePath("/");
  go("/admin/categories", "done", show ? `${name} is visible again.` : `${name} is now hidden from customers.`);
}

// ---- admins
export async function changeAdminRole(user: string, label: string): Promise<{ error?: string; ok?: string }> {
  await requireRole("admin");
  const { error } = await (await createClient()).rpc("admin_set_admin_role", { p_user: user, p_role: roleKey(label) });
  if (error) return { error: clean(error) };
  revalidatePath("/admin/roles"); revalidatePath("/admin/audit");
  return { ok: `Role changed to ${label}. Recorded in the audit log.` };
}
export async function inviteAdmin(fd: FormData) {
  const s = await requireRole("admin");
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const role = roleKey(String(fd.get("role") ?? ""));
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) go("/admin/roles", "err", "Enter a valid email address.", "&invite=1");
  const supabase = await createClient();
  const { data: mine } = await supabase.rpc("my_admin_role");
  if (mine !== "super_admin" && mine !== null) go("/admin/roles", "err", "Only a Super admin can invite admins.");
  if (!process.env.SUPABASE_SECRET_KEY) go("/admin/roles", "err", "SUPABASE_SECRET_KEY is not set, so the invite cannot be sent.", "&invite=1");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const site = process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  const db = createAdminClient();
  const { data, error } = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${site}/auth/callback?next=/reset-password`, data: { role: "customer", full_name: email.split("@")[0] } });
  if (error || !data?.user) go("/admin/roles", "err", error?.message?.includes("already") ? "An account with this email already exists." : "We could not send the invite. Please try again.", "&invite=1");
  const { error: e2 } = await db.rpc("admin_register_admin", { p_user: data?.user?.id, p_role: role, p_inviter: s.id });
  if (e2) go("/admin/roles", "err", clean(e2), "&invite=1");
  go("/admin/roles", "done", `Invite sent to ${email} as ${ROLE_LABEL[role]}. Recorded in the audit log.`);
}

// ---- settings
const NUM = ["service_fee_percent", "free_cancel_hours", "auto_release_hours"];
const BOOL = ["pay_card", "pay_transfer", "notify_admin_vendors", "notify_admin_disputes", "notify_admin_payouts", "area_benin", "area_lagos"];
export async function saveSettings(fd: FormData) {
  await requireRole("admin");
  const values: Record<string, string> = {};
  for (const k of NUM) values[k] = String(fd.get(k) ?? "").trim();
  for (const k of BOOL) values[k] = fd.has(k) ? "true" : "false";
  values.cancel_policy = String(fd.get("cancel_policy") ?? "").trim();
  const { error } = await (await createClient()).rpc("admin_save_settings", { p_values: values });
  if (error) go("/admin/settings", "err", clean(error));
  revalidatePath("/", "layout");
  go("/admin/settings", "done", "Settings saved. Changes are recorded in the audit log.");
}
