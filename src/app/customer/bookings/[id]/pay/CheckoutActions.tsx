"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { simulatePayment, startPayment, type PayState } from "@/app/payments/actions";
import { KeepForm, useKeptStatus } from "@/components/KeepForm";

const gSim = guard<PayState>(simulatePayment);
const gStart = guard<PayState>(startPayment);

function Btn({ value, label, className }: { value?: string; label: string; className: string }) {
  const { pending, data } = useKeptStatus();
  const mine = pending && (!value || data?.get("outcome") === value);
  return <button type="submit" name={value ? "outcome" : undefined} value={value} className={className} disabled={pending} aria-busy={mine} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center" }}>{mine ? "Please wait…" : label}</button>;
}

// Pay button. In practice mode it shows the card or transfer choice and a "simulate failed payment" button, as in the UI.
export function CheckoutActions({ id, total, simulated }: { id: number; total: number; simulated: boolean }) {
  const [s, action, actionPending] = useActionState<PayState, FormData>(simulated ? gSim : gStart, {});
  const label = `Pay ₦${total.toLocaleString("en-NG")}`;
  return (
    <KeepForm action={action} pending={actionPending} className="g" style={{ gap: 12 }}>
      <input type="hidden" name="booking_id" value={id} />
      <FormError error={s.error} network={s.network} title={simulated ? "Test payment failed" : "Could not start the payment"} />
      {simulated ? (
        <div className="r"><label className="m"><input type="radio" name="pm" defaultChecked /> Card</label><label className="m"><input type="radio" name="pm" /> Bank transfer</label></div>
      ) : (
        <p className="m" style={{ margin: 0 }}>You will choose card or bank transfer on the secure Flutterwave page.</p>
      )}
      <Btn value={simulated ? "success" : undefined} label={label} className="b p" />
      {simulated ? <Btn value="fail" label="Simulate failed payment" className="o" /> : null}
    </KeepForm>
  );
}
