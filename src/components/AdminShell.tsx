import { AppShell } from "@/components/AppShell";
import { requireRole } from "@/lib/session";

export const ADMIN_NAV = [
  { href: "/admin", label: "Verification queue" },
  { href: "/admin/vendors", label: "Vendors" },
  { href: "/admin/users", label: "People" },
  { href: "/admin/bookings", label: "Bookings" },
  { href: "/admin/disputes", label: "Disputes" },
  { href: "/admin/claims", label: "Warranty claims" },
  { href: "/admin/payments", label: "Payouts and refunds" },
  { href: "/admin/audit", label: "Audit log" },
];

export async function AdminShell({ children }: { children: React.ReactNode }) {
  const s = await requireRole("admin");
  return <AppShell title="Admin" name={s.fullName} items={ADMIN_NAV}>{children}</AppShell>;
}
