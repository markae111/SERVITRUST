import { createClient } from "@/lib/supabase/server";
import { isFuture, when, type Booking } from "@/lib/bookings";
import { OpenClaimForm, RespondClaimForm, ReviewFixForm } from "./WarrantyForms";

type Claim = { id: string; reason: string; details: string; status: string; respond_by: string; vendor_response: string | null; resolution_note: string | null };

const STATUS: Record<string, string> = {
  open: "Waiting for the vendor", fixed: "Vendor says it is fixed", closed: "Closed: fixed", escalated: "With ServiTrust for a decision",
  upheld: "Decided in the customer's favour", dismissed: "Decided in the vendor's favour", ignored: "Closed: the vendor did not respond",
};
const WHY: Record<string, string> = { same_problem: "The same problem came back", new_fault: "A new fault from the work", incomplete: "The job was not finished", other: "Something else" };

export async function WarrantyPanel({ b, role }: { b: Booking; role: "customer" | "vendor" }) {
  if (b.status !== "released" || !b.warranty_until) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("warranty_claims").select("id, reason, details, status, respond_by, vendor_response, resolution_note").eq("booking_id", b.id).order("created_at", { ascending: false });
  const claims = (data ?? []) as Claim[];
  const active = claims.find((c) => ["open", "fixed", "escalated"].includes(c.status));
  const inWarranty = isFuture(b.warranty_until);
  if (!claims.length && !(role === "customer" && inWarranty)) return null;
  return (
    <>
      {claims.length ? (
        <div className="st-card st-stack">
          <h2 className="st-h3">Warranty claim</h2>
          {claims.map((c) => (
            <div key={c.id} className="st-stack" style={{ gap: 6, paddingBottom: 10, borderBottom: "1px solid var(--line)" }}>
              <span className={`st-tag ${["closed", "dismissed"].includes(c.status) || (c.status === "upheld" && role === "customer") ? "ok" : ["ignored"].includes(c.status) ? "no" : "warn"}`}>{STATUS[c.status] ?? c.status}</span>
              <p><b>{WHY[c.reason] ?? c.reason}:</b> {c.details}</p>
              {c.status === "open" ? <p className="st-muted">The vendor must respond by {when(c.respond_by)}.</p> : null}
              {c.vendor_response ? <p><b>Vendor:</b> {c.vendor_response}</p> : null}
              {c.resolution_note ? <p><b>ServiTrust:</b> {c.resolution_note}</p> : null}
              {role === "vendor" && c.status === "open" ? <RespondClaimForm id={b.id} claimId={c.id} /> : null}
              {role === "customer" && c.status === "fixed" ? <><p>Is the problem fixed?</p><ReviewFixForm id={b.id} claimId={c.id} /></> : null}
            </div>
          ))}
        </div>
      ) : null}
      {role === "customer" && inWarranty && !active ? <OpenClaimForm id={b.id} /> : null}
    </>
  );
}
