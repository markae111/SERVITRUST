import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { NotificationList } from "@/app/bookings/NotificationList";

export const metadata = { title: "Notifications · ServiTrust" };

export default async function VendorNotifications() {
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked");
  return (
    <VendorShell>
      <h1 className="st-title">Notifications</h1>
      <NotificationList userId={s.id} role="vendor" />
    </VendorShell>
  );
}
