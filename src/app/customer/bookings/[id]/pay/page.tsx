import { notFound, redirect } from "next/navigation";
import "../../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { loadMine } from "@/lib/mine";
import { naira } from "@/lib/format";
import { paymentMode } from "@/lib/payments";
import { totalUi, whenUi } from "@/lib/customer";
import { CheckoutActions } from "./CheckoutActions";

export const metadata = { title: "Pay · ServiTrust" };

export default async function Checkout(props: PageProps<"/customer/bookings/[id]/pay">) {
  const { id } = await props.params;
  const { b, vendor } = await loadMine(id);
  if (b.status !== "agreed") redirect(`/customer/bookings?b=${b.id}`);
  if (!b.agreed_price) notFound();
  const total = totalUi(b);
  const simulated = paymentMode() === "simulated";
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps now={2} back={{ href: "/customer/bookings", label: "Back to my bookings" }} />
        <h1 className="h2" style={{ fontSize: 28, margin: "0 0 20px" }}>Pay for booking #{b.id}</h1>
        {simulated ? <div style={{ background: "var(--warning-bg)", borderRadius: 10, padding: "12px 16px", marginBottom: 20, fontSize: 14 }}><b>Demo mode.</b> No real money is used. Payments here are simulated.</div> : null}
        <div className="g" style={{ gridTemplateColumns: "1fr 360px", alignItems: "start" }}>
          <div className="c g"><h2 className="h2" style={{ margin: 0 }}>Payment method</h2><CheckoutActions id={b.id} total={total} simulated={simulated} /></div>
          <div className="c g">
            <h2 className="h2" style={{ margin: 0 }}>Order summary</h2>
            <p className="m" style={{ margin: 0 }}>{vendor} · {b.service_name}<br />{whenUi(b.scheduled_for)} · {b.address}</p>
            <div className="r" style={{ justifyContent: "space-between" }}><span>Your offer</span><span>{naira(b.offer)}</span></div>
            {b.quote ? <div className="r" style={{ justifyContent: "space-between" }}><span>Vendor&apos;s price</span><span>{naira(b.quote)}</span></div> : null}
            <div className="r" style={{ justifyContent: "space-between" }}><span>Agreed price</span><b>{naira(b.agreed_price)}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span>Service fee (10%)</span><b>{naira(b.fee ?? Math.round(b.agreed_price * 0.1))}</b></div>
            <div className="r" style={{ justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: 12 }}><b>Total</b><b>{naira(total)}</b></div>
            <div style={{ background: "#E3F1E8", borderRadius: 10, padding: 14, fontSize: 14, color: "var(--ink-900)" }}><b>Your money is protected.</b> ServiTrust holds it until you confirm the job, or 24 hours after the vendor marks it complete.</div>
          </div>
        </div>
      </div>
    </ProtoShell>
  );
}
