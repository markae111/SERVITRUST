"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

// Cancel a booking before it is paid. The reason is optional.
export async function cancelBooking(fd: FormData) {
  await requireRole("customer");
  const id = Number(fd.get("booking_id"));
  const reason = String(fd.get("reason") ?? "").trim();
  if (!Number.isInteger(id) || id <= 0) redirect("/customer/bookings");
  const { error } = await (await createClient()).rpc("customer_cancel_booking", { p_booking: id, p_reason: reason || null });
  revalidatePath("/customer/bookings");
  revalidatePath("/customer");
  redirect(error ? `/customer/bookings?b=${id}&err=${encodeURIComponent(error.code === "P0001" ? error.message : "We could not cancel this booking. Please try again.")}` : `/customer/bookings?b=${id}&done=cancelled`);
}

// Confirm the job is done. The money is released to the vendor.
export async function confirmJob(fd: FormData) {
  await requireRole("customer");
  const id = Number(fd.get("booking_id"));
  if (!Number.isInteger(id) || id <= 0) redirect("/customer/bookings");
  const { error } = await (await createClient()).rpc("customer_confirm_job", { p_booking: id });
  revalidatePath("/customer/bookings");
  redirect(error ? `/customer/bookings/${id}/confirm?err=${encodeURIComponent(error.code === "P0001" ? error.message : "We could not confirm the job. Please try again.")}` : `/customer/bookings/${id}/confirmed`);
}

export type ActState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; ref?: string };

const mine = async (id: number) => {
  const s = await requireRole("customer");
  return { s, supabase: await createClient(), id };
};

// Report a problem with a booking (a dispute). Returns the case number.
export async function reportCase(fd: FormData): Promise<ActState> {
  const id = Number(fd.get("booking_id"));
  const reason = String(fd.get("reason") ?? "").trim();
  const details = String(fd.get("details") ?? "").trim();
  if (!Number.isInteger(id) || id <= 0) return { error: "Booking not found." };
  if (!reason) return { fieldErrors: { reason: "Choose what went wrong." } };
  if (details.length < 10) return { fieldErrors: { details: "Tell us what happened in at least 10 characters." } };
  const { supabase } = await mine(id);
  const { error } = await supabase.rpc("open_dispute", { p_booking: id, p_reason: reason, p_details: details });
  if (error) return { error: error.code === "P0001" ? error.message : "Your report was not sent. Please try again." };
  revalidatePath("/customer/bookings");
  return { ok: true };
}

const CLAIM = ["same_problem", "new_fault", "incomplete", "other"];
export async function warrantyClaim(fd: FormData): Promise<ActState> {
  const id = Number(fd.get("booking_id"));
  const reason = String(fd.get("reason") ?? "");
  const details = String(fd.get("details") ?? "").trim();
  if (!Number.isInteger(id) || id <= 0) return { error: "Booking not found." };
  if (!CLAIM.includes(reason)) return { fieldErrors: { reason: "Choose what is wrong." } };
  if (details.length < 10) return { fieldErrors: { details: "Say what is wrong in at least 10 characters." } };
  const { supabase } = await mine(id);
  const { error } = await supabase.rpc("open_warranty_claim", { p_booking: id, p_reason: reason, p_details: details });
  if (error) return { error: error.code === "P0001" ? error.message : "Your claim was not sent. Please try again." };
  revalidatePath("/customer/bookings");
  return { ok: true };
}

export async function postReview(fd: FormData): Promise<ActState> {
  const id = Number(fd.get("booking_id"));
  const rating = Number(fd.get("rate"));
  const comment = String(fd.get("comment") ?? "").trim();
  const editing = String(fd.get("review_id") ?? "");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { fieldErrors: { rating: "Choose a rating from 1 to 5." } };
  const { supabase } = await mine(id || 1);
  const { error } = editing
    ? await supabase.rpc("edit_review", { p_review: editing, p_rating: rating, p_comment: comment || null })
    : await supabase.rpc("submit_review", { p_booking: id, p_rating: rating, p_comment: comment || null });
  if (error) return { error: error.code === "P0001" ? error.message : "Your review was not saved. Please try again." };
  revalidatePath("/customer/reviews");
  return { ok: true };
}

export async function removeReview(fd: FormData) {
  await requireRole("customer");
  const rid = String(fd.get("review_id") ?? "");
  const { error } = await (await createClient()).rpc("delete_review", { p_review: rid });
  revalidatePath("/customer/reviews");
  redirect(error ? `/customer/reviews?err=${encodeURIComponent(error.code === "P0001" ? error.message : "We could not delete the review.")}` : "/customer/reviews?done=deleted");
}

// After the vendor says a warranty problem is fixed, the customer says whether it really is.
export async function answerFix(fd: FormData) {
  await requireRole("customer");
  const id = Number(fd.get("booking_id"));
  const fixed = fd.get("decision") === "fixed";
  await (await createClient()).rpc("customer_review_fix", { p_claim: String(fd.get("claim_id") ?? ""), p_fixed: fixed });
  revalidatePath("/customer/bookings");
  redirect(`/customer/bookings?b=${id}&done=fix`);
}

export type RequestState = { ok?: boolean; id?: number; error?: string; fieldErrors?: Record<string, string> };

