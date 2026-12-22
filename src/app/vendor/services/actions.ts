"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";

export type ServiceState = {
  error?: string;
  network?: boolean;
  fields?: Record<string, string>;
  fieldErrors?: Record<string, string>;
  saved?: boolean;
};

const MAX_SERVICES = 30;

export async function saveService(_prev: ServiceState, formData: FormData): Promise<ServiceState> {
  const s = await requireRole("vendor");
  const id = String(formData.get("id") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const priceRaw = String(formData.get("starting_price") ?? "").replace(/[,\s₦]/g, "");
  const warrantyRaw = String(formData.get("warranty_days") ?? "0").trim() || "0";
  const included = String(formData.get("included") ?? "").trim();
  const price = Number(priceRaw);
  const warranty = Number(warrantyRaw);

  const typed = Object.fromEntries([...formData.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
  const fieldErrors: Record<string, string> = {};
  if (name.length < 2 || name.length > 100) fieldErrors.name = "Enter the service name (2 to 100 characters).";
  if (priceRaw === "" || !Number.isInteger(price) || price < 0 || price > 10_000_000) {
    fieldErrors.starting_price = "Enter a whole number in Naira, like 8000.";
  }
  if (!Number.isInteger(warranty) || warranty < 0 || warranty > 365) {
    fieldErrors.warranty_days = "Enter a number of days from 0 to 365. Use 0 for no warranty.";
  }
  if (included.length > 1000) fieldErrors.included = "Keep this under 1000 characters.";
  if (Object.keys(fieldErrors).length) return { fieldErrors, fields: typed };

  const supabase = await createClient();
  const { data: all, error: listErr } = await supabase.from("vendor_services").select("id, name").eq("vendor_id", s.id);
  if (listErr) return { error: "We could not save this service. Please try again.", fields: typed };
  const rows = all ?? [];
  if (rows.some((r) => r.id !== id && r.name.trim().toLowerCase() === name.toLowerCase())) {
    return { fieldErrors: { name: "You already have a service with this name." }, fields: typed };
  }
  if (!id && rows.length >= MAX_SERVICES) {
    return { error: `You can list up to ${MAX_SERVICES} services. Remove one first.`, fields: typed };
  }

  const values = { name, starting_price: price, warranty_days: warranty, included: included || null };
  const { error } = id
    ? await supabase.from("vendor_services").update(values).eq("id", id).eq("vendor_id", s.id)
    : await supabase.from("vendor_services").insert({ vendor_id: s.id, ...values });
  if (error) return { error: "We could not save this service. Please try again.", fields: typed };
  revalidatePath("/vendor/services");
  return { saved: true };
}

export async function deleteService(_prev: ServiceState, formData: FormData): Promise<ServiceState> {
  const s = await requireRole("vendor");
  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Service not found." };
  const supabase = await createClient();
  const { error } = await supabase.from("vendor_services").delete().eq("id", id).eq("vendor_id", s.id);
  if (error) return { error: "We could not remove this service. Please try again." };
  revalidatePath("/vendor/services");
  return { saved: true };
}
