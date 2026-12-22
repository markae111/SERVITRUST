"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";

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

  const fieldErrors: Record<string, string> = {};
  if (businessName.length < 2 || businessName.length > 120) fieldErrors.business_name = "Enter your business name.";
  if (!Number.isInteger(categoryId) || categoryId <= 0) fieldErrors.category_id = "Choose a category.";
  if (city.length < 2) fieldErrors.city = "Enter the city you work in.";
  if (bio.length < 10) fieldErrors.bio = "Write a short description of at least 10 characters.";
  if (priceRaw === "" || !Number.isInteger(price) || price < 0 || price > 10_000_000) {
    fieldErrors.starting_price = "Enter a whole number in Naira, like 5000.";
  }
  if (Object.keys(fieldErrors).length) return { fieldErrors };

  const supabase = await createClient();
  const { data: existing } = await supabase.from("vendors").select("id").eq("id", s.id).maybeSingle();
  const values = { business_name: businessName, category_id: categoryId, city, bio, starting_price: price };
  const { error } = existing
    ? await supabase.from("vendors").update(values).eq("id", s.id)
    : await supabase.from("vendors").insert({ id: s.id, ...values });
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
