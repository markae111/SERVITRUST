"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";

export type HoursState = { error?: string; network?: boolean; fields?: Record<string, string>; saved?: boolean; dayErrors?: Record<number, string> };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function saveAvailability(_prev: HoursState, formData: FormData): Promise<HoursState> {
  const s = await requireRole("vendor");
  const dayErrors: Record<number, string> = {};
  const wanted: { weekday: number; opens: string; closes: string }[] = [];
  const closed: number[] = [];
  for (let d = 0; d < 7; d++) {
    if (formData.get(`open_${d}`) !== "on") { closed.push(d); continue; }
    const opens = String(formData.get(`opens_${d}`) ?? "");
    const closes = String(formData.get(`closes_${d}`) ?? "");
    if (!TIME.test(opens) || !TIME.test(closes)) dayErrors[d] = "Choose an opening and closing time.";
    else if (opens >= closes) dayErrors[d] = "Opening time must be before closing time.";
    else wanted.push({ weekday: d, opens, closes });
  }
  if (Object.keys(dayErrors).length) return { dayErrors };

  const supabase = await createClient();
  const { data: existing, error: e1 } = await supabase.from("vendor_hours").select("weekday").eq("vendor_id", s.id);
  if (e1) return { error: "We could not save your hours. Please try again." };
  const have = new Set((existing ?? []).map((r) => r.weekday));
  const ops = [
    ...wanted.map((w) => have.has(w.weekday)
      ? supabase.from("vendor_hours").update({ opens: w.opens, closes: w.closes }).eq("vendor_id", s.id).eq("weekday", w.weekday)
      : supabase.from("vendor_hours").insert({ vendor_id: s.id, ...w })),
    ...closed.filter((d) => have.has(d)).map((d) => supabase.from("vendor_hours").delete().eq("vendor_id", s.id).eq("weekday", d)),
  ];
  const results = await Promise.all(ops);
  if (results.some((r) => r.error)) return { error: "We could not save all your hours. Please try again." };
  revalidatePath("/vendor/availability");
  return { saved: true };
}
