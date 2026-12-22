import Link from "next/link";
import { Logo } from "@/components/Logo";
import { Footer } from "@/components/Footer";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <>
      <header className="st-top"><Logo /><Link href="/" className="st-btn st-outline">Back to home</Link></header>
      <main className="st-page st-narrow st-stack">
        <h1 className="st-title">{title}</h1>
        <p className="st-muted">Last updated: {updated}</p>
        <div className="st-banner warn" role="note"><b>Draft</b>This is a plain-language draft. It must be reviewed by a Nigerian lawyer before ServiTrust takes real payments.</div>
        {children}
      </main>
      <Footer />
    </>
  );
}

export const Section = ({ h, children }: { h: string; children: React.ReactNode }) => (
  <section className="st-stack" style={{ gap: 8 }}><h2 className="st-h3">{h}</h2>{children}</section>
);
