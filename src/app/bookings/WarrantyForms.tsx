"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import type { BookingState } from "./actions";
import { openClaim, respondClaim, reviewFix } from "./warrantyActions";
import { KeepForm, useKeptStatus } from "@/components/KeepForm";

const gOpen = guard<BookingState>(openClaim);
const gRespond = guard<BookingState>(respondClaim);
const gReview = guard<BookingState>(reviewFix);

const REASONS: [string, string][] = [["same_problem", "The same problem came back"], ["new_fault", "A new fault from the work"], ["incomplete", "The job was not finished"], ["other", "Something else"]];

export function OpenClaimForm({ id }: { id: number }) {
  const [s, run, runPending] = useActionState<BookingState, FormData>(gOpen, {});
  if (s.done) return <div className="st-banner ok" role="status"><b>Sent</b>{s.done}</div>;
  return (
    <details className="st-card">
      <summary style={{ cursor: "pointer", fontWeight: 700 }}>Problem with the work? Use your warranty</summary>
      <KeepForm action={run} pending={runPending} className="st-stack" style={{ marginTop: 12 }}>
        <input type="hidden" name="booking_id" value={id} />
        <FormError error={s.error} network={s.network} title="Claim not sent" />
        <label className="st-field" htmlFor="wc-reason">What is wrong?
          <select id="wc-reason" name="reason" className="st-input" defaultValue={s.fields?.reason ?? ""} required>
            <option value="" disabled>Choose one</option>
            {REASONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          {s.fieldErrors?.reason ? <span className="st-err" role="alert">{s.fieldErrors.reason}</span> : null}
        </label>
        <label className="st-field" htmlFor="wc-details">Describe it
          <textarea id="wc-details" name="details" className="st-input" defaultValue={s.fields?.details ?? ""} placeholder="The tap started dripping again two days after the repair" required />
          {s.fieldErrors?.details ? <span className="st-err" role="alert">{s.fieldErrors.details}</span> : null}
        </label>
        <SubmitButton pendingLabel="Sending…" className="st-btn st-primary">Send warranty claim</SubmitButton>
      </KeepForm>
    </details>
  );
}

export function RespondClaimForm({ id, claimId }: { id: number; claimId: string }) {
  const [s, run, runPending] = useActionState<BookingState, FormData>(gRespond, {});
  if (s.done) return <div className="st-banner ok" role="status"><b>Done</b>{s.done}</div>;
  return (
    <KeepForm action={run} pending={runPending} className="st-stack">
      <input type="hidden" name="booking_id" value={id} />
      <input type="hidden" name="claim_id" value={claimId} />
      <FormError error={s.error} network={s.network} title="Not sent" />
      <label className="st-field" htmlFor="rc-response">What did you do to fix it?
        <textarea id="rc-response" name="response" className="st-input" defaultValue={s.fields?.response ?? ""} required />
        {s.fieldErrors?.response ? <span className="st-err" role="alert">{s.fieldErrors.response}</span> : null}
      </label>
      <SubmitButton pendingLabel="Sending…" className="st-btn st-primary">Mark as fixed</SubmitButton>
    </KeepForm>
  );
}

function Choice({ value, label, className }: { value: string; label: string; className: string }) {
  const { pending, data } = useKeptStatus();
  const mine = pending && data?.get("decision") === value;
  return (
    <button type="submit" name="decision" value={value} className={className} disabled={pending} aria-busy={mine}>
      {mine ? (<><span className="st-spin" aria-hidden="true" /><span role="status">Please wait…</span></>) : label}
    </button>
  );
}

export function ReviewFixForm({ id, claimId }: { id: number; claimId: string }) {
  const [s, run, runPending] = useActionState<BookingState, FormData>(gReview, {});
  if (s.done) return <div className="st-banner ok" role="status"><b>Done</b>{s.done}</div>;
  return (
    <KeepForm action={run} pending={runPending} className="st-stack">
      <input type="hidden" name="booking_id" value={id} />
      <input type="hidden" name="claim_id" value={claimId} />
      <FormError error={s.error} network={s.network} title="Not saved" />
      <div className="st-row" style={{ flexWrap: "wrap" }}>
        <Choice value="fixed" label="Yes, it is fixed" className="st-btn st-primary" />
        <Choice value="not_fixed" label="No, it is still not fixed" className="st-btn st-outline" />
      </div>
    </KeepForm>
  );
}
