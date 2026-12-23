"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/session";
import { paymentMode } from "@/lib/payments";
import { typed } from "@/lib/actionHelpers";

export type AdminState = { error?: string; network?: boolean; done?: string; fields?: Record<string, string>; fieldErrors?: Record<string, string> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const msg = (e: { code?: string; message: string }) => (e.code === "P0001" ? e.message : "Something went wrong. Please try again.");
const refresh = () => ["/admin", "/admin/vendors", "/admin/users", "/admin/bookings", "/admin/disputes", "/admin/payments", "/admin/audit"].forEach((p) => revalidatePath(p));

// Suspend or reinstate a whole account. The database blocks the person's actions and writes the audit log;
// the sign-in ban then ends their login session. If the ban step fails, the admin can safely try again.
export async function setUserSuspension(_p: AdminState, fd: FormData): Promise<AdminState> {
  await requireRole("admin");
  const f = typed(fd);
  const suspend = f.suspend === "yes";
  const reason = (f.reason ?? "").trim();
  if (!UUID.test(f.user_id ?? "")) return { error: "Something went wrong. Refresh the page and try again." };
  if (suspend && reason.length < 5) return { fieldErrors: { reason: "Give a reason of at least 5 characters." }, fields: f };
  const { error } = await (await createClient()).rpc("admin_set_user_suspension", { p_user: f.user_id, p_suspend: suspend, p_reason: reason || null });
  if (error) return { error: msg(error), fields: f };
  if (!process.env.SUPABASE_SECRET_KEY) return { error: "The account was marked, but the sign-in block needs SUPABASE_SECRET_KEY. Add it and try again.", fields: f };
  const { error: banErr } = await createAdminClient().auth.admin.updateUserById(f.user_id, { ban_duration: suspend ? "87600h" : "none" });
  if (banErr) return { error: "The account was marked, but ending their sign-in failed. Press the button again to retry.", fields: f };
  refresh();
  return { done: suspend ? "The account was suspended and signed out." : "The account was reinstated." };
}

// Suspend or reinstate only the vendor side of an account.
export async function setVendorSuspension(_p: AdminState, fd: FormData): Promise<AdminState> {
  await requireRole("admin");
  const f = typed(fd);
  const suspend = f.suspend === "yes";
  const reason = (f.reason ?? "").trim();
  if (!UUID.test(f.vendor_id ?? "")) return { error: "Something went wrong. Refresh the page and try again." };
  if (suspend && reason.length < 5) return { fieldErrors: { reason: "Give a reason of at least 5 characters." }, fields: f };
  const { error } = await (await createClient()).rpc("admin_set_vendor_suspension", { p_vendor: f.vendor_id, p_suspend: suspend, p_reason: reason || null });
  if (error) return { error: msg(error), fields: f };
  refresh();
  return { done: suspend ? "The vendor was suspended and removed from search." : "The vendor was reinstated." };
}

export async function resolveDispute(_p: AdminState, fd: FormData): Promise<AdminState> {
  await requireRole("admin");
  const f = typed(fd);
  if (!UUID.test(f.dispute_id ?? "")) return { error: "Something went wrong. Refresh the page and try again." };
  if (f.outcome !== "refund_customer" && f.outcome !== "release_vendor") return { fieldErrors: { outcome: "Choose a decision." }, fields: f };
  const note = (f.note ?? "").trim();
  if (note.length < 5) return { fieldErrors: { note: "Write a short note explaining your decision (at least 5 characters)." }, fields: f };
  const { error } = await (await createClient()).rpc("admin_resolve_dispute", { p_dispute: f.dispute_id, p_outcome: f.outcome, p_note: note });
  if (error) return { error: msg(error), fields: f };
  refresh();
  return { done: f.outcome === "refund_customer" ? "Decision saved: the customer will be refunded." : "Decision saved: the payment goes to the vendor." };
}

export async function decideClaim(_p: AdminState, fd: FormData): Promise<AdminState> {
  await requireRole("admin");
  const f = typed(fd);
  if (!UUID.test(f.claim_id ?? "")) return { error: "Something went wrong. Refresh the page and try again." };
  if (f.outcome !== "upheld" && f.outcome !== "dismissed") return { fieldErrors: { outcome: "Choose a decision." }, fields: f };
  const note = (f.note ?? "").trim();
  if (note.length < 5) return { fieldErrors: { note: "Write a short note (at least 5 characters)." }, fields: f };
  const { error } = await (await createClient()).rpc("admin_resolve_claim", { p_claim: f.claim_id, p_upheld: f.outcome === "upheld", p_note: note });
  if (error) return { error: msg(error), fields: f };
  refresh();
  revalidatePath("/admin/claims");
  return { done: f.outcome === "upheld" ? "Decision saved: ruled for the customer." : "Decision saved: ruled for the vendor." };
}

// Practice mode only: pretend the money was sent. Real transfers use Flutterwave and come before going live.
export async function markSentTest(_p: AdminState, fd: FormData): Promise<AdminState> {
  await requireRole("admin");
  const { data: role } = await (await createClient()).rpc("my_admin_role");
  if (role !== "super_admin" && role !== "finance") return { error: "Your admin role is not allowed to do this." };
  if (paymentMode() !== "simulated") return { error: "Practice payouts are switched off." };
  const f = typed(fd);
  const id = Number(f.booking_id);
  if (!Number.isInteger(id) || id <= 0) return { error: "Something went wrong. Refresh the page and try again." };
  if (!process.env.SUPABASE_SECRET_KEY) return { error: "SUPABASE_SECRET_KEY is not set." };
  const db = createAdminClient();
  const { error } = f.kind === "refund"
    ? await db.rpc("mark_refund", { p_booking: id, p_status: "refunded", p_ref: `SIM-REFUND-${id}` })
    : await db.rpc("mark_payout", { p_booking: id, p_status: "paid", p_ref: `SIM-PAYOUT-${id}` });
  if (error) return { error: msg(error) };
  refresh();
  return { done: f.kind === "refund" ? "Marked as refunded (practice)." : "Marked as paid out (practice)." };
}
