import { customersOnly } from "@/lib/session";
import Link from "next/link";
import "../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";

export const metadata = { title: "About us · ServiTrust" };

export default async function About() {
  await customersOnly();
  return (
    <ProtoShell>
      <div className="w"><div style={{ maxWidth: "860px", margin: "0 auto" }} className="g"><div><span className="t">About us</span><h1 className="h1" style={{ fontSize: "40px", margin: "14px 0" }}>Trusted services. Better living.</h1><p style={{ fontSize: "18px", color: "var(--ink-600)", margin: "0" }}>ServiTrust helps people find reliable local vendors, and helps good vendors find customers. Every vendor is verified, every payment is protected and every job can be reviewed.</p></div>
<h2 className="h2" style={{ margin: "12px 0 0" }}>What we do</h2><div className="g" style={{ gridTemplateColumns: "repeat(3,1fr)" }}><div className="c"><b>For customers</b><p className="m" style={{ margin: "6px 0 0" }}>Search verified plumbers, electricians, cleaners and more, compare reviews and book in a few steps.</p></div><div className="c"><b>For vendors</b><p className="m" style={{ margin: "6px 0 0" }}>Create a profile, list your services and prices, set your hours and get paid for completed jobs.</p></div><div className="c"><b>Trust and safety</b><p className="m" style={{ margin: "6px 0 0" }}>Vendors are approved by an admin, payments are held until the job is done, and disputes are reviewed.</p></div></div>
<div className="c"><h2 className="h2">Our mission</h2><p className="m" style={{ margin: "0", fontSize: "16px" }}>To make everyday services accessible, reliable and affordable for everyone.</p></div>
<div className="c"><h2 className="h2">Where we work</h2><p className="m" style={{ margin: "0", fontSize: "16px" }}>We are starting in Benin City, Edo State, with selected areas of Lagos.</p></div>
<div className="r" style={{ justifyContent: "center" }}><Link className="b" href="/vendors" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>Find a service</Link><Link className="o" href="/signup" style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>Become a vendor</Link></div></div></div>
    </ProtoShell>
  );
}
