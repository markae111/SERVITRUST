import type { SupabaseClient } from "@supabase/supabase-js";

// Picture for each service name, as in the design. Anything else gets the plain "more" tile.
const PICS: Record<string, string> = {
  plumbing: "plumbing.jpg", electrical: "electrical.jpg", cleaning: "cleaning.jpg", repairs: "repairs.jpg",
  "beauty & wellness": "beauty.jpg", painting: "painting.jpg", carpentry: "carpentry.jpg", "ac & cooling": "ac.jpg",
  "pest control": "pest.jpg", tutoring: "tutoring.jpg", gardening: "gardening.jpg", catering: "catering.jpg",
  "auto mechanic": "auto.jpg", "phone & laptop": "devices.jpg", photography: "photo.jpg", "moving & delivery": "moving.svg",
  tailoring: "tailoring.svg", "security & cctv": "security.svg", "solar & generator": "solar.svg", laundry: "laundry.svg",
  "event planning": "events.svg",
};
export const picFor = (name: string) => `/assets/cat-${PICS[name.toLowerCase()] ?? "more.svg"}`;

export type Cat = { id: number; name: string };

export async function loadCats(supabase: SupabaseClient): Promise<Cat[]> {
  const first = await supabase.from("categories").select("id, name").eq("active", true).order("sort_order").order("name");
  if (!first.error) return (first.data ?? []) as Cat[];
  // Before migration 0013 is run there is no sort_order column: fall back to name order.
  const second = await supabase.from("categories").select("id, name").eq("active", true).order("name");
  return (second.data ?? []) as Cat[];
}

const LAGOS = "Africa/Lagos";
export function greeting(now = new Date()) {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: LAGOS }).format(now)) % 24;
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}
const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: LAGOS }).format(d); // 2026-12-23
export function daysUntil(iso: string, now = new Date()) {
  const a = Date.parse(dayKey(new Date(iso)) + "T00:00:00Z");
  const b = Date.parse(dayKey(now) + "T00:00:00Z");
  return Math.round((a - b) / 86400000);
}
export const startsIn = (iso: string) => {
  const n = daysUntil(iso);
  return n <= 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`;
};
export const fmtDate = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: LAGOS }).format(new Date(iso));
export const fmtTime = (iso: string) => new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: LAGOS }).format(new Date(iso)).toUpperCase();
export const fmtShort = (iso: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: LAGOS }).format(new Date(iso));

// "Open today / tomorrow / this week", from the vendor's weekly hours.
export function openTag(weekdays: number[], now = new Date()): string | null {
  if (!weekdays.length) return null;
  const wd = new Date(dayKey(now) + "T12:00:00Z").getUTCDay();
  if (weekdays.includes(wd)) return "Open today";
  if (weekdays.includes((wd + 1) % 7)) return "Open tomorrow";
  return "Open this week";
}
