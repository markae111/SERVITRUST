import Link from "next/link";
import "../../../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { loadMine } from "@/lib/mine";

export const metadata = { title: "Report received · ServiTrust" };
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

export default async function ReportSent(props: PageProps<"/customer/bookings/[id]/report/sent">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const { b, vendor, supabase } = await loadMine(id);
  const { data: d } = await supabase.from("disputes").select("case_no, resolved_at").eq("booking_id", b.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps max={760} />
        <div className="c g" style={{ maxWidth: 760, margin: "0 auto" }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Report received</h1>
          <p className="m" style={{ margin: 0 }}>An admin will review your report and message you and the vendor separately.</p>
          {sp.photos === "failed" ? <div className="banner warn" role="status"><div><b>Some photos were not added</b>Use JPG, PNG or WebP pictures up to 5 MB each.</div></div> : null}
          <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
            <div className="r" style={{ justifyContent: "space-between" }}><b>Case #{d?.case_no ?? "-"}</b><span className="t t-warn">{d?.resolved_at ? "Resolved" : "Open"}</span></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Booking</span><b>#{b.id} · {vendor}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Payment</span><b>On hold until the case is resolved</b></div>
          </div>
          <div className="r"><Link className="b" href="/customer/bookings" style={bt}>Back to my bookings</Link><Link className="o" href={`/customer/messages?b=${b.id}`} style={bt}>Message support</Link></div>
        </div>
      </div>
    </ProtoShell>
  );
}
