"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { reviewVendor, type ReviewState } from "@/app/admin/actions";
import { KeepForm, useKeptStatus } from "@/components/KeepForm";

const guardedReview = guard<ReviewState>(reviewVendor);

function Decision({ value, label, pendingLabel, className }: { value: string; label: string; pendingLabel: string; className: string }) {
  const { pending, data } = useKeptStatus();
  const mine = pending && data?.get("decision") === value;
  return (
    <button type="submit" name="decision" value={value} className={className} disabled={pending} aria-busy={mine}>
      {mine ? (<><span className="st-spin" aria-hidden="true" /><span role="status">{pendingLabel}</span></>) : label}
    </button>
  );
}

export function ReviewButtons({ vendorId }: { vendorId: string }) {
  const [state, action, actionPending] = useActionState<ReviewState, FormData>(guardedReview, {});
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" style={{ gap: 10 }}>
      <input type="hidden" name="vendor_id" value={vendorId} />
      <FormError error={state.error} network={state.network} title="Could not save" />
      {state.done ? <div className="st-banner ok" role="status">{state.done}</div> : null}
      <label className="st-field" htmlFor={`reason-${vendorId}`}>
        Reason (needed if you send it back)
        <input id={`reason-${vendorId}`} name="reason" className="st-input" placeholder="For example: the ID photo is blurry" />
      </label>
      <div className="st-row">
        <Decision value="approve" label="Approve" pendingLabel="Approving…" className="st-btn st-primary" />
        <Decision value="reject" label="Send back" pendingLabel="Sending…" className="st-btn st-outline" />
      </div>
    </KeepForm>
  );
}
