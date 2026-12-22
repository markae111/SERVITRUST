import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Footer } from "@/components/Footer";
import { createClient } from "@/lib/supabase/server";
import { getSession, homeFor } from "@/lib/session";

const STEPS = [
  ["Find", "Search verified vendors near you and compare their prices and Trust Scores."],
  ["Offer", "Choose a service and send your offer. The vendor accepts, suggests one price, or declines."],
  ["Pay safely", "Pay the agreed price plus a small fee. ServiTrust holds the money, not the vendor."],
  ["Confirm", "When the job is done, confirm it. Only then is the vendor paid. Not happy? Report a problem."],
];

const TRUST = [
  ["Every vendor is checked", "Vendors upload an ID and an admin approves them before they appear in search."],
  ["Your money is held", "The vendor is paid only after you confirm the job, or 24 hours after they finish."],
  ["Honest reviews", "Only customers who finished a booking can leave a review."],
  ["Warranty on the work", "Many services come with a warranty. If the problem comes back, you can claim."],
];

export default async function Home() {
  const session = await getSession();
  const supabase = await createClient();
  const { data: cats } = await supabase.from("categories").select("id, name").eq("active", true).order("name");
  return (
    <>
      <header className="st-top">
        <Logo />
        <div className="st-row">
          {session ? (
            <Link href={homeFor(session.role)} className="st-btn st-primary">Go to my dashboard</Link>
          ) : (
            <>
              <Link href="/login" className="st-btn st-outline">Log in</Link>
              <Link href="/signup" className="st-btn st-primary">Sign up</Link>
            </>
          )}
        </div>
      </header>
      <main className="st-page st-stack" style={{ gap: 48 }}>
        <section style={{ textAlign: "center", paddingTop: 48 }} className="st-stack">
          <h1 style={{ fontSize: "var(--fs-h1)", fontWeight: 800, lineHeight: 1.15 }}>Trusted Services. Better Living.</h1>
          <p style={{ fontSize: "var(--fs-lead)", color: "var(--ink-600)" }}>Find trusted local vendors, agree a price, and pay safely.</p>
          <div className="st-row" style={{ justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/vendors" className="st-btn st-primary">Find a vendor</Link>
            {!session ? <Link href="/signup" className="st-btn st-outline">Create a free account</Link> : null}
          </div>
        </section>

        <section className="st-stack" aria-labelledby="how">
          <h2 id="how" className="st-title">How it works</h2>
          <ol className="st-grid2" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {STEPS.map(([t, d], i) => (
              <li key={t} className="st-card st-stack" style={{ gap: 6 }}>
                <b className="st-h3">{i + 1}. {t}</b><span>{d}</span>
              </li>
            ))}
          </ol>
        </section>

        <section className="st-stack" aria-labelledby="why">
          <h2 id="why" className="st-title">Why you can trust ServiTrust</h2>
          <div className="st-grid2">
            {TRUST.map(([t, d]) => (
              <div key={t} className="st-card st-stack" style={{ gap: 6 }}><b className="st-h3">{t}</b><span>{d}</span></div>
            ))}
          </div>
        </section>

        {(cats ?? []).length ? (
          <section className="st-stack" aria-labelledby="cats">
            <h2 id="cats" className="st-title">Popular categories</h2>
            <div className="st-row" style={{ flexWrap: "wrap" }}>
              {(cats ?? []).map((c) => <Link key={c.id} href={`/vendors?category=${c.id}`} className="st-btn st-outline">{c.name}</Link>)}
            </div>
          </section>
        ) : null}

        {!session ? (
          <section className="st-card st-stack" style={{ textAlign: "center" }}>
            <h2 className="st-title">Do you offer a service?</h2>
            <p>Join as a vendor, get verified, and receive booking requests from customers near you.</p>
            <div><Link href="/signup" className="st-btn st-primary">Become a vendor</Link></div>
          </section>
        ) : null}
      </main>
      <Footer />
    </>
  );
}
