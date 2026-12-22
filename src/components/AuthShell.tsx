import Link from "next/link";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="st-split">
      <div className="st-split-l">
        <Link href="/" style={{ display: "grid", justifyItems: "center", gap: 16, color: "#fff", textDecoration: "none" }}>
          <span className="st-mark" aria-hidden="true">✓</span>
          <span style={{ font: "700 40px Inter, sans-serif" }}>ServiTrust</span>
        </Link>
        <p style={{ fontSize: 18, color: "#F8E3D6" }}>Trusted Services. Better Living.</p>
      </div>
      <div className="st-split-r">
        <div>
          <Link href="/" className="st-muted" style={{ textDecoration: "underline" }}>Back to home</Link>
          {children}
        </div>
      </div>
    </div>
  );
}
