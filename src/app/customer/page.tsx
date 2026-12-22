import { AppShell } from "@/components/AppShell";
import { requireRole } from "@/lib/session";

export const metadata = { title: "Home · ServiTrust" };

export default async function CustomerHome() {
  const s = await requireRole("customer");
  return (
    <AppShell title="Customer" name={s.fullName} items={[{ href: "/customer", label: "Home" }]}>
      <h1 className="st-title">Welcome, {s.fullName.split(" ")[0] || "there"}</h1>
      <div className="st-card">
        <span className="st-tag info">Next stage</span>
        <p>Your account is ready. Finding vendors, sending offers and booking come in the next stages.</p>
      </div>
    </AppShell>
  );
}
