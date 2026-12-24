import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSession, homeFor } from "@/lib/session";
import { AREA_KEYS } from "@/lib/areas";

// Sends each person to the right area for their role.
export default async function DashboardRouter() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.suspended) redirect("/suspended");

  // First sign-in after sign-up: save the phone number the person typed (kept private until a booking is paid).
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const phone = typeof user?.user_metadata?.phone === "string" ? user.user_metadata.phone : null;
  if (phone) {
    const { data: existing } = await supabase.from("profile_contacts").select("id").eq("id", session.id).maybeSingle();
    if (!existing) {
      // A duplicate phone number is refused by the database. Ignore it here; the person can fix it on their profile.
      await supabase.from("profile_contacts").insert({ id: session.id, phone });
    }
  }

  // Vendors: save the business details typed at sign-up (once). The vendor starts as pending.
  if (session.role === "vendor") {
    const meta = user?.user_metadata ?? {};
    const name = typeof meta.business_name === "string" ? meta.business_name : "";
    const categoryId = Number(meta.category_id);
    const city = typeof meta.city === "string" ? meta.city : "";
    const state = meta.state === "edo" || meta.state === "lagos" ? meta.state : null;
    const areas = Array.isArray(meta.areas) ? (meta.areas as unknown[]).filter((a): a is string => typeof a === "string" && AREA_KEYS.includes(a)).slice(0, 20) : [];
    if (name.length >= 2) {
      const { data: vendor } = await supabase.from("vendors").select("id").eq("id", session.id).maybeSingle();
      if (!vendor) {
        await supabase.from("vendors").insert({
          id: session.id,
          business_name: name,
          category_id: Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null,
          city: city || null,
          state,
          areas,
        });
      }
    }
  }
  redirect(homeFor(session.role));
}
