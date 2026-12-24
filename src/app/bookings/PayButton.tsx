"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { startPayment, type PayState } from "@/app/payments/actions";
import { KeepForm } from "@/components/KeepForm";

const gStart = guard<PayState>(startPayment);

export function PayButton({ id, total }: { id: number; total: number }) {
  const [s, action, actionPending] = useActionState<PayState, FormData>(gStart, {});
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" style={{ gap: 8 }}>
      <input type="hidden" name="booking_id" value={id} />
      <FormError error={s.error} network={s.network} title="Could not start the payment" />
      <SubmitButton pendingLabel="Opening payment…" className="st-btn st-primary">Pay ₦{total.toLocaleString("en-NG")}</SubmitButton>
      <p className="st-help">Your money is held by ServiTrust until the job is done and you confirm it.</p>
    </KeepForm>
  );
}
