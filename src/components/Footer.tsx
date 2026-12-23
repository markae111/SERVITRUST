import Link from "next/link";
import { LogoMark } from "@/components/Logo";
import { createClient } from "@/lib/supabase/server";

// The terracotta footer shown on every public page.
export async function Footer() {
  let cats: { id: number; name: string }[] = [];
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("categories").select("id, name").eq("active", true).order("name").limit(6);
    cats = data ?? [];
  } catch { /* the footer still works without categories */ }
  return (
    <footer className="pb-foot">
      <div className="pb-foot-grid">
        <div className="st-stack" style={{ gap: 14, alignContent: "start" }}>
          <Link href="/" className="pb-foot-logo"><span><LogoMark size={34} /></span><b>ServiTrust</b></Link>
          <p>Trusted Services. Better Living.<br />Find verified local vendors, book in minutes and pay securely.</p>
        </div>
        <div className="pb-foot-col">
          <h2>Services</h2>
          {cats.length ? cats.map((c) => <Link key={c.id} href={`/vendors?category=${c.id}`}>{c.name}</Link>) : <Link href="/vendors">All services</Link>}
        </div>
        <div className="pb-foot-col">
          <h2>Company</h2>
          <Link href="/about">About us</Link>
          <Link href="/faq">FAQs</Link>
          <Link href="/signup">Become a vendor</Link>
          <Link href="/login">Log in</Link>
        </div>
        <div className="pb-foot-col">
          <h2>Contact</h2>
          <span>Benin City, Edo State, and Lagos, Nigeria</span>
          <a href="mailto:support@servitrust.example">support@servitrust.example</a>
          <span>Mon to Sat, 8am to 6pm (WAT)</span>
        </div>
      </div>
      <div className="pb-foot-base">
        <span>© 2026 ServiTrust. All rights reserved.</span>
        <nav aria-label="Legal">
          <Link href="/terms">Terms of use</Link>
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/refunds">Refunds and disputes</Link>
          <Link href="/cookies">Cookie policy</Link>
        </nav>
      </div>
    </footer>
  );
}
