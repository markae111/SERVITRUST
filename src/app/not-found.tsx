import Link from "next/link";
import "./prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";

export default function NotFound() {
  return (
    <ProtoShell>
      <div className="w"><div className="c g" style={{ maxWidth: "640px", margin: "24px auto", justifyItems: "center", textAlign: "center", padding: "36px" }}><div style={{ font: "700 72px/1 Inter,sans-serif", background: "linear-gradient(135deg,var(--primary-500),var(--primary-700))", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }}>404</div><h1 className="h2" style={{ margin: "0", fontSize: "28px" }}>Page not found</h1><p className="m" style={{ margin: "0", fontSize: "16px" }}>The page you are looking for does not exist or has moved.</p><div className="r"><Link className="b" href="/" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>Go to home</Link><Link className="o" href="/vendors" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>Find a service</Link></div></div></div>
    </ProtoShell>
  );
}
