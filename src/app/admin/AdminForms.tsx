"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { decideClaim, markSentTest, resolveDispute, setUserSuspension, setVendorSuspension, type AdminState } from "./moreActions";
import { KeepForm } from "@/components/KeepForm";

const gUser = guard<AdminState>(setUserSuspension);
const gVendor = guard<AdminState>(setVendorSuspension);
const gResolve = guard<AdminState>(resolveDispute);
const gSent = guard<AdminState>(markSentTest);
const gClaim = guard<AdminState>(decideClaim);

const Done = ({ text }: { text?: string }) => (text ? <div className="st-banner ok" role="status"><b>Done</b>{text}</div> : null);

export function SuspendForm({ kind, id, suspended }: { kind: "user" | "vendor"; id: string; suspended: boolean }) {
  const [s, run, runPending] = useActionState<AdminState, FormData>(kind === "user" ? gUser : gVendor, {});
  const field = kind === "user" ? "user_id" : "vendor_id";
  return (
    <details>
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>{suspended ? "Reinstate" : "Suspend"}</summary>
      <KeepForm action={run} pending={runPending} className="st-stack" style={{ marginTop: 10 }}>
        <input type="hidden" name={field} value={id} />
        <input type="hidden" name="suspend" value={suspended ? "no" : "yes"} />
        <Done text={s.done} />
        <FormError error={s.error} network={s.network} title="Not saved" />
        {!suspended ? (
          <label className="st-field" htmlFor={`sr-${id}`}>Reason (the person is told)
            <input id={`sr-${id}`} name="reason" className="st-input" defaultValue={s.fields?.reason ?? ""} placeholder="Repeated complaints about unfinished jobs" />
            {s.fieldErrors?.reason ? <span className="st-err" role="alert">{s.fieldErrors.reason}</span> : null}
          </label>
        ) : null}
        <SubmitButton pendingLabel="Saving…" className={suspended ? "st-btn st-primary" : "st-btn st-danger"}>{suspended ? "Reinstate account" : "Suspend account"}</SubmitButton>
      </KeepForm>
    </details>
  );
}

export function ResolveForm({ disputeId }: { disputeId: string }) {
  const [s, run, runPending] = useActionState<AdminState, FormData>(gResolve, {});
  if (s.done) return <div className="st-banner ok" role="status"><b>Done</b>{s.done}</div>;
  return (
    <KeepForm action={run} pending={runPending} className="st-stack">
      <input type="hidden" name="dispute_id" value={disputeId} />
      <FormError error={s.error} network={s.network} title="Not saved" />
      <fieldset className="st-stack" style={{ border: 0, padding: 0, margin: 0, gap: 8 }}>
        <legend style={{ fontWeight: 700 }}>Your decision</legend>
        <label className="st-row"><input type="radio" name="outcome" value="refund_customer" defaultChecked={s.fields?.outcome === "refund_customer"} /> Refund the customer</label>
        <label className="st-row"><input type="radio" name="outcome" value="release_vendor" defaultChecked={s.fields?.outcome === "release_vendor"} /> Pay the vendor</label>
        {s.fieldErrors?.outcome ? <span className="st-err" role="alert">{s.fieldErrors.outcome}</span> : null}
      </fieldset>
      <label className="st-field" htmlFor={`dn-${disputeId}`}>Note (kept in the record)
        <textarea id={`dn-${disputeId}`} name="note" className="st-input" defaultValue={s.fields?.note ?? ""} placeholder="Photos show the tap was not replaced" />
        {s.fieldErrors?.note ? <span className="st-err" role="alert">{s.fieldErrors.note}</span> : null}
      </label>
      <SubmitButton pendingLabel="Saving…" className="st-btn st-primary">Save decision</SubmitButton>
    </KeepForm>
  );
}

export function MarkSent({ bookingId, kind }: { bookingId: number; kind: "payout" | "refund" }) {
  const [s, run, runPending] = useActionState<AdminState, FormData>(gSent, {});
  if (s.done) return <span className="st-tag ok" role="status">{s.done}</span>;
  return (
    <KeepForm action={run} pending={runPending} className="st-stack" style={{ gap: 6 }}>
      <input type="hidden" name="booking_id" value={bookingId} />
      <input type="hidden" name="kind" value={kind} />
      <FormError error={s.error} network={s.network} title="Not saved" />
      <SubmitButton pendingLabel="Saving…" className="st-btn st-outline">{kind === "refund" ? "Mark refunded (practice)" : "Mark paid out (practice)"}</SubmitButton>
    </KeepForm>
  );
}

export function ClaimDecision({ claimId }: { claimId: string }) {
  const [s, run, runPending] = useActionState<AdminState, FormData>(gClaim, {});
  if (s.done) return <div className="st-banner ok" role="status"><b>Done</b>{s.done}</div>;
  return (
    <KeepForm action={run} pending={runPending} className="st-stack">
      <input type="hidden" name="claim_id" value={claimId} />
      <FormError error={s.error} network={s.network} title="Not saved" />
      <fieldset className="st-stack" style={{ border: 0, padding: 0, margin: 0, gap: 8 }}>
        <legend style={{ fontWeight: 700 }}>Your decision</legend>
        <label className="st-row"><input type="radio" name="outcome" value="upheld" defaultChecked={s.fields?.outcome === "upheld"} /> The customer is right (counts against the vendor)</label>
        <label className="st-row"><input type="radio" name="outcome" value="dismissed" defaultChecked={s.fields?.outcome === "dismissed"} /> The vendor is right (no penalty)</label>
        {s.fieldErrors?.outcome ? <span className="st-err" role="alert">{s.fieldErrors.outcome}</span> : null}
      </fieldset>
      <label className="st-field" htmlFor={`cn-${claimId}`}>Note (kept in the record)
        <textarea id={`cn-${claimId}`} name="note" className="st-input" defaultValue={s.fields?.note ?? ""} />
        {s.fieldErrors?.note ? <span className="st-err" role="alert">{s.fieldErrors.note}</span> : null}
      </label>
      <SubmitButton pendingLabel="Saving…" className="st-btn st-primary">Save decision</SubmitButton>
    </KeepForm>
  );
}
