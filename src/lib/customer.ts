import type { Booking } from "@/lib/bookings";
import { naira } from "@/lib/format";

const LAGOS = "Africa/Lagos";

// "Mon 7 Dec, 10:00" as in the UI.
export const whenUi = (iso: string) => {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: LAGOS }).format(d).replace(",", "");
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: LAGOS }).format(d);
  return `${day}, ${time}`;
};
export const dayUi = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: LAGOS }).format(new Date(iso)).replace(",", "");
export const timeUi = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: LAGOS }).format(new Date(iso));

export function ago(iso: string, now = Date.now()) {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return "Just now";
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? "" : "s"} ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: LAGOS }).format(new Date(iso));
}

export type UiStatus = { key: string; label: string; cls: string; upcoming: boolean; stepIndex: number };

// The status wording and colour from the UI, for each real booking status.
export function uiStatus(b: Pick<Booking, "status" | "respond_by" | "vendor_cancel_reason">, now = Date.now()): UiStatus {
  const lapsed = b.respond_by ? new Date(b.respond_by).getTime() < now : false;
  switch (b.status) {
    case "requested": return lapsed ? { key: "expired", label: "Expired", cls: "t-no", upcoming: false, stepIndex: 0 } : { key: "negreq", label: "Waiting for vendor's reply", cls: "t-warn", upcoming: true, stepIndex: 0 };
    case "quoted": return lapsed ? { key: "expired", label: "Expired", cls: "t-no", upcoming: false, stepIndex: 1 } : { key: "negquote", label: "Counter price received", cls: "t-info", upcoming: true, stepIndex: 1 };
    case "agreed": return { key: "awaiting", label: "Awaiting payment", cls: "t-warn", upcoming: true, stepIndex: 2 };
    case "paid": return { key: "paid", label: "Paid, job booked", cls: "t-ok", upcoming: true, stepIndex: 2 };
    case "complete": return { key: "confirm", label: "Confirm within 24 hours", cls: "t-warn", upcoming: true, stepIndex: 3 };
    case "released": return { key: "completed", label: "Completed", cls: "t-ok", upcoming: false, stepIndex: 4 };
    case "disputed": return { key: "disputed", label: "In dispute", cls: "t-warn", upcoming: true, stepIndex: 3 };
    case "refunded": return { key: "cancelled", label: "Cancelled and refunded", cls: "t-no", upcoming: false, stepIndex: 0 };
    case "declined": return { key: "declined", label: b.vendor_cancel_reason ? "Cancelled by vendor, refunded" : "Declined", cls: "t-no", upcoming: false, stepIndex: 0 };
    case "withdrawn": return { key: "cancelled", label: "Cancelled", cls: "t-no", upcoming: false, stepIndex: 0 };
    default: return { key: "expired", label: "Expired", cls: "t-no", upcoming: false, stepIndex: 0 };
  }
}

export const STEP_LABELS = ["Requested", "Agree a price", "Paid", "Completed"];

const feeOf = (n: number) => Math.round(n * 1.1);
// The total the customer pays (or would pay) with the service fee.
export function totalUi(b: Pick<Booking, "status" | "agreed_price" | "fee" | "quote" | "offer">) {
  if (b.agreed_price != null) return b.agreed_price + (b.fee ?? Math.round(b.agreed_price * 0.1));
  if (b.status === "quoted" && b.quote) return feeOf(b.quote);
  return feeOf(b.offer);
}
export const totalLabel = (b: Parameters<typeof totalUi>[0] & { status: string }) =>
  ["declined", "withdrawn", "expired"].includes(b.status) && b.agreed_price == null ? "-" : naira(totalUi(b));

// A short tag and wording for a notification, worked out from its text.
export function notifKind(n: { title: string; body: string | null; link: string | null }): { kind: string; cls: string; cta: string } {
  const s = `${n.title} ${n.body ?? ""}`.toLowerCase();
  if (/payment|paid|refund|released|payout|pay /.test(s)) return { kind: "Payment", cls: "t-ok", cta: "View booking" };
  if (/message|replied|chat/.test(s)) return { kind: "Message", cls: "t-info", cta: "Open messages" };
  if (/counter|confirm|reply|answer|expire|action|pay by|cancel|problem|claim|dispute/.test(s)) return { kind: "Action needed", cls: "t-warn", cta: "Open" };
  return { kind: "Booking", cls: "t-info", cta: "View booking" };
}

// Where a notification leads for a customer: the app stores generic links such as /bookings/1050.
export function custLink(link: string | null) {
  if (!link) return "/customer/notifications";
  const m = /^\/bookings\/(\d+)/.exec(link);
  if (m) return `/customer/bookings?b=${m[1]}`;
  return link.startsWith("/customer") || link.startsWith("/vendors") ? link : "/customer";
}
export const nowMs = () => Date.now();
