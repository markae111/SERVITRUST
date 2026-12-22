import { AppShell } from "@/components/AppShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { vendorPhotoUrl } from "@/components/Avatar";

// The vendor menu. Until an admin approves the vendor, every item except Overview and Profile is locked.
export async function VendorShell({ children }: { children: React.ReactNode }) {
  const s = await requireRole("vendor");
  const live = vendorIsLive(await getVendorState());
  // Separate query, so the menu still works if the photo column has not been added yet.
  const supabase = await createClient();
  const { data: ph } = await supabase.from("vendors").select("photo_path").eq("id", s.id).maybeSingle();
  const photoUrl = await vendorPhotoUrl(ph?.photo_path);
  const items = [
    { href: "/vendor", label: "Overview" },
    { href: "/vendor/bookings", label: "Bookings", locked: !live },
    { href: "/vendor/services", label: "My services", locked: !live },
    { href: "/vendor/availability", label: "Availability", locked: !live },
    { href: "/vendor/earnings", label: "Earnings", locked: !live },
    { href: "/vendor/reviews", label: "Reviews", locked: !live },
    { href: "/vendor/messages", label: "Messages", locked: !live },
    { href: "/vendor/notifications", label: "Notifications", locked: !live },
    { href: "/vendor/profile", label: "Profile and verification" },
  ];
  return (
    <AppShell title="Vendor" name={s.fullName} items={items} photoUrl={photoUrl}>
      {children}
    </AppShell>
  );
}
