import { CustomerShell } from "@/components/cust/CustomerShell";
import { ProfileClient } from "@/components/cust/ProfileClient";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { initials } from "@/components/Avatar";

export const metadata = { title: "Profile and settings · ServiTrust" };

export default async function Profile() {
  const s = await requireRole("customer");
  const supabase = await createClient();
  const [pf, ct, ad, bk] = await Promise.all([
    supabase.from("profiles").select("avatar_path, notify_booking_updates, notify_promotions, notify_messages").eq("id", s.id).maybeSingle(),
    supabase.from("profile_contacts").select("phone").eq("id", s.id).maybeSingle(),
    supabase.from("saved_addresses").select("id, label, address").eq("user_id", s.id).order("created_at"),
    supabase.from("bookings").select("id", { count: "exact", head: true }).eq("customer_id", s.id).in("status", ["requested", "quoted", "agreed", "paid", "complete", "disputed"]),
  ]);
  const p = pf.data;
  const avatarUrl = p?.avatar_path ? supabase.storage.from("profile-photos").getPublicUrl(p.avatar_path).data.publicUrl : null;
  return (
    <CustomerShell active="profile">
      <div style={{ flex: 1, padding: "32px 40px" }} className="g">
        <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Profile and settings</h1>
        <ProfileClient userId={s.id} name={s.fullName} phone={(ct.data?.phone as string) ?? ""} email={s.email} initials={initials(s.fullName)} avatarUrl={avatarUrl}
          addresses={(ad.data ?? []) as { id: string; label: string; address: string }[]}
          prefs={{ updates: p?.notify_booking_updates ?? true, promos: p?.notify_promotions ?? false, messages: p?.notify_messages ?? true }} inProgress={bk.count ?? 0} />
      </div>
    </CustomerShell>
  );
}
