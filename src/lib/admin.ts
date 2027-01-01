import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";

export type AdminRole = "super_admin" | "verifier" | "support" | "finance";
export type Perm = "verify" | "suspend" | "disputes" | "payments" | "settings" | "roles" | "audit" | "categories";

// Mirrors private.admin_can in the database. The database is the real gate; this only hides what you cannot use.
const MAP: Record<AdminRole, Perm[] | "all"> = {
  super_admin: "all",
  verifier: ["verify"],
  support: ["suspend", "disputes"],
  finance: ["payments", "audit"],
};
export const ROLE_LABEL: Record<AdminRole, string> = { super_admin: "Super admin", verifier: "Verifier", support: "Support agent", finance: "Finance" };
export const roleKey = (label: string): AdminRole => (Object.entries(ROLE_LABEL).find(([, l]) => l === label)?.[0] as AdminRole) ?? "support";

export const getAdminRole = cache(async (): Promise<AdminRole> => {
  const { data } = await (await createClient()).rpc("my_admin_role");
  return (["super_admin", "verifier", "support", "finance"].includes(data as string) ? data : "super_admin") as AdminRole;
});
export const canDo = (role: AdminRole, p: Perm) => MAP[role] === "all" || (MAP[role] as Perm[]).includes(p);

// Use at the top of a page that only some admin roles may open.
export async function requireAdminCan(p: Perm) {
  const [s, role] = await Promise.all([requireRole("admin"), getAdminRole()]);
  if (!canDo(role, p)) redirect("/admin");
  return { s, role };
}
