"use server";

import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { saveVendorProfile, type VendorFormState } from "@/app/vendor/actions";

// Saves the business details, and the phone number, which lives in profile_contacts.
export async function saveProfileUi(prev: VendorFormState, fd: FormData): Promise<VendorFormState> {
  const s = await requireRole("vendor");
  const phone = String(fd.get("phone") ?? "").replace(/[\s-]/g, "");
  if (phone && !/^(\+234|0)\d{10}$/.test(phone)) return { fieldErrors: { phone: "Enter a phone number with 11 digits." }, fields: Object.fromEntries([...fd.entries()].filter(([k]) => k !== "areas").map(([k, v]) => [k, String(v)])) } as VendorFormState;
  const r = await saveVendorProfile(prev, fd);
  if (phone && !r.error && !r.fieldErrors) {
    const supabase = await createClient();
    const { data: ex } = await supabase.from("profile_contacts").select("id").eq("id", s.id).maybeSingle();
    if (ex) await supabase.from("profile_contacts").update({ phone }).eq("id", s.id);
    else await supabase.from("profile_contacts").insert({ id: s.id, phone });
  }
  return r;
}
