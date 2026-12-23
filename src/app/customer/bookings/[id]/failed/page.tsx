import Link from "next/link";
import "../../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { loadMine } from "@/lib/mine";
import { naira } from "@/lib/format";
import { PAY_MESSAGES, isPayResult } from "@/lib/payments";
import { totalUi, whenUi } from "@/lib/customer";

export const metadata = { title: "Payment failed · ServiTrust" };
const bt = { display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" } as const;

export default async function PaymentFailed(props: PageProps<"/customer/bookings/[id]/failed">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const why = Array.isArray(sp.why) ? sp.why[0] : sp.why;
  const { b, vendor } = await loadMine(id);
  const msg = isPayResult(why) ? PAY_MESSAGES[why] : PAY_MESSAGES.failed;
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps now={2} max={760} back={{ href: `/customer/bookings/${b.id}/pay`, label: "Back to checkout" }} />
        <div className="c g" style={{ maxWidth: 560, margin: "0 auto", justifyItems: "center", textAlign: "center", padding: 28 }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Payment failed</h1>
          <p className="m" style={{ margin: 0, fontSize: 16 }}>Your payment did not go through and you have not been charged. The booking is still waiting for payment.</p>
          <div className="c g" style={{ width: "100%", boxSizing: "border-box", textAlign: "left", background: "var(--bg-page)", boxShadow: "none" }}>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Booking</span><b>#{b.id} · {vendor}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Total</span><b>{naira(totalUi(b))}</b></div>
          </div>
          <div className="banner err" style={{ width: "100%", boxSizing: "border-box", textAlign: "left" }} role="alert"><div><b>{msg.title}</b>{msg.text}{b.pay_by ? ` Your slot is held until ${whenUi(b.pay_by)}, then it is released.` : ""}</div></div>
          <div className="g" style={{ width: "100%", textAlign: "left", gap: 6 }}>
            <b>Why this can happen</b>
            <ul className="m" style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7, fontSize: 14 }}>
              <li>Not enough balance, or a daily limit was reached</li>
              <li>The bank needs you to approve the payment in your banking app</li>
              <li>The card details were entered incorrectly</li>
            </ul>
          </div>
          <div className="r" style={{ flexWrap: "wrap", justifyContent: "center" }}>
            <Link className="b" href={`/customer/bookings/${b.id}/pay`} style={bt}>Try again</Link>
            <Link className="o" href={`/customer/bookings/${b.id}/pay`} style={bt}>Pay by bank transfer instead</Link>
            <Link className="o" href="/customer/bookings" style={bt}>Back to my bookings</Link>
          </div>
          <p className="m" style={{ margin: 0, fontSize: 13 }}>Still stuck? <a href="mailto:support@servitrust.example" style={{ textDecoration: "underline" }}>Contact support</a></p>
        </div>
      </div>
    </ProtoShell>
  );
}
