import Link from "next/link";
import "@/app/prototype.css";

// The split sign-in layout from the prototype: terracotta panel with the logo on the left, the form on the right.
export function AuthShell({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="dc">
      <div className="sp">
        <div className="sp-l" style={{ flex: 1, background: "linear-gradient(155deg,#C8643A 0%,#9A3D2A 45%,#4A2A2E 100%)", color: "var(--surface)", display: "grid", placeContent: "center", justifyItems: "center", textAlign: "center", gap: 16, padding: 40 }}>
          <Link href="/" style={{ display: "grid", justifyItems: "center", gap: 16, color: "var(--surface)" }}>
            <span style={{ width: 112, height: 112, borderRadius: 28, background: "var(--surface)", display: "grid", placeItems: "center" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/51c80a8944836e6c19c9feb4f60abab5.png" alt="" style={{ height: 76, width: "auto" }} />
            </span>
            <span style={{ font: "700 40px Inter,sans-serif" }}>ServiTrust</span>
          </Link>
          <p style={{ margin: 0, fontSize: 18, color: "#F8E3D6" }}>Trusted Services. Better Living.</p>
        </div>
        <div className="sp-r" style={{ flex: 1, background: "var(--bg-soft)", display: "grid", placeItems: "center", padding: 32 }}>
          <div className="g auth-col" style={{ width: "100%", maxWidth: wide ? 560 : 440 }}>
            <Link href="/" className="m" style={{ textDecoration: "underline" }}>Back to home</Link>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
