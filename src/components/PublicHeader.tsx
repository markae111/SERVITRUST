import Link from "next/link";
import { Logo } from "@/components/Logo";
import { getSession, homeFor } from "@/lib/session";

const LINKS: [string, string][] = [["Home", "/"], ["Find services", "/vendors"], ["About us", "/about"], ["FAQs", "/faq"]];

// The top bar for pages anyone can open.
export async function PublicHeader() {
  const s = await getSession();
  return (
    <header className="pb-top">
      <Logo />
      <nav aria-label="Main" className="pb-links">
        {LINKS.map(([t, h]) => <Link key={h} href={h}>{t}</Link>)}
      </nav>
      <div className="st-row">
        {s ? (
          <Link href={homeFor(s.role)} className="st-btn st-primary">My dashboard</Link>
        ) : (
          <>
            <Link href="/login" className="st-btn st-outline">Log in</Link>
            <Link href="/signup" className="st-btn st-primary">Sign up</Link>
          </>
        )}
      </div>
    </header>
  );
}
