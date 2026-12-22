"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/session";
import { paymentMode } from "@/lib/payments";

export type PayState = { error?: string; network?: boolean; fields?: Record<string, string> };

const bookingIdOf = (fd: FormData) => {
  const n = Number(fd.get("booking_id"));
  return Number.isInteger(n) && n > 0 ? n : 0;
};

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

// Step 1: the DATABASE sets the amount and the reference. The browser never sends an amount.
async function prepare(id: number) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("prepare_payment", { p_booking: id });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return { error: error?.code === "P0001" ? error.message : "We could not start the payment. Please try again." };
  return { ref: String(row.out_tx_ref), amount: Number(row.out_amount) };
}

export async function startPayment(_prev: PayState, fd: FormData): Promise<PayState> {
  const s = await requireRole("customer");
  const id = bookingIdOf(fd);
  const p = await prepare(id);
  if ("error" in p) return { error: p.error };

  if (paymentMode() === "simulated") redirect(`/customer/bookings/${id}/pay`);

  const secret = process.env.FLW_SECRET_KEY;
  if (!secret || !process.env.SUPABASE_SECRET_KEY) return { error: "Payments are not set up yet. You were not charged." };
  let link = "";
  try {
    const res = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: p.ref, amount: p.amount, currency: "NGN",
        redirect_url: `${await origin()}/payments/callback`,
        customer: { email: s.email, name: s.fullName || "ServiTrust customer" },
        customizations: { title: "ServiTrust", description: `Booking #${id}` },
      }),
      cache: "no-store",
    });
    const j = (await res.json()) as { status?: string; data?: { link?: string } };
    if (j.status !== "success" || !j.data?.link) return { error: "The payment page could not be opened. You were not charged. Please try again." };
    link = j.data.link;
  } catch {
    return { error: "We could not reach the payment service. Check your internet connection and try again. You were not charged.", network: true };
  }
  redirect(link);
}

// The built-in test checkout. It is switched off unless PAYMENT_MODE is "simulated".
export async function simulatePayment(_prev: PayState, fd: FormData): Promise<PayState> {
  await requireRole("customer");
  if (paymentMode() !== "simulated") return { error: "Test payments are switched off." };
  const id = bookingIdOf(fd);
  if (fd.get("outcome") === "fail") redirect(`/customer/bookings/${id}?pay=failed`);
  const p = await prepare(id);
  if ("error" in p) return { error: p.error };
  if (!process.env.SUPABASE_SECRET_KEY) redirect(`/customer/bookings/${id}?pay=not_set_up`);
  const { data, error } = await createAdminClient().rpc("record_verified_payment", {
    p_tx_ref: p.ref, p_flw_tx_id: `SIM-${randomUUID()}`, p_amount: p.amount, p_currency: "NGN", p_raw: { simulated: true },
  });
  revalidatePath(`/customer/bookings/${id}`);
  revalidatePath(`/vendor/bookings/${id}`);
  redirect(`/customer/bookings/${id}?pay=${error ? "verify_failed" : data}`);
}
