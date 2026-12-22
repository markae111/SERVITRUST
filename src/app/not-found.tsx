import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <>
      <header className="st-top"><Logo /></header>
      <main className="st-page st-narrow st-stack" style={{ textAlign: "center", paddingTop: 64 }}>
        <h1 className="st-title">We could not find that page</h1>
        <p className="st-muted">The link may be old, or the page may have moved.</p>
        <div className="st-row" style={{ justifyContent: "center" }}>
          <Link href="/" className="st-btn st-primary">Go to home</Link>
          <Link href="/vendors" className="st-btn st-outline">Find a vendor</Link>
        </div>
      </main>
    </>
  );
}
