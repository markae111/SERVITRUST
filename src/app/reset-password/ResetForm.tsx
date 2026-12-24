"use client";

import { useActionState } from "react";
import { resetPassword, type FormState } from "@/app/auth/actions";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { KeepForm } from "@/components/KeepForm";

const guardedReset = guard<FormState>(resetPassword);

export function ResetForm() {
  const [state, action, actionPending] = useActionState<FormState, FormData>(guardedReset, {});
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" noValidate>
      <FormError error={state.error} network={state.network} title="Could not change the password" />
      <Field label="New password" name="password" type="password" autoComplete="new-password" help="At least 8 characters." error={state.fieldErrors?.password} />
      <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" error={state.fieldErrors?.confirm} />
      <SubmitButton pendingLabel="Saving…">Change password</SubmitButton>
    </KeepForm>
  );
}
