import Link from "next/link";
import "@/app/prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";

// Layout from the prototype's Terms and Privacy pages: narrow column, back link, 40px title, one notice, then sections.
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <ProtoShell>
      <div className="w">
        <div style={{ maxWidth: 760, margin: "0 auto" }} className="g">
          <Link className="backlink" href="/"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5"></path><path d="M12 19l-7-7 7-7"></path></svg>Back</Link>
          <h1 className="h1" style={{ fontSize: 40 }}>{title}</h1>
          <div style={{ background: "var(--warning-bg)", borderRadius: 10, padding: "12px 16px", fontSize: 14 }} role="note"><b>Draft.</b> This is a plain-language draft. It must be reviewed by a Nigerian lawyer before ServiTrust takes real payments. Last updated: {updated}</div>
          {children}
        </div>
      </div>
    </ProtoShell>
  );
}

export const Section = ({ h, children }: { h: string; children: React.ReactNode }) => (
  <div className="legal-sec"><h2 className="h2">{h}</h2>{children}</div>
);
