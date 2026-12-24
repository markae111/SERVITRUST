"use client";

import { useActionState } from "react";
import { forgotPassword, type FormState } from "@/app/auth/actions";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { KeepForm } from "@/components/KeepForm";

const guardedForgot = guard<FormState>(forgotPassword);

export function ForgotForm() {
  const [state, action, actionPending] = useActionState<FormState, FormData>(guardedForgot, {});
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" noValidate>
      <FormError error={state.error} network={state.network} title="Could not send the link" />
      {state.notice ? <div className="st-banner ok" role="status"><b>Check your email</b>{state.notice}</div> : null}
      <Field label="Email address" name="email" type="email" autoComplete="email" defaultValue={state.fields?.email} error={state.fieldErrors?.email} />
      <SubmitButton pendingLabel="Sending…">Send reset link</SubmitButton>
    </KeepForm>
  );
}
