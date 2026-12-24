"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn, type FormState } from "@/app/auth/actions";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { KeepForm } from "@/components/KeepForm";

const guardedSignIn = guard<FormState>(signIn);

export function LoginForm({ reset, expired }: { reset: boolean; expired: boolean }) {
  const [state, action, actionPending] = useActionState<FormState, FormData>(guardedSignIn, {});
  const [show, setShow] = useState(false);
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" noValidate>
      {reset ? <div className="st-banner ok" role="status"><b>Password changed</b>Log in with your new password.</div> : null}
      {expired ? <div className="st-banner warn" role="alert"><b>That link has expired</b>Request a new one from Forgot password.</div> : null}
      <FormError error={state.error} network={state.network} title="We could not log you in" />
      <Field label="Email address" name="email" type="email" autoComplete="email" defaultValue={state.fields?.email} error={state.fieldErrors?.email} />
      <div className="st-stack" style={{ gap: 8 }}>
        <Field label="Password" name="password" type={show ? "text" : "password"} autoComplete="current-password" error={state.fieldErrors?.password} />
        <label className="st-row st-muted" style={{ gap: 6 }}>
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show password
        </label>
      </div>
      <div className="st-row" style={{ justifyContent: "flex-end" }}>
        <Link href="/forgot-password" style={{ color: "var(--primary)", fontWeight: 700, textDecoration: "underline" }}>Forgot password?</Link>
      </div>
      <SubmitButton pendingLabel="Logging in…">Log in</SubmitButton>
    </KeepForm>
  );
}
