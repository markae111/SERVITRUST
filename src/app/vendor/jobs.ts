"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";

// Form actions for the vendor pages. Each one does the job in the database, then comes back to the page it was sent from.
function backTo(fd: FormData, id: number) {
  const b = String(fd.get("back") ?? "");
  return b.startsWith("/vendor/") ? b : `/vendor/bookings/${id}`;
}
const go = (to: string, key: "done" | "err", msg: string): never => {
  revalidatePath("/vendor", "layout");
  redirect(`${to}${to.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(msg)}`);
};
const clean = (e: { code?: string; message: string } | null, fallback: string) => (e && e.code === "P0001" ? e.message : fallback);

async function rpc(fd: FormData, fn: string, args: (id: number) => Record<string, unknown>, ok: string, bad: string) {
  await requireRole("vendor");
  const id = Number(fd.get("booking_id"));
  const to = backTo(fd, id);
  const { error } = await (await createClient()).rpc(fn, args(id));
  if (error) go(to, "err", clean(error, bad));
  go(to, "done", ok);
}

export const vAccept = async (fd: FormData) => rpc(fd, "vendor_accept_offer", (id) => ({ p_booking: id }), "You accepted the offer. The customer has 24 hours to pay.", "This request can no longer be accepted.");
export const vArrived = async (fd: FormData) => rpc(fd, "vendor_mark_arrived", (id) => ({ p_booking: id }), "Arrival recorded. The customer was told.", "We could not record your arrival yet.");
export const vComplete = async (fd: FormData) => rpc(fd, "vendor_mark_complete", (id) => ({ p_booking: id }), "The job is marked complete. The customer has 24 hours to confirm.", "Add at least one after photo before marking the job complete.");
export async function vDecline(fd: FormData) {
  const reason = String(fd.get("reason") ?? "").trim();
  return rpc(fd, "vendor_decline_request", (id) => ({ p_booking: id, p_reason: reason || null }), "You declined this request.", "This request can no longer be declined.");
}
export async function vCounter(fd: FormData) {
  const price = Number(String(fd.get("price") ?? "").replace(/[,\s₦]/g, ""));
  const note = String(fd.get("note") ?? "").trim();
  if (!Number.isInteger(price) || price <= 0) return go(backTo(fd, Number(fd.get("booking_id"))), "err", "Enter your counter price as a whole number in Naira.");
  return rpc(fd, "vendor_counter_offer", (id) => ({ p_booking: id, p_quote: price, p_note: note || null }), "Your counter price was sent. You can only counter once.", "This request can no longer be countered.");
}
export async function vCancel(fd: FormData) {
  const reason = String(fd.get("reason") ?? "").trim();
  if (reason.length < 5) return go(backTo(fd, Number(fd.get("booking_id"))), "err", "Write a short reason so the customer knows why.");
  return rpc(fd, "vendor_cancel_job", (id) => ({ p_booking: id, p_reason: reason }), "The job was cancelled and the customer will be refunded.", "This job can no longer be cancelled.");
}
export async function vSend(fd: FormData) {
  await requireRole("vendor");
  const id = Number(fd.get("booking_id"));
  const to = backTo(fd, id);
  const body = String(fd.get("body") ?? "").trim();
  if (!body) return go(to, "err", "Type a message first.");
  if (body.length > 2000) return go(to, "err", "Keep your message under 2000 characters.");
  const { error } = await (await createClient()).from("messages").insert({ booking_id: id, body });
  if (error) go(to, "err", /phone|too fast|shared after payment/i.test(error.message) ? error.message : "Your message was not sent. Please try again.");
  revalidatePath("/vendor/messages");
  redirect(to);
}

export async function vReply(fd: FormData) {
  await requireRole("vendor");
  const reply = String(fd.get("reply") ?? "").trim();
  if (reply.length < 2) return go("/vendor/reviews?reply=" + encodeURIComponent(String(fd.get("review_id") ?? "")), "err", "Write a short reply first.");
  const { error } = await (await createClient()).rpc("reply_to_review", { p_review: String(fd.get("review_id") ?? ""), p_reply: reply.slice(0, 2000) });
  if (error) return go("/vendor/reviews", "err", clean(error, "We could not save your reply. Please try again."));
  go("/vendor/reviews", "done", "Your reply was posted.");
}

export async function openVendorNotification(fd: FormData) {
  const s = await requireRole("vendor");
  const id = String(fd.get("id") ?? "");
  const to = String(fd.get("to") ?? "/vendor");
  if (id) await (await createClient()).from("notifications").update({ read: true }).eq("id", id).eq("user_id", s.id);
  revalidatePath("/vendor", "layout");
  redirect(to.startsWith("/vendor") ? to : "/vendor");
}
