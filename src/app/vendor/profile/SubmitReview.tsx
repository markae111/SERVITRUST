"use client";

import { useActionState } from "react";
import { submitForReview, type VendorFormState } from "@/app/vendor/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";

const guardedSubmit = guard<VendorFormState>(() => submitForReview());

export function SubmitReview({ label }: { label: string }) {
  const [state, action] = useActionState<VendorFormState, FormData>(guardedSubmit, {});
  return (
    <form action={action} className="st-stack">
      <FormError error={state.error} network={state.network} title="Not ready to submit" />
      <SubmitButton pendingLabel="Submitting…">{label}</SubmitButton>
    </form>
  );
}
