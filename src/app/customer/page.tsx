import { AppShell } from "@/components/AppShell";
import Link from "next/link";
import { requireRole } from "@/lib/session";
import { CUSTOMER_NAV } from "@/lib/nav";

export const metadata = { title: "Home · ServiTrust" };

export default async function CustomerHome() {
  const s = await requireRole("customer");
  return (
    <AppShell title="Customer" name={s.fullName} items={CUSTOMER_NAV}>
      <h1 className="st-title">Welcome, {s.fullName.split(" ")[0] || "there"}</h1>
      <div className="st-card">
        <p>Your account is ready. Find a verified vendor, compare prices and Trust Scores, then send your offer.</p>
        <Link href="/vendors" className="st-btn st-primary">Find a vendor</Link>
      </div>
    </AppShell>
  );
}
