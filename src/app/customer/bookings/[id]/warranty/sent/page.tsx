import Link from "next/link";
import "../../../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { loadMine } from "@/lib/mine";
import { dayUi } from "@/lib/customer";

export const metadata = { title: "Claim sent · ServiTrust" };
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

export default async function WarrantySent(props: PageProps<"/customer/bookings/[id]/warranty/sent">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const { b, vendor, supabase } = await loadMine(id);
  const { data: c } = await supabase.from("warranty_claims").select("claim_no, respond_by, status").eq("booking_id", b.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps max={760} />
        <div className="c g" style={{ maxWidth: 760, margin: "0 auto" }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Claim sent to the vendor</h1>
          <p className="m" style={{ margin: 0 }}>{vendor} has 3 days to respond and fix the problem. You will be notified in Messages.</p>
          {sp.photos === "failed" ? <div className="banner warn" role="status"><div><b>Some photos were not added</b>Use JPG, PNG or WebP pictures up to 5 MB each.</div></div> : null}
          <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
            <div className="r" style={{ justifyContent: "space-between" }}><b>Warranty claim #W-{String(c?.claim_no ?? 0).padStart(2, "0")}</b><span className="t t-warn">Waiting for vendor</span></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Booking</span><b>#{b.id} · {vendor}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Vendor must respond by</span><b>{c?.respond_by ? dayUi(c.respond_by as string) : "3 days from now"}</b></div>
            <ol style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}><li>Claim sent</li><li>Vendor responds and fixes the problem, within 3 days</li><li>If it is not fixed, an admin reviews your claim</li></ol>
          </div>
          <div className="r"><Link className="b" href="/customer/bookings" style={bt}>Back to my bookings</Link><Link className="o" href={`/customer/messages?b=${b.id}`} style={bt}>Message vendor</Link></div>
        </div>
      </div>
    </ProtoShell>
  );
}
