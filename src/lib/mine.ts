import { notFound } from "next/navigation";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";

// Loads one of the signed-in customer's bookings and the vendor's name. Anything else is a 404.
export async function loadMine(raw: string) {
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const s = await requireRole("customer");
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(BOOKING_COLS).eq("id", id).eq("customer_id", s.id).maybeSingle();
  if (!data) notFound();
  const b = data as Booking;
  const { data: v } = await supabase.from("vendors").select("business_name").eq("id", b.vendor_id).maybeSingle();
  return { s, supabase, b, vendor: (v?.business_name as string | undefined) ?? "Vendor" };
}
