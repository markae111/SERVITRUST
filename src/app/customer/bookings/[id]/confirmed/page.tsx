import Link from "next/link";
import "../../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { loadMine } from "@/lib/mine";
import { naira } from "@/lib/format";
import { totalUi , nowMs } from "@/lib/customer";

export const metadata = { title: "Job confirmed · ServiTrust" };
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;
const longDay = (iso: string) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Lagos" }).format(new Date(iso)).replace(",", "");

export default async function JobConfirmed(props: PageProps<"/customer/bookings/[id]/confirmed">) {
  const { id } = await props.params;
  const { b, vendor } = await loadMine(id);
  const fee = b.fee ?? 0;
  const daysLeft = b.warranty_until ? Math.max(0, Math.ceil((new Date(b.warranty_until).getTime() - nowMs()) / 86400000)) : 0;
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps now={4} max={760} />
        <div className="c g" style={{ maxWidth: 760, margin: "0 auto" }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Thanks for confirming</h1>
          <p className="m" style={{ margin: 0 }}>The payment has been released to {vendor}.</p>
          <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
            <div className="r" style={{ justifyContent: "space-between" }}><b>Booking #{b.id}</b><span className="t t-ok">Completed</span></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Paid to the vendor</span><b>{naira(b.agreed_price ?? 0)}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">ServiTrust service fee</span><b>{naira(fee)}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><b>Total paid</b><b>{naira(totalUi(b))}</b></div>
          </div>
          {b.warranty_until ? (
            <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
              <div className="r" style={{ justifyContent: "space-between" }}><b>Your warranty</b><span className="t t-ok">{daysLeft} day{daysLeft === 1 ? "" : "s"} left</span></div>
              <p className="m" style={{ margin: 0 }}>{vendor} guarantees this work until {longDay(b.warranty_until)}. If the problem comes back, report it and the vendor has 3 days to fix it. If it is not fixed, an admin reviews your claim.</p>
              <Link className="o" href={`/customer/bookings/${b.id}/warranty`} style={{ ...bt, justifySelf: "start" }}>Report a problem with the work</Link>
            </div>
          ) : null}
          <p className="m" style={{ margin: 0 }}>How was the job? Your review helps other customers.</p>
          <div className="r"><Link className="b p" href={`/customer/reviews?b=${b.id}`} style={bt}>Leave a review</Link><Link className="o" href="/customer/bookings" style={bt}>Back to my bookings</Link></div>
        </div>
      </div>
    </ProtoShell>
  );
}
