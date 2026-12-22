"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getSession, requireRole } from "@/lib/session";
import { bookingIdOf, fail, refreshBooking, typed } from "@/lib/actionHelpers";
import type { BookingState } from "./actions";

async function call(role: "vendor" | "customer", fn: string, args: Record<string, unknown>, id: number, done: string): Promise<BookingState> {
  await requireRole(role);
  const { error } = await (await createClient()).rpc(fn, args);
  if (error) return fail(error);
  refreshBooking(id);
  return { done };
}

export async function vendorArrived(_p: BookingState, fd: FormData) {
  const id = bookingIdOf(fd);
  return call("vendor", "vendor_mark_arrived", { p_booking: id }, id, "Your arrival was recorded and the customer was told.");
}
export async function vendorComplete(_p: BookingState, fd: FormData) {
  const id = bookingIdOf(fd);
  return call("vendor", "vendor_mark_complete", { p_booking: id }, id, "The job is marked complete. The customer has 24 hours to confirm.");
}
export async function vendorCancel(_p: BookingState, fd: FormData) {
  const id = bookingIdOf(fd);
  const reason = (typed(fd).reason ?? "").trim();
  if (reason.length < 5) return { fieldErrors: { reason: "Give a reason of at least 5 characters." }, fields: typed(fd) };
  return call("vendor", "vendor_cancel_job", { p_booking: id, p_reason: reason }, id, "The job was cancelled and the customer will be refunded.");
}
export async function customerConfirm(_p: BookingState, fd: FormData) {
  const id = bookingIdOf(fd);
  return call("customer", "customer_confirm_job", { p_booking: id }, id, "Thank you. The payment was released to the vendor.");
}

export async function reportProblem(_p: BookingState, fd: FormData): Promise<BookingState> {
  const role = fd.get("role") === "vendor" ? "vendor" : "customer";
  await requireRole(role);
  const id = bookingIdOf(fd);
  const f = typed(fd);
  if (!(f.reason ?? "").trim()) return { fieldErrors: { reason: "Choose what went wrong." }, fields: f };
  const { error } = await (await createClient()).rpc("open_dispute", { p_booking: id, p_reason: f.reason.trim(), p_details: (f.details ?? "").trim() || null });
  if (error) return fail(error, f);
  refreshBooking(id);
  return { done: "Your report was sent. The payment is on hold while ServiTrust reviews it." };
}

export async function leaveReview(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("customer");
  const id = bookingIdOf(fd);
  const f = typed(fd);
  const rating = Number(f.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { fieldErrors: { rating: "Choose a rating from 1 to 5." }, fields: f };
  const { error } = await (await createClient()).rpc("submit_review", { p_booking: id, p_rating: rating, p_comment: (f.comment ?? "").trim() || null });
  if (error) return fail(error, f);
  refreshBooking(id);
  return { done: "Thank you for your review." };
}

export async function replyToReview(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("vendor");
  const f = typed(fd);
  const reply = (f.reply ?? "").trim();
  if (reply.length < 2) return { fieldErrors: { reply: "Write your reply." }, fields: f };
  const { error } = await (await createClient()).rpc("reply_to_review", { p_review: f.review_id, p_reply: reply });
  if (error) return fail(error, f);
  revalidatePath("/vendor/reviews");
  return { done: "Your reply was posted." };
}

// The photo itself is uploaded from the browser into the vendor's own folder; this records it on the booking.
export async function recordProof(bookingId: number, kind: "before" | "after", path: string): Promise<{ error?: string }> {
  await requireRole("vendor");
  const { error } = await (await createClient()).rpc("add_job_proof", { p_booking: bookingId, p_kind: kind, p_path: path });
  if (error) return { error: error.code === "P0001" ? error.message : "The photo could not be saved. Please try again." };
  refreshBooking(bookingId);
  return {};
}

export async function markNotificationsRead(): Promise<void> {
  const s = await getSession();
  if (!s) return;
  await (await createClient()).from("notifications").update({ read: true }).eq("user_id", s.id).eq("read", false);
  revalidatePath("/vendor/notifications");
  revalidatePath("/customer/notifications");
}
