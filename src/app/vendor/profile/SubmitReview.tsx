"use client";

import { useActionState } from "react";
import { submitForReview, type VendorFormState } from "@/app/vendor/actions";
import { SubmitButton } from "@/components/SubmitButton";
import { guard } from "@/lib/guard";

const guardedSubmit = guard<VendorFormState>(() => submitForReview());

export function SubmitReview({ label }: { label: string }) {
  const [state, action] = useActionState<VendorFormState, FormData>(guardedSubmit, {});
  return (
    <form action={action} className="g" style={{ gap: 8 }}>
      {state.error ? <div className="banner err" role="alert"><div><b>Not ready to submit</b>{state.error}</div></div> : null}
      <div><SubmitButton pendingLabel="Submitting..." className="b p">{label}</SubmitButton></div>
    </form>
  );
}
