import Link from "next/link";
import "../../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { loadMine } from "@/lib/mine";
import { naira } from "@/lib/format";
import { totalUi } from "@/lib/customer";
import { paymentMode } from "@/lib/payments";
import { redirect } from "next/navigation";
import { PrintButton } from "@/components/cust/PrintButton";

export const metadata = { title: "Receipt · ServiTrust" };
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

export default async function Receipt(props: PageProps<"/customer/bookings/[id]/receipt">) {
  const { id } = await props.params;
  const { b, vendor, supabase } = await loadMine(id);
  if (!["paid", "complete", "released", "disputed", "refunded"].includes(b.status)) redirect(`/customer/bookings?b=${b.id}`);
  const { data: pay } = await supabase.from("payments").select("tx_ref, raw, created_at").eq("booking_id", b.id).eq("status", "success").order("created_at", { ascending: false }).limit(1).maybeSingle();
  const raw = (pay?.raw ?? {}) as { payment_type?: string; data?: { payment_type?: string } };
  const method = (raw.payment_type ?? raw.data?.payment_type ?? "card").toString().replace(/_/g, " ");
  const held = ["paid", "complete", "disputed"].includes(b.status);
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps now={3} max={760} />
        <div className="c g" style={{ maxWidth: 760, margin: "0 auto", justifyItems: "center", textAlign: "center", padding: 40 }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Payment successful</h1>
          <p className="m" style={{ margin: 0, fontSize: 16 }}>ServiTrust holds your payment until the job is done.</p>
          {paymentMode() === "simulated" ? <p className="m" style={{ margin: 0, fontSize: 14 }}><b>Simulated payment:</b> this is a demo, so no real money has moved.</p> : null}
          <div className="c g" style={{ width: "100%", boxSizing: "border-box", textAlign: "left", background: "var(--bg-page)" }}>
            <div className="r" style={{ justifyContent: "space-between" }}><b>Receipt</b><span className="t">{held ? "Held by ServiTrust" : b.status === "refunded" ? "Refunded" : "Released to vendor"}</span></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Booking</span><b>#{b.id}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Reference</span><b>{pay?.tx_ref ?? "-"}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Vendor</span><b>{vendor}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Service</span><b>{b.service_name}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Payment method</span><b style={{ textTransform: "capitalize" }}>{method}</b></div>
            <div className="r" style={{ justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: 12 }}><b>Amount paid</b><b>{naira(totalUi(b))}</b></div>
          </div>
          {held ? <p className="m" style={{ margin: 0 }}>Vendor not showing up or running late? <Link href={`/customer/bookings/${b.id}/report?from=booking`} style={{ color: "var(--primary)", fontWeight: 700, textDecoration: "underline" }}>Report a problem</Link></p> : null}
          <div className="banner info" style={{ width: "100%", boxSizing: "border-box", textAlign: "left" }}><div><b>Need to reach the vendor?</b>You can message {vendor} about timing, parking or access. Replies appear in your messages and as a notification.</div></div>
          <div className="r" style={{ flexWrap: "wrap", justifyContent: "center" }}>
            <Link className="b" href={`/customer/messages?b=${b.id}`} style={bt}>Message {vendor}</Link>
            <Link className="o" href={`/customer/bookings?b=${b.id}`} style={bt}>View booking</Link>
            <PrintButton label="Download receipt" />
          </div>
        </div>
      </div>
    </ProtoShell>
  );
}
