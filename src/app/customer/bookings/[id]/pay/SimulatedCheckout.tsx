"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { simulatePayment, type PayState } from "@/app/payments/actions";

const gSim = guard<PayState>(simulatePayment);

function Outcome({ value, label, className }: { value: string; label: string; className: string }) {
  const { pending, data } = useFormStatus();
  const mine = pending && data?.get("outcome") === value;
  return (
    <button type="submit" name="outcome" value={value} className={className} disabled={pending} aria-busy={mine}>
      {mine ? (<><span className="st-spin" aria-hidden="true" /><span role="status">Please wait…</span></>) : label}
    </button>
  );
}

export function SimulatedCheckout({ id, total }: { id: number; total: number }) {
  const [s, action] = useActionState<PayState, FormData>(gSim, {});
  return (
    <form action={action} className="st-stack">
      <input type="hidden" name="booking_id" value={id} />
      <FormError error={s.error} network={s.network} title="Test payment failed" />
      <div className="st-row" style={{ flexWrap: "wrap" }}>
        <Outcome value="success" label={`Pay ₦${total.toLocaleString("en-NG")} (test)`} className="st-btn st-primary" />
        <Outcome value="fail" label="Make the payment fail (test)" className="st-btn st-outline" />
      </div>
    </form>
  );
}
