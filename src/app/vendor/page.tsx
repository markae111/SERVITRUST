import Link from "next/link";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Vendor overview · ServiTrust" };

export default async function VendorOverview() {
  const s = await requireRole("vendor");
  const v = await getVendorState();
  const first = s.fullName.split(" ")[0] || "there";

  let body: React.ReactNode;
  if (!v.exists) {
    body = (
      <div className="st-card">
        <span className="st-tag warn">Profile not started</span>
        <h2 className="st-h3">Set up your vendor profile</h2>
        <p className="st-muted">Add your business details and a photo of your ID. An admin checks them before you appear in search.</p>
        <Link href="/vendor/profile" className="st-btn st-primary" style={{ justifySelf: "start" }}>Start your profile</Link>
      </div>
    );
  } else if (v.suspended) {
    body = (
      <div className="st-card">
        <span className="st-tag no">Suspended</span>
        <h2 className="st-h3">Your vendor business is suspended</h2>
        <p className="st-muted">You do not appear in search and cannot receive bookings.{v.suspensionReason ? ` Reason: ${v.suspensionReason}` : ""}</p>
      </div>
    );
  } else if (v.status === "rejected") {
    body = (
      <div className="st-card">
        <span className="st-tag no">Needs changes</span>
        <h2 className="st-h3">Your application needs changes</h2>
        <div className="st-banner err" role="status"><b>Reason from the admin</b>{v.rejectionReason || "No reason was given."}</div>
        <Link href="/vendor/profile" className="st-btn st-primary" style={{ justifySelf: "start" }}>Update and resubmit</Link>
      </div>
    );
  } else if (v.status === "pending" && !v.submittedAt) {
    body = (
      <div className="st-card">
        <span className="st-tag warn">Not submitted</span>
        <h2 className="st-h3">Finish your application</h2>
        <p className="st-muted">Complete your profile, upload your ID, then submit it for review.</p>
        <Link href="/vendor/profile" className="st-btn st-primary" style={{ justifySelf: "start" }}>Continue</Link>
      </div>
    );
  } else if (v.status === "pending") {
    body = (
      <div className="st-card">
        <span className="st-tag warn">Pending approval</span>
        <h2 className="st-h3">Thanks, your application is in</h2>
        <p className="st-muted">We check every vendor before they appear in search, so customers can trust who they book. This usually takes 1 to 2 working days.</p>
        <ol className="st-steps" aria-label="Application progress">
          <li className="done">Submitted</li>
          <li className="now">Under review</li>
          <li>Approved and live</li>
        </ol>
        <div className="st-banner info"><b>You will not appear in search yet</b>Most menu items open after approval. You can still edit your profile.</div>
      </div>
    );
  } else {
    const supabase = await createClient();
    const head = { count: "exact" as const, head: true };
    const [ph, sv, hr, bk, nw] = await Promise.all([
      supabase.from("vendors").select("photo_path").eq("id", s.id).maybeSingle(),
      supabase.from("vendor_services").select("id", head).eq("vendor_id", s.id),
      supabase.from("vendor_hours").select("weekday", head).eq("vendor_id", s.id),
      supabase.from("vendor_bank_accounts").select("vendor_id", head).eq("vendor_id", s.id),
      supabase.from("bookings").select("id", head).eq("vendor_id", s.id).eq("status", "requested"),
    ]);
    const todo: [string, boolean, string][] = [
      ["Add a display picture", !!ph.data?.photo_path, "/vendor/profile"],
      ["List at least one service with your price", (sv.count ?? 0) > 0, "/vendor/services"],
      ["Set your working hours", (hr.count ?? 0) > 0, "/vendor/availability"],
      ["Add your bank account to get paid", (bk.count ?? 0) > 0, "/vendor/bank"],
    ];
    body = (
      <>
        <div className="st-card st-stack">
          <span className="st-tag ok">Approved</span>
          <h2 className="st-h3">You are live</h2>
          <p className="st-muted">Customers can find you in search and send you offers.</p>
          {(nw.count ?? 0) > 0 ? (
            <div className="st-banner warn" role="status"><b>{nw.count} new request{nw.count === 1 ? "" : "s"} waiting</b><Link href="/vendor/bookings">Reply now</Link>. Requests expire after 24 hours.</div>
          ) : null}
        </div>
        <div className="st-card st-stack">
          <h2 className="st-h3">Get ready for customers</h2>
          {todo.map(([label, done, href]) => (
            <div key={label} className="st-row" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
              <span>{label}</span>
              {done ? <span className="st-tag ok">Done</span> : <Link href={href} className="st-btn st-outline">Do this</Link>}
            </div>
          ))}
        </div>
      </>
    );
  }

  return (
    <VendorShell>
      <h1 className="st-title">Welcome, {first}</h1>
      {body}
    </VendorShell>
  );
}
