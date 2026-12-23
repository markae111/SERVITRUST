import Link from "next/link";
import { redirect } from "next/navigation";
import "../../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { loadMine } from "@/lib/mine";
import { naira } from "@/lib/format";
import { totalUi, whenUi } from "@/lib/customer";
import { confirmJob } from "@/app/customer/actions";

export const metadata = { title: "Confirm the job · ServiTrust" };
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;

export default async function ConfirmJobPage(props: PageProps<"/customer/bookings/[id]/confirm">) {
  const { id } = await props.params;
  const sp = await props.searchParams;
  const err = Array.isArray(sp.err) ? sp.err[0] : sp.err;
  const { b, vendor, supabase } = await loadMine(id);
  if (b.status !== "complete") redirect(`/customer/bookings?b=${b.id}`);
  const [sc, pr] = await Promise.all([
    supabase.from("booking_scope_items").select("id, item").eq("booking_id", b.id).order("created_at"),
    supabase.from("booking_proofs").select("id, kind, path").eq("booking_id", b.id).order("created_at"),
  ]);
  const proofs = (pr.data ?? []) as { id: string; kind: "before" | "after"; path: string }[];
  const { data: signed } = proofs.length ? await supabase.storage.from("job-proofs").createSignedUrls(proofs.map((p) => p.path), 3600) : { data: [] };
  const url = new Map((signed ?? []).filter((x) => x.path && x.signedUrl).map((x) => [x.path as string, x.signedUrl as string]));
  const left = b.confirm_by ? Math.max(0, new Date(b.confirm_by).getTime() - new Date().getTime()) : 0;
  const hrs = Math.floor(left / 3600000), mins = Math.floor((left % 3600000) / 60000);
  const pct = Math.min(100, Math.max(0, Math.round(((24 * 3600000 - left) / (24 * 3600000)) * 100)));
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps now={3} max={760} back={{ href: "/customer/bookings", label: "Back to my bookings" }} />
        <div className="c g" style={{ maxWidth: 760, margin: "0 auto" }}>
          <span className="t t-warn" style={{ justifySelf: "start" }}>Waiting for your confirmation</span>
          <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Is the job done?</h1>
          <p className="m" style={{ margin: 0 }}>{vendor} marked this job as complete. Please confirm it, or report a problem.</p>
          {err ? <div className="banner err" role="alert"><div><b>Could not confirm</b>{err}</div></div> : null}
          <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
            <b>Booking #{b.id}</b>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Vendor</span><b>{vendor}</b></div>
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Service</span><b>{b.service_name}</b></div>
            {b.completed_at ? <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Marked complete</span><b>{whenUi(b.completed_at)}</b></div> : null}
            <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Money held by ServiTrust</span><b>{naira(totalUi(b))}</b></div>
          </div>
          <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
            <div className="r" style={{ justifyContent: "space-between" }}><b>Agreed scope</b><span className="t t-ok">Locked</span></div>
            {(sc.data ?? []).length ? <ul style={{ margin: 0, paddingLeft: 20, lineHeight: 1.7 }}>{(sc.data ?? []).map((x) => <li key={x.id as string}>{x.item as string}</li>)}</ul> : <p className="m" style={{ margin: 0 }}>{b.description}</p>}
          </div>
          {proofs.length ? (
            <div className="c g" style={{ boxShadow: "none", background: "var(--bg-page)" }}>
              <b>Proof of work from the vendor</b>
              <div className="g" style={{ gridTemplateColumns: "repeat(4,1fr)" }}>
                {proofs.map((p, i) => url.get(p.path) ? (
                  <a key={p.id} href={url.get(p.path)} target="_blank" rel="noreferrer" className="ph ph-gallery" aria-label={`${p.kind === "before" ? "Before" : "After"} photo`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url.get(p.path)} alt={`${p.kind === "before" ? "Before" : "After"} photo ${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  </a>
                ) : null)}
              </div>
              <p className="m" style={{ margin: 0, fontSize: 13 }}>Photos cannot be edited or deleted. Check them against the agreed scope before you confirm.</p>
            </div>
          ) : null}
          <div className="r" style={{ justifyContent: "space-between" }}><span className="m">Warranty on this job</span><b>{b.warranty_days ? `${b.warranty_days} days after you confirm` : "No warranty on this service"}</b></div>
          <div className="g" style={{ gap: 8 }}>
            <div className="r" style={{ justifyContent: "space-between" }}><b>{hrs} hours {mins} minutes left</b><span className="m">of 24 hours</span></div>
            <div role="img" aria-label={`About ${pct} percent of the 24 hours has passed`} style={{ height: 8, borderRadius: 4, background: "var(--sand-200)", overflow: "hidden" }}><div style={{ height: 8, width: `${pct}%`, background: "var(--success-500)" }} /></div>
            <p className="m" style={{ margin: 0, fontSize: 13 }}>After 24 hours, the money is released to the vendor automatically.</p>
          </div>
          <form action={confirmJob} className="r">
            <input type="hidden" name="booking_id" value={b.id} />
            <button type="submit" className="b p">Confirm job completed</button>
            <Link className="o" href={`/customer/bookings/${b.id}/report?from=confirm`} style={bt}>Report a problem</Link>
          </form>
        </div>
      </div>
    </ProtoShell>
  );
}