// Send a booking request: the price offer, the description, the time and the agreed scope.
export async function sendRequest(fd: FormData): Promise<RequestState> {
  await requireRole("customer");
  const g = (k: string) => String(fd.get(k) ?? "").trim();
  const vendor = g("vendor_id"), service = g("service"), address = g("address"), description = g("description");
  const when = g("when");
  const offer = Number(g("offer").replace(/[,\s₦]/g, ""));
  const fe: Record<string, string> = {};
  if (!service) fe.service = "Choose a service.";
  if (!when || Number.isNaN(Date.parse(when))) fe.day = "Choose a day and a start time.";
  if (address.length < 5) fe.address = "Enter the address where the work is needed.";
  if (description.length < 10) fe.description = "Describe the problem in a few words so the vendor can judge your offer.";
  if (!Number.isInteger(offer) || offer <= 0) fe.offer = "Enter the price you are willing to pay.";
  if (Object.keys(fe).length) return { fieldErrors: fe };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", { p_vendor: vendor, p_service: service, p_description: description, p_address: address, p_when: when, p_offer: offer });
  if (error) return { error: error.code === "P0001" ? error.message : "Something went wrong. Please try again." };
  const id = Number(data);
  for (const item of fd.getAll("scope").map((x) => String(x).trim()).filter(Boolean).slice(0, 10)) {
    await supabase.rpc("add_scope_item", { p_booking: id, p_item: item.slice(0, 200) });
  }
  revalidatePath("/customer/bookings");
  return { ok: true, id };
}

// Messages page: small form actions that act on a booking and come back to the same chat.
const back = (id: number, q: string) => `/customer/messages?b=${id}${q}`;
export async function chatSend(fd: FormData) {
  await requireRole("customer");
  const id = Number(fd.get("booking_id"));
  const body = String(fd.get("body") ?? "").trim();
  if (!body) redirect(back(id, "&err=" + encodeURIComponent("Type a message first.")));
  if (body.length > 2000) redirect(back(id, "&err=" + encodeURIComponent("Keep your message under 2000 characters.")));
  const { error } = await (await createClient()).from("messages").insert({ booking_id: id, body });
  if (error) redirect(back(id, "&err=" + encodeURIComponent(/phone|too fast|shared after payment/i.test(error.message) ? error.message : "Your message was not sent. Please try again.")));
  revalidatePath("/customer/messages");
  redirect(back(id, ""));
}
export async function chatWithdraw(fd: FormData) {
  await requireRole("customer");
  const id = Number(fd.get("booking_id"));
  const { error } = await (await createClient()).rpc("withdraw_booking", { p_booking: id });
  revalidatePath("/customer/messages");
  redirect(back(id, error ? "&err=" + encodeURIComponent("This request can no longer be withdrawn.") : ""));
}
export async function chatAnswer(fd: FormData) {
  await requireRole("customer");
  const id = Number(fd.get("booking_id"));
  const { error } = await (await createClient()).rpc("customer_respond_quote", { p_booking: id, p_accept: fd.get("decision") === "accept" });
  revalidatePath("/customer/messages");
  redirect(back(id, error ? "&err=" + encodeURIComponent("This counter price can no longer be answered.") : ""));
}

// Opening a notification marks it read, then goes to where it points.
export async function openNotification(fd: FormData) {
  const s = await requireRole("customer");
  const id = String(fd.get("id") ?? "");
  const to = String(fd.get("to") ?? "/customer");
  if (id) await (await createClient()).from("notifications").update({ read: true }).eq("id", id).eq("user_id", s.id);
  revalidatePath("/customer", "layout");
  redirect(to.startsWith("/customer") || to.startsWith("/vendors") ? to : "/customer");
}

export type ProfileState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; note?: string };

// Name, phone and (with a confirmation email) the sign-in email.
export async function saveProfile(fd: FormData): Promise<ProfileState> {
  const s = await requireRole("customer");
  const name = String(fd.get("name") ?? "").trim();
  const phone = String(fd.get("phone") ?? "").replace(/[\s()-]/g, "");
  const email = String(fd.get("email") ?? "").trim();
  const fe: Record<string, string> = {};
  if (name.length < 2) fe.name = "Enter your full name.";
  if (phone && !/^\+[1-9][0-9]{7,14}$/.test(phone)) fe.phone = "Use the international format, for example +2348012345678.";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fe.email = "Enter a valid email address.";
  if (Object.keys(fe).length) return { fieldErrors: fe };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_my_profile", { p_name: name, p_phone: phone || null });
  if (error) return { error: error.code === "P0001" ? error.message : "Your changes were not saved. Please try again." };
  let note: string | undefined;
  if (email.toLowerCase() !== s.email.toLowerCase()) {
    const r = await supabase.auth.updateUser({ email });
    if (r.error) return { error: "We saved your name and phone, but could not change your email. Try again later." };
    note = "We sent a link to the new email address. Your email changes once you open it.";
  }
  revalidatePath("/customer", "layout");
  return { ok: true, note };
}

// Deleting the account erases the personal data and closes the login. Bookings in progress block it.
export async function deleteAccount(fd: FormData): Promise<ProfileState> {
  const s = await requireRole("customer");
  if (String(fd.get("confirm") ?? "") !== "DELETE") return { fieldErrors: { confirm: "Type DELETE in capitals to continue." } };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { error: error.code === "P0001" ? error.message : "We could not delete your account. Please try again." };
  try { await createAdminClient().auth.admin.updateUserById(s.id, { ban_duration: "876000h" }); } catch { /* the profile is already closed */ }
  await supabase.auth.signOut();
  redirect("/?deleted=1");
}
