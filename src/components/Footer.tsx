import Link from "next/link";

export function Footer() {
  return (
    <footer style={{ borderTop: "1px solid var(--line)", marginTop: 48, padding: "24px 16px", textAlign: "center" }}>
      <nav aria-label="Legal" className="st-row" style={{ justifyContent: "center", flexWrap: "wrap", gap: 20 }}>
        <Link href="/terms">Terms of use</Link>
        <Link href="/privacy">Privacy policy</Link>
        <Link href="/refunds">Refunds and disputes</Link>
      </nav>
      <p className="st-muted" style={{ marginTop: 8 }}>ServiTrust · Trusted Services. Better Living.</p>
    </footer>
  );
}
