"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { saveAvailability } from "./actions";

const go = (key: "done" | "err", msg: string): never => {
  revalidatePath("/vendor/availability");
  redirect(`/vendor/availability?${key}=${encodeURIComponent(msg)}`);
};

// Weekly hours and the minimum notice, saved together from the "Save" button in the UI.
export async function saveAvailUi(fd: FormData) {
  const s = await requireRole("vendor");
  const m = new FormData();
  for (let d = 0; d < 7; d++) {
    if (fd.get(`closed_${d}`) !== "on") m.set(`open_${d}`, "on");
    m.set(`opens_${d}`, String(fd.get(`opens_${d}`) ?? ""));
    m.set(`closes_${d}`, String(fd.get(`closes_${d}`) ?? ""));
  }
  const r = await saveAvailability({}, m);
  if (r.dayErrors) go("err", Object.values(r.dayErrors)[0]);
  if (r.error) go("err", r.error);
  const hours = Number(fd.get("notice")) === 24 ? 24 : 2;
  const { error } = await (await createClient()).from("vendors").update({ min_notice_hours: hours }).eq("id", s.id);
  if (error) go("err", "We saved your hours but not the notice time. Please try again.");
  go("done", "Saved.");
}

export async function blockDate(fd: FormData) {
  await requireRole("vendor");
  const day = String(fd.get("day") ?? "");
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 80);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) go("err", "Choose a date to block.");
  const today = new Date(Date.now() + 3600000).toISOString().slice(0, 10);
  if (day < today) go("err", "Choose today or a later date.");
  const { error } = await (await createClient()).from("vendor_blocked_dates").insert({ day, reason: reason || null });
  if (error) go("err", error.code === "23505" ? "That date is already blocked." : "We could not block that date. Please try again.");
  go("done", "Date blocked.");
}

export async function unblockDate(fd: FormData) {
  const s = await requireRole("vendor");
  await (await createClient()).from("vendor_blocked_dates").delete().eq("id", String(fd.get("id") ?? "")).eq("vendor_id", s.id);
  go("done", "Date unblocked.");
}
