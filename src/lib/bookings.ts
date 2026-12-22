import { naira } from "@/lib/format";

export const BOOKING_COLS =
  "id, customer_id, vendor_id, service_name, description, address, scheduled_for, offer, quote, quote_note, agreed_price, fee, status, decline_reason, respond_by, pay_by, created_at, arrived_at, completed_at, confirm_by, released_at, payout_status, refund_status, vendor_cancel_reason, warranty_days, warranty_until";

export type Booking = {
  id: number; customer_id: string; vendor_id: string; service_name: string; description: string; address: string;
  scheduled_for: string; offer: number; quote: number | null; quote_note: string | null; agreed_price: number | null;
  fee: number | null; status: string; decline_reason: string | null; respond_by: string | null; pay_by: string | null; created_at: string;
  arrived_at: string | null; completed_at: string | null; confirm_by: string | null; released_at: string | null;
  payout_status: string; refund_status: string; vendor_cancel_reason: string | null; warranty_days: number; warranty_until: string | null;
};

export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" }) : "";

export type Tone = "ok" | "warn" | "no" | "info";

// What each status means, in plain words for each side. Status is always shown as text, never by colour alone.
export function statusInfo(b: Pick<Booking, "status" | "respond_by" | "pay_by">, role: "customer" | "vendor"): { label: string; tone: Tone; help: string } {
  const lapsed = b.respond_by ? new Date(b.respond_by).getTime() < Date.now() : false;
  const c = role === "customer";
  switch (b.status) {
    case "requested":
      if (lapsed) return { label: "Expired", tone: "no", help: c ? "The vendor did not reply in 24 hours. You can send a new offer." : "You did not reply in 24 hours, so this request expired." };
      return c
        ? { label: "Waiting for the vendor", tone: "warn", help: `The vendor has until ${when(b.respond_by)} to reply.` }
        : { label: "New request: reply needed", tone: "warn", help: `Reply by ${when(b.respond_by)} or it expires.` };
    case "quoted":
      if (lapsed) return { label: "Expired", tone: "no", help: "The counter offer was not answered in 24 hours." };
      return c
        ? { label: "Counter offer: your answer needed", tone: "warn", help: `Answer by ${when(b.respond_by)}.` }
        : { label: "Waiting for the customer", tone: "info", help: `The customer has until ${when(b.respond_by)} to answer your counter offer.` };
    case "agreed": return { label: "Price agreed: waiting for payment", tone: "info", help: c ? `Pay by ${when(b.pay_by)} to keep your slot.` : `The customer has until ${when(b.pay_by)} to pay.` };
    case "paid": return { label: "Paid: job booked", tone: "ok", help: "The money is held safely by ServiTrust until the job is done." };
    case "complete": return { label: "Done: waiting for confirmation", tone: "info", help: c ? "Confirm the job if you are happy, or report a problem. If you do nothing, the payment is released automatically 24 hours after the job was marked complete." : "The customer has 24 hours to confirm, or the payment is released to you automatically." };
    case "released": return { label: "Completed and paid out", tone: "ok", help: "" };
    case "declined": return { label: "Declined", tone: "no", help: "" };
    case "withdrawn": return { label: "Withdrawn by customer", tone: "no", help: "" };
    case "expired": return { label: "Expired", tone: "no", help: "" };
    case "disputed": return { label: "In dispute", tone: "warn", help: "Payment is on hold while ServiTrust reviews it." };
    case "refunded": return { label: "Refunded", tone: "info", help: "" };
    default: return { label: b.status, tone: "info", help: "" };
  }
}

export const priceOf = (b: Pick<Booking, "agreed_price" | "quote" | "offer" | "status">) =>
  b.agreed_price ?? (b.status === "quoted" ? b.quote : null) ?? b.offer;

export const priceLabel = (b: Booking) => naira(priceOf(b));

// Turns what a person typed into a time in Nigeria (UTC+1, no daylight saving).
export const lagosIso = (date: string, time: string) => `${date}T${time}:00+01:00`;

// True when a request or counter offer was not answered within its 24 hours.
export function isLapsed(b: Pick<Booking, "status" | "respond_by">) {
  return (b.status === "requested" || b.status === "quoted") && !!b.respond_by && new Date(b.respond_by).getTime() < Date.now();
}

// Neutral wording for the admin screens.
const ADMIN_STATUS: Record<string, string> = {
  requested: "Waiting for vendor", quoted: "Counter offer sent", agreed: "Agreed, waiting for payment", paid: "Paid, job in progress",
  complete: "Complete, waiting for confirmation", released: "Payment released", declined: "Declined", withdrawn: "Withdrawn",
  expired: "Expired", disputed: "In dispute", refunded: "Refunded",
};
export const adminStatus = (s: string) => ADMIN_STATUS[s] ?? s;
export const adminTone = (s: string): Tone =>
  s === "disputed" ? "warn" : s === "released" || s === "paid" ? "ok" : ["declined", "withdrawn", "expired"].includes(s) ? "no" : "info";

export const isFuture = (iso: string | null | undefined) => !!iso && new Date(iso).getTime() > Date.now();
