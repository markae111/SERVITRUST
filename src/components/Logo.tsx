import Link from "next/link";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="st-logo" aria-label="ServiTrust home">
      <i aria-hidden="true">✓</i>
      <span>ServiTrust</span>
    </Link>
  );
}
