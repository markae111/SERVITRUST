import { AppShell } from "@/components/AppShell";
import { PublicHeader } from "@/components/PublicHeader";
import { Footer } from "@/components/Footer";
import { getSession } from "@/lib/session";
import { CUSTOMER_NAV } from "@/lib/nav";

// The frame for pages anyone can open (search, vendor profiles).
// Signed-in customers keep their menu; everyone else gets a simple top bar.
export async function BrowseShell({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  if (s && !s.suspended && s.role === "customer") {
    return <AppShell title="Customer" name={s.fullName} items={CUSTOMER_NAV}>{children}</AppShell>;
  }
  return (
    <>
      <PublicHeader />
      <main className="st-page">{children}</main>
      <Footer />
    </>
  );
}
