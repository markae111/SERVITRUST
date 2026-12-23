import "../../../../prototype.css";
import { redirect } from "next/navigation";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { CaseForm } from "@/components/cust/CaseForm";
import { loadMine } from "@/lib/mine";
import { dayUi , nowMs } from "@/lib/customer";

export const metadata = { title: "Report a problem with the work · ServiTrust" };
const REASONS = [
  { value: "same_problem", label: "The same problem has come back" },
  { value: "incomplete", label: "Part of the agreed scope was not done" },
  { value: "new_fault", label: "The work has stopped working" },
  { value: "other", label: "Something else" },
];

export default async function WarrantyPage(props: PageProps<"/customer/bookings/[id]/warranty">) {
  const { id } = await props.params;
  const { s, b, vendor } = await loadMine(id);
  const active = b.status === "released" && !!b.warranty_until && new Date(b.warranty_until).getTime() > nowMs();
  if (!active) redirect(`/customer/bookings?b=${b.id}`);
  const days = Math.max(0, Math.ceil((new Date(b.warranty_until as string).getTime() - nowMs()) / 86400000));
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps max={760} back={{ href: `/customer/bookings/${b.id}/confirmed`, label: "Back to confirm job" }} />
        <div className="c g" style={{ maxWidth: 760, margin: "0 auto" }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Report a problem with the work</h1>
          <p className="m" style={{ margin: 0 }}>Use this if the work has failed after you confirmed the job. The vendor has 3 days to respond and fix it. If it is not fixed, an admin reviews your claim.</p>
          <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
            <div className="r" style={{ justifyContent: "space-between" }}><b>Booking #{b.id}</b><span className="t t-ok">Warranty active</span></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Vendor</span><b>{vendor}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Service</span><b>{b.service_name}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Warranty ends</span><b>{dayUi(b.warranty_until as string)} ({days} day{days === 1 ? "" : "s"} left)</b></div>
          </div>
          <CaseForm kind="warranty" bookingId={b.id} userId={s.id} bookingLabel={`#${b.id} · ${vendor} · ${b.service_name}`} reasons={REASONS} reasonLabel="What is wrong?"
            placeholder="Say what is wrong now and when you noticed it" photoLabel="Photos (recommended)" submitLabel="Send claim to vendor"
            cancelHref={`/customer/bookings/${b.id}/confirmed`} sentHref={`/customer/bookings/${b.id}/warranty/sent`} />
        </div>
      </div>
    </ProtoShell>
  );
}
