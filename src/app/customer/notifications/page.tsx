import { AppShell } from "@/components/AppShell";
import { requireRole } from "@/lib/session";
import { CUSTOMER_NAV } from "@/lib/nav";
import { NotificationList } from "@/app/bookings/NotificationList";

export const metadata = { title: "Notifications · ServiTrust" };

export default async function CustomerNotifications() {
  const s = await requireRole("customer");
  return (
    <AppShell title="Customer" name={s.fullName} items={CUSTOMER_NAV}>
      <h1 className="st-title">Notifications</h1>
      <NotificationList userId={s.id} role="customer" />
    </AppShell>
  );
}
