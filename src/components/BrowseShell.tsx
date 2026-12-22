import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { Logo } from "@/components/Logo";
import { Footer } from "@/components/Footer";
import { getSession, homeFor } from "@/lib/session";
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
      <header className="st-top">
        <Logo />
        <div className="st-row">
          {s ? (
            <Link href={homeFor(s.role)} className="st-btn st-primary">Go to my dashboard</Link>
          ) : (
            <>
              <Link href="/login" className="st-btn st-outline">Log in</Link>
              <Link href="/signup" className="st-btn st-primary">Sign up</Link>
            </>
          )}
        </div>
      </header>
      <main className="st-page">{children}</main>
      <Footer />
    </>
  );
}
