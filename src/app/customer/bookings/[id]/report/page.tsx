import "../../../../prototype.css";
import { redirect } from "next/navigation";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { CaseForm } from "@/components/cust/CaseForm";
import { loadMine } from "@/lib/mine";

export const metadata = { title: "Report a problem · ServiTrust" };

const BEFORE = ["The vendor did not arrive", "The vendor is running late", "The vendor cancelled", "The price changed", "Something else"];
const AFTER = ["The vendor marked the job complete but did not come", "The work was not finished", "Poor workmanship", "The price was different from what we agreed", "Something else"];

export default async function ReportPage(props: PageProps<"/customer/bookings/[id]/report">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const { s, b, vendor } = await loadMine(id);
  if (!["paid", "complete"].includes(b.status)) redirect(`/customer/bookings?b=${b.id}`);
  const afterJob = b.status === "complete" && (Array.isArray(sp.from) ? sp.from[0] : sp.from) !== "booking";
  const label = `#${b.id} · ${vendor} · ${b.service_name}`;
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps max={760} back={afterJob ? { href: `/customer/bookings/${b.id}/confirm`, label: "Back to confirm job" } : { href: `/customer/bookings/${b.id}/receipt`, label: "Back to receipt" }} />
        <div className="c g" style={{ maxWidth: 760, margin: "0 auto" }}>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>{afterJob ? "Report a problem" : "Report a problem with this booking"}</h1>
          <p className="m" style={{ margin: 0 }}>{afterJob
            ? "Tell us what went wrong with this job. You can report a problem until you confirm the job, and the payment stays on hold while an admin reviews your report. Once you confirm, the payment is released."
            : "Use this if something is wrong before the job is done. If the vendor does not arrive, you can ask for a full refund. The payment stays on hold while an admin reviews your report."}</p>
          <CaseForm kind="report" bookingId={b.id} userId={s.id} bookingLabel={label} reasons={(afterJob ? AFTER : BEFORE).map((x) => ({ value: x, label: x }))}
            reasonLabel="What went wrong?" placeholder="Give as much detail as you can" photoLabel="Photos (optional)" submitLabel="Submit report"
            cancelHref={afterJob ? `/customer/bookings/${b.id}/confirm` : `/customer/bookings/${b.id}/receipt`} sentHref={`/customer/bookings/${b.id}/report/sent`} />
        </div>
      </div>
    </ProtoShell>
  );
}
