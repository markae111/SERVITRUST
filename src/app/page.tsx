import Link from "next/link";
import { Logo } from "@/components/Logo";
import { getSession, homeFor } from "@/lib/session";

export default async function Home() {
  const session = await getSession();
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
      <main className="st-page" style={{ textAlign: "center", paddingTop: 72 }}>
        <h1 style={{ fontSize: "var(--fs-h1)", fontWeight: 800, lineHeight: 1.15 }}>Trusted Services. Better Living.</h1>
        <p style={{ fontSize: "var(--fs-lead)", color: "var(--ink-600)" }}>Find trusted local vendors, agree a price, and pay safely.</p>
        <div className="st-row" style={{ justifyContent: "center" }}>
          <Link href="/vendors" className="st-btn st-outline">Browse vendors</Link>
        </div>
        {!session ? (
          <div className="st-row" style={{ justifyContent: "center" }}>
            <Link href="/signup" className="st-btn st-primary">Create an account</Link>
            <Link href="/login" className="st-btn st-outline">Log in</Link>
          </div>
        ) : null}
      </main>
    </>
  );
}
