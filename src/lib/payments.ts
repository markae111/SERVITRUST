import { createAdminClient } from "@/lib/supabase/admin";

// "simulated" = a built-in practice checkout (no Flutterwave needed). "flutterwave" = the real Flutterwave checkout (use test keys).
// Simulated is used ONLY when PAYMENT_MODE=simulated is set on purpose, so a site that forgets the setting can never let people "pay" for free.
export type PaymentMode = "simulated" | "flutterwave";
export const paymentMode = (): PaymentMode => (process.env.PAYMENT_MODE === "simulated" ? "simulated" : "flutterwave");

export type PayResult =
  | "paid" | "already_processed" | "amount_mismatch" | "not_payable" | "duplicate_payment"
  | "transaction_reused" | "previously_rejected" | "missing_transaction_id" | "unknown_reference"
  | "failed" | "cancelled" | "verify_failed" | "not_set_up";

// What the customer reads after a payment attempt. Tone is stated in words, not colour alone.
export const PAY_MESSAGES: Record<PayResult, { tone: "ok" | "warn" | "err"; title: string; text: string }> = {
  paid: { tone: "ok", title: "Payment received", text: "ServiTrust is holding your money safely until the job is done and you confirm it." },
  already_processed: { tone: "ok", title: "Payment received", text: "This payment was already recorded. ServiTrust is holding your money safely." },
  amount_mismatch: { tone: "warn", title: "Payment needs a check", text: "The amount paid did not match the price. ServiTrust has been told and will sort it out with you." },
  not_payable: { tone: "warn", title: "This booking can no longer be paid", text: "The payment window may have ended. If you were charged, ServiTrust will review and refund it." },
  duplicate_payment: { tone: "warn", title: "Already paid", text: "This booking was already paid. If you were charged twice, ServiTrust will refund the extra payment." },
  transaction_reused: { tone: "warn", title: "Payment being checked", text: "We are checking this payment. Refresh the page in a moment to see the booking status." },
  previously_rejected: { tone: "err", title: "Payment not accepted", text: "This payment was not accepted. Try again, or contact ServiTrust if you were charged." },
  missing_transaction_id: { tone: "err", title: "Payment not confirmed", text: "We could not confirm this payment. If you were charged, contact ServiTrust." },
  unknown_reference: { tone: "err", title: "Payment not confirmed", text: "We could not match this payment to a booking. If you were charged, contact ServiTrust." },
  failed: { tone: "err", title: "Payment did not go through", text: "You were not charged. You can try again." },
  cancelled: { tone: "warn", title: "Payment cancelled", text: "You cancelled the payment. You were not charged. You can pay when you are ready." },
  verify_failed: { tone: "warn", title: "We could not confirm your payment yet", text: "If money left your account, ServiTrust will match it automatically. Refresh this page in a minute." },
  not_set_up: { tone: "err", title: "Payments are not set up yet", text: "The site owner needs to finish the payment settings. You were not charged." },
};

export const isPayResult = (v: unknown): v is PayResult => typeof v === "string" && v in PAY_MESSAGES;

// "ST-1050-abc123" -> 1050
export const bookingIdFromRef = (ref: string) => {
  const m = /^ST-(\d+)-/.exec(ref);
  return m ? Number(m[1]) : 0;
};

type FlwVerify = { status?: string; data?: { id?: number; tx_ref?: string; status?: string; amount?: number; currency?: string } };

// Asks Flutterwave (with the secret key) what really happened, then lets the DATABASE decide.
// The amount and currency come from Flutterwave's reply, never from the browser.
export async function verifyAndRecord(transactionId: string): Promise<{ result: PayResult; bookingId: number }> {
  const secret = process.env.FLW_SECRET_KEY;
  if (!secret || !process.env.SUPABASE_SECRET_KEY) return { result: "not_set_up", bookingId: 0 };
  let body: FlwVerify;
  try {
    const r = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
      headers: { Authorization: `Bearer ${secret}` }, cache: "no-store",
    });
    body = (await r.json()) as FlwVerify;
  } catch {
    return { result: "verify_failed", bookingId: 0 };
  }
  const d = body.data;
  if (body.status !== "success" || !d) return { result: "verify_failed", bookingId: 0 };
  const bookingId = bookingIdFromRef(String(d.tx_ref ?? ""));
  if (d.status !== "successful") return { result: "failed", bookingId };
  const { data, error } = await createAdminClient().rpc("record_verified_payment", {
    p_tx_ref: d.tx_ref, p_flw_tx_id: String(d.id), p_amount: d.amount, p_currency: d.currency, p_raw: body,
  });
  if (error) return { result: "verify_failed", bookingId };
  return { result: (isPayResult(data) ? data : "verify_failed") as PayResult, bookingId };
}
