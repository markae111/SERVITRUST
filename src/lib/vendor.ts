import type { Booking } from "@/lib/bookings";

// "Chika O." from a full name, as the UI shows customers to vendors.
export function custShort(full: string | null | undefined) {
  const p = (full ?? "").trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "Customer";
  return p.length === 1 ? p[0] : `${p[0]} ${p[p.length - 1][0].toUpperCase()}.`;
}

export type VGroup = "new" | "wait" | "upcoming" | "completed" | "declined";

// The vendor-side status wording and colour from the UI.
export function vendStatus(b: Pick<Booking, "status" | "respond_by">, now = Date.now()): { group: VGroup; label: string; cls: string } {
  const lapsed = b.respond_by ? new Date(b.respond_by).getTime() < now : false;
  switch (b.status) {
    case "requested": return lapsed ? { group: "declined", label: "Expired", cls: "t-no" } : { group: "new", label: "New request", cls: "t-warn" };
    case "quoted": return lapsed ? { group: "declined", label: "Expired", cls: "t-no" } : { group: "wait", label: "Waiting for customer", cls: "t-info" };
    case "agreed": return { group: "upcoming", label: "Price agreed", cls: "t-ok" };
    case "paid": return { group: "upcoming", label: "Paid, money held", cls: "t-ok" };
    case "complete": return { group: "wait", label: "Waiting for customer to confirm", cls: "t-warn" };
    case "disputed": return { group: "upcoming", label: "In dispute", cls: "t-warn" };
    case "released": return { group: "completed", label: "Completed", cls: "t-ok" };
    case "refunded": return { group: "declined", label: "Cancelled and refunded", cls: "t-no" };
    case "declined": return { group: "declined", label: "Declined", cls: "t-no" };
    case "withdrawn": return { group: "declined", label: "Withdrawn by customer", cls: "t-no" };
    default: return { group: "declined", label: "Expired", cls: "t-no" };
  }
}

// What the vendor will receive: the agreed price, or the open offer / counter price.
export function vendAmount(b: Pick<Booking, "status" | "agreed_price" | "quote" | "offer">) {
  if (["declined", "withdrawn", "expired", "refunded"].includes(b.status) && b.agreed_price == null) return null;
  if (b.agreed_price != null) return b.agreed_price;
  if (b.status === "quoted") return b.quote ?? b.offer;
  return b.offer;
}

const DAY3 = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const h12 = (t: string) => `${Number(t.slice(0, 2))}:${t.slice(3, 5)}`;

// "Mon to Sat, 8:00 to 18:00" as the UI writes working hours.
export function hoursText(rows: { weekday: number; opens: string | null; closes: string | null }[]) {
  const open = ORDER.filter((d) => rows.some((r) => r.weekday === d && r.opens && r.closes));
  if (!open.length) return "No working hours set yet";
  const get = (d: number) => rows.find((r) => r.weekday === d)!;
  const first = get(open[0]);
  const same = open.every((d) => get(d).opens!.slice(0, 5) === first.opens!.slice(0, 5) && get(d).closes!.slice(0, 5) === first.closes!.slice(0, 5));
  const run = open.every((d, i) => i === 0 || ORDER.indexOf(d) === ORDER.indexOf(open[i - 1]) + 1);
  const days = open.length === 7 ? "Every day" : run && open.length > 2 ? `${DAY3[open[0]]} to ${DAY3[open[open.length - 1]]}` : open.map((d) => DAY3[d]).join(", ");
  return same ? `${days}, ${h12(first.opens!)} to ${h12(first.closes!)}` : `${days}, hours differ by day`;
}
