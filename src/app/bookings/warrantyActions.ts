"use server";

import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { bookingIdOf, fail, refreshBooking, typed } from "@/lib/actionHelpers";
import type { BookingState } from "./actions";

const REASONS = ["same_problem", "new_fault", "incomplete", "other"];

export async function openClaim(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("customer");
  const id = bookingIdOf(fd);
  const f = typed(fd);
  const fieldErrors: Record<string, string> = {};
  if (!REASONS.includes(f.reason ?? "")) fieldErrors.reason = "Choose what is wrong.";
  if ((f.details ?? "").trim().length < 10) fieldErrors.details = "Describe the problem in at least 10 characters.";
  if (Object.keys(fieldErrors).length) return { fieldErrors, fields: f };
  const { error } = await (await createClient()).rpc("open_warranty_claim", { p_booking: id, p_reason: f.reason, p_details: f.details.trim() });
  if (error) return fail(error, f);
  refreshBooking(id);
  return { done: "Your warranty claim was sent. The vendor has 3 days to respond." };
}

export async function respondClaim(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("vendor");
  const id = bookingIdOf(fd);
  const f = typed(fd);
  if ((f.response ?? "").trim().length < 5) return { fieldErrors: { response: "Say what you did to fix the problem." }, fields: f };
  const { error } = await (await createClient()).rpc("vendor_respond_claim", { p_claim: f.claim_id, p_response: f.response.trim() });
  if (error) return fail(error, f);
  refreshBooking(id);
  return { done: "Thank you. The customer was asked to check the fix." };
}

export async function reviewFix(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("customer");
  const id = bookingIdOf(fd);
  const fixed = fd.get("decision") === "fixed";
  const { error } = await (await createClient()).rpc("customer_review_fix", { p_claim: String(fd.get("claim_id") ?? ""), p_fixed: fixed });
  if (error) return fail(error);
  refreshBooking(id);
  return { done: fixed ? "Thank you. The claim is closed." : "Thank you. ServiTrust will review the claim." };
}
