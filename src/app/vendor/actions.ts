"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { AREA_KEYS } from "@/lib/areas";

export type VendorFormState = {
  error?: string;
  network?: boolean;
  fields?: Record<string, string>;
  saved?: boolean;
  fieldErrors?: Record<string, string>;
};

export async function saveVendorProfile(_prev: VendorFormState, formData: FormData): Promise<VendorFormState> {
  const s = await requireRole("vendor");
  const businessName = String(formData.get("business_name") ?? "").trim();
  const categoryId = Number(formData.get("category_id"));
  const city = String(formData.get("city") ?? "").trim();
  const bio = String(formData.get("bio") ?? "").trim();
  const priceRaw = String(formData.get("starting_price") ?? "").replace(/[,\s₦]/g, "");
  const price = Number(priceRaw);
  const state = String(formData.get("state") ?? "").trim();
  const area = String(formData.get("area") ?? "").trim();
  const optInt = (k: string) => { const r = String(formData.get(k) ?? "").replace(/[,\s₦]/g, ""); return r === "" ? null : Number(r); };
  const callOutFee = optInt("call_out_fee"), callOutKm = optInt("call_out_radius_km"), extraHour = optInt("extra_hour_rate");

  const fieldErrors: Record<string, string> = {};
  if (businessName.length < 2 || businessName.length > 120) fieldErrors.business_name = "Enter your business name.";
  if (!Number.isInteger(categoryId) || categoryId <= 0) fieldErrors.category_id = "Choose a category.";
  if (city.length < 2) fieldErrors.city = "Enter the city you work in.";
  if (bio.length < 10) fieldErrors.bio = "Write a short description of at least 10 characters.";
  if (priceRaw === "" || !Number.isInteger(price) || price < 0 || price > 10_000_000) {
    fieldErrors.starting_price = "Enter a whole number in Naira, like 5000.";
  }
  if (state && !["edo", "lagos"].includes(state)) fieldErrors.state = "Choose Edo or Lagos.";
  if (area && !AREA_KEYS.includes(area)) fieldErrors.area = "Choose an area from the list.";
  const bad = (n: number | null, lo: number, hi: number) => n !== null && (!Number.isInteger(n) || n < lo || n > hi);
  if (bad(callOutFee, 0, 1_000_000)) fieldErrors.call_out_fee = "Enter a whole number in Naira, or leave it empty.";
  if (bad(callOutKm, 1, 500)) fieldErrors.call_out_radius_km = "Enter a distance from 1 to 500 km, or leave it empty.";
  if (bad(extraHour, 0, 1_000_000)) fieldErrors.extra_hour_rate = "Enter a whole number in Naira, or leave it empty.";
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("vendors").select("id").eq("id", s.id).maybeSingle();
  const values = { business_name: businessName, category_id: categoryId, city, bio, starting_price: price };
  const extra = { state: state || null, area: area || null, call_out_fee: callOutFee, call_out_radius_km: callOutKm, extra_hour_rate: extraHour };
  const { error } = existing
    ? await supabase.from("vendors").update({ ...values, ...extra }).eq("id", s.id)
    : await supabase.from("vendors").insert({ id: s.id, ...values, ...extra });
  if (error) return { error: "We could not save your profile. Please try again." };
  revalidatePath("/vendor", "layout");
  return { saved: true };
}

export async function submitForReview(): Promise<VendorFormState> {
  await requireRole("vendor");
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_vendor_for_review");
  if (error) {
    // The database gives a plain message, for example "Upload a photo of your ID before submitting".
    return { error: error.message };
  }
  revalidatePath("/vendor", "layout");
  redirect("/vendor");
}
