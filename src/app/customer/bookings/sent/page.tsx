import Link from "next/link";
import { notFound } from "next/navigation";
import "../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { loadMine } from "@/lib/mine";
import { naira } from "@/lib/format";
import { whenUi } from "@/lib/customer";

export const metadata = { title: "Request sent · ServiTrust" };
const bt = { display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" } as const;

export default async function BookingSent(props: PageProps<"/customer/bookings/sent">) {
  const sp = await props.searchParams;
  const raw = Array.isArray(sp.b) ? sp.b[0] : sp.b;
  if (!raw) notFound();
  const { b, vendor } = await loadMine(raw);
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps now={1} max={760} />
        <div className="c g" style={{ maxWidth: 560, margin: "0 auto", justifyItems: "center", textAlign: "center", padding: 28 }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Booking request sent</h1>
          <p className="m" style={{ margin: 0, fontSize: 16 }}>{vendor} will read your description and your offer, then reply in Messages. You pay only after you agree on a price.</p>
          {sp.photos === "failed" ? <div className="banner warn" role="status" style={{ width: "100%", boxSizing: "border-box", textAlign: "left" }}><div><b>Some photos were not added</b>Use JPG, PNG or WebP pictures up to 5 MB each.</div></div> : null}
          <div className="c g" style={{ width: "100%", boxSizing: "border-box", textAlign: "left", background: "var(--bg-page)", boxShadow: "none" }}>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Service</span><b>{b.service_name}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">When</span><b>{whenUi(b.scheduled_for)}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Address</span><b>{b.address}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Your offer</span><b>{naira(b.offer)}</b></div>
            <div className="g" style={{ gap: 2 }}><span className="m">Your description</span><b style={{ fontWeight: 600 }}>{b.description}</b></div>
          </div>
          <div className="g" style={{ width: "100%", textAlign: "left", gap: 6 }}>
            <b>What happens next</b>
            <ol className="m" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7, fontSize: 14 }}>
              <li>{vendor} usually replies within a few hours. They can accept your offer, send one counter price, or decline.</li>
              <li>If they send a counter price, you can accept it or decline, right in the chat.</li>
              <li>You pay only after you and the vendor agree. If they do not reply within 24 hours, the request expires and you are not charged.</li>
            </ol>
          </div>
          <div className="r" style={{ justifyContent: "center", flexWrap: "wrap" }}>
            <Link className="b p" href={`/customer/messages?b=${b.id}`} style={bt}>Open chat with {vendor}</Link>
            <Link className="o" href="/customer/bookings" style={bt}>View my bookings</Link>
          </div>
        </div>
      </div>
    </ProtoShell>
  );
}
