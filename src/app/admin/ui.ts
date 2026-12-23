"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/session";
import type { ActResult } from "@/components/admin/DataTable";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (e: { code?: string; message: string }) => (e.code === "P0001" ? e.message : "Something went wrong. Please try again.");
const refresh = () => ["/admin", "/admin/vendors", "/admin/users", "/admin/verification", "/admin/bookings", "/admin/disputes", "/admin/audit"].forEach((p) => revalidatePath(p));

// One entry point for the list-page buttons: approve, reject, suspend and reinstate, for one row or many.
export async function adminAct(act: string, ids: string[], reason: string): Promise<ActResult> {
  await requireRole("admin");
  const list = ids.filter((i) => UUID.test(i)).slice(0, 100);
  if (!list.length) return { error: "Nothing was selected." };
  const supabase = await createClient();
  let ok = 0; let firstErr = "";
  for (const id of list) {
    let error: { code?: string; message: string } | null = null;
    if (act === "vendor_approve") ({ error } = await supabase.rpc("admin_review_vendor", { p_vendor: id, p_decision: "approve", p_reason: reason || null }));
    else if (act === "vendor_reject") ({ error } = await supabase.rpc("admin_review_vendor", { p_vendor: id, p_decision: "reject", p_reason: reason }));
    else if (act === "vendor_info") ({ error } = await supabase.rpc("admin_review_vendor", { p_vendor: id, p_decision: "reject", p_reason: `More information needed: ${reason}` }));
    else if (act === "vendor_suspend" || act === "vendor_reinstate") ({ error } = await supabase.rpc("admin_set_vendor_suspension", { p_vendor: id, p_suspend: act === "vendor_suspend", p_reason: reason || null }));
    else if (act === "user_suspend" || act === "user_reinstate") {
      const suspend = act === "user_suspend";
      ({ error } = await supabase.rpc("admin_set_user_suspension", { p_user: id, p_suspend: suspend, p_reason: reason || null }));
      if (!error && process.env.SUPABASE_SECRET_KEY) await createAdminClient().auth.admin.updateUserById(id, { ban_duration: suspend ? "87600h" : "none" });
    } else return { error: "Unknown action." };
    if (error) { firstErr ||= clean(error); } else ok++;
  }
  refresh();
  if (!ok) return { error: firstErr || "Nothing was changed." };
  const verb: Record<string, string> = { vendor_approve: "approved", vendor_reject: "rejected", vendor_info: "asked for more information", vendor_suspend: "suspended", vendor_reinstate: "reinstated", user_suspend: "suspended", user_reinstate: "reinstated" };
  return { ok: `${ok} ${ok === 1 ? "account" : "accounts"} ${verb[act]}.${ok < list.length ? ` ${list.length - ok} skipped: ${firstErr}` : ""} Recorded in the audit log.` };
}

// Resolve a case and send each person their own message.
export async function resolveCase(fd: FormData) {
  await requireRole("admin");
  const id = String(fd.get("dispute_id") ?? "");
  const back = `/admin/disputes?case=${encodeURIComponent(id)}`;
  const outcome = String(fd.get("res") ?? "") === "pay" ? "release_vendor" : "refund_customer";
  const cust = String(fd.get("cust") ?? "").trim(), vend = String(fd.get("vend") ?? "").trim();
  if (!UUID.test(id)) redirect("/admin/disputes?err=" + encodeURIComponent("Something went wrong. Refresh the page and try again."));
  if (cust.length < 5 || vend.length < 5) redirect(`${back}&err=${encodeURIComponent("Write a message to both people before resolving.")}`);
  const { error } = await (await createClient()).rpc("admin_resolve_dispute_msgs", { p_dispute: id, p_outcome: outcome, p_cust_msg: cust, p_vend_msg: vend });
  if (error) redirect(`${back}&err=${encodeURIComponent(clean(error))}`);
  refresh();
  redirect(`${back}&done=${encodeURIComponent(outcome === "refund_customer" ? "Case resolved: the customer will be refunded. Both people were notified." : "Case resolved: the payment goes to the vendor. Both people were notified.")}`);
}
