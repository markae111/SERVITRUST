import Image from "next/image";
import Link from "next/link";

// The ServiTrust logo: the S-and-tick mark plus the name. Use light on dark backgrounds.
export function Logo({ href = "/", light = false, size = 34 }: { href?: string; light?: boolean; size?: number }) {
  return (
    <Link href={href} className={`st-logo${light ? " light" : ""}`} aria-label="ServiTrust home">
      <Image src="/logo-mark.png" alt="" width={Math.round(size * 0.914)} height={size} priority />
      <span><span className="a">Servi</span><span className="b">Trust</span></span>
    </Link>
  );
}

// The mark alone, for tiles and small spaces.
export function LogoMark({ size = 48 }: { size?: number }) {
  return <Image src="/logo-mark.png" alt="" width={Math.round(size * 0.914)} height={size} aria-hidden="true" />;
}
