"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { lagosIso } from "@/lib/bookings";

export type BookingState = {
  error?: string;
  network?: boolean;
  fields?: Record<string, string>;
  fieldErrors?: Record<string, string>;
  done?: string;
};

const typed = (fd: FormData) =>
  Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;

// The database raises plain-English messages for rules (P0001). Anything else gets a general message.
function fail(error: { code?: string; message: string }, fields: Record<string, string>): BookingState {
  return { error: error.code === "P0001" ? error.message : "Something went wrong. Please try again.", fields };
}
const naira = (s: string) => Number(s.replace(/[,\s₦]/g, ""));
const bookingId = (fd: FormData) => {
  const n = Number(fd.get("booking_id"));
  return Number.isInteger(n) && n > 0 ? n : 0;
};
function refresh(id: number) {
  revalidatePath("/customer/bookings");
  revalidatePath(`/customer/bookings/${id}`);
  revalidatePath("/vendor/bookings");
  revalidatePath(`/vendor/bookings/${id}`);
}

export async function sendOffer(_prev: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("customer");
  const f = typed(fd);
  const vendor = f.vendor_id ?? "";
  const service = (f.service ?? "").trim();
  const description = (f.description ?? "").trim();
  const address = (f.address ?? "").trim();
  const offer = naira(f.offer ?? "");

  const fieldErrors: Record<string, string> = {};
  if (!service) fieldErrors.service = "Choose a service.";
  if (description.length < 10) fieldErrors.description = "Describe the job in at least 10 characters.";
  if (address.length < 5) fieldErrors.address = "Enter the address where the job will happen.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date ?? "") || !/^\d{2}:\d{2}$/.test(f.time ?? "")) fieldErrors.date = "Choose a date and a time.";
  if (!Number.isInteger(offer) || offer <= 0) fieldErrors.offer = "Enter your offer as a whole number in Naira, like 8000.";
  if (Object.keys(fieldErrors).length) return { fieldErrors, fields: f };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_booking", {
    p_vendor: vendor, p_service: service, p_description: description, p_address: address,
    p_when: lagosIso(f.date, f.time), p_offer: offer,
  });
  if (error) return fail(error, f);
  refresh(Number(data));
  redirect(`/customer/bookings/${data}`);
}

export async function withdrawRequest(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("customer");
  const id = bookingId(fd);
  const { error } = await (await createClient()).rpc("withdraw_booking", { p_booking: id });
  if (error) return fail(error, {});
  refresh(id);
  return { done: "Your request was withdrawn." };
}

export async function answerCounter(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("customer");
  const id = bookingId(fd);
  const accept = fd.get("decision") === "accept";
  const { error } = await (await createClient()).rpc("customer_respond_quote", { p_booking: id, p_accept: accept });
  if (error) return fail(error, {});
  refresh(id);
  return { done: accept ? "You accepted the counter offer. The price is agreed." : "You declined the counter offer." };
}

export async function vendorAccept(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("vendor");
  const id = bookingId(fd);
  const { error } = await (await createClient()).rpc("vendor_accept_offer", { p_booking: id });
  if (error) return fail(error, {});
  refresh(id);
  return { done: "You accepted the offer. The customer now has 24 hours to pay." };
}

export async function vendorCounter(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("vendor");
  const id = bookingId(fd);
  const f = typed(fd);
  const price = naira(f.price ?? "");
  if (!Number.isInteger(price) || price <= 0) return { fieldErrors: { price: "Enter your price as a whole number in Naira." }, fields: f };
  const { error } = await (await createClient()).rpc("vendor_counter_offer", { p_booking: id, p_quote: price, p_note: (f.note ?? "").trim() || null });
  if (error) return fail(error, f);
  refresh(id);
  return { done: "Your counter offer was sent. You can only counter once." };
}

export async function vendorDecline(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole("vendor");
  const id = bookingId(fd);
  const f = typed(fd);
  const { error } = await (await createClient()).rpc("vendor_decline_request", { p_booking: id, p_reason: (f.reason ?? "").trim() || null });
  if (error) return fail(error, f);
  refresh(id);
  return { done: "You declined this request." };
}

export async function sendMessage(_p: BookingState, fd: FormData): Promise<BookingState> {
  await requireRole(fd.get("role") === "vendor" ? "vendor" : "customer");
  const id = bookingId(fd);
  const f = typed(fd);
  const body = (f.body ?? "").trim();
  if (!body) return { fieldErrors: { body: "Type a message first." }, fields: f };
  if (body.length > 2000) return { fieldErrors: { body: "Keep your message under 2000 characters." }, fields: f };
  const { error } = await (await createClient()).from("messages").insert({ booking_id: id, body });
  if (error) {
    // The chat guard explains itself, for example when a phone number is shared too early.
    const guarded = /phone|too fast|shared after payment/i.test(error.message);
    return { error: guarded ? error.message : "Your message was not sent. Please try again.", fields: f };
  }
  refresh(id);
  return {};
}
