"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signUp, type FormState } from "@/app/auth/actions";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { KeepForm } from "@/components/KeepForm";
import { AreaPicker } from "@/components/AreaPicker";
import type { AreaGroup } from "@/lib/areas";

const guardedSignUp = guard<FormState>(signUp);

export type Category = { id: number; name: string };

export function SignupForm({ categories, areaGroups, loadError }: { categories: Category[]; areaGroups: AreaGroup[]; loadError: string | null }) {
  const [state, action, actionPending] = useActionState<FormState, FormData>(guardedSignUp, {});
  const [role, setRole] = useState<"customer" | "vendor">("customer");
  const err = state.fieldErrors ?? {};
  if (state.notice) {
    return (
      <div className="st-stack">
        <div className="st-banner ok" role="status"><b>Check your email</b>{state.notice}</div>
        <Link href="/login" className="st-btn st-outline">Go to log in</Link>
      </div>
    );
  }
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" noValidate>
      <FormError error={state.error} network={state.network} title="Could not create the account" />
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="st-field" style={{ marginBottom: 6 }}>I want to</legend>
        <div className="st-seg">
          <label><input type="radio" name="role" value="customer" defaultChecked={role === "customer"} onChange={() => setRole("customer")} /><span>Find a service</span></label>
          <label><input type="radio" name="role" value="vendor" defaultChecked={role === "vendor"} onChange={() => setRole("vendor")} /><span>Offer a service</span></label>
        </div>
      </fieldset>
      <div className="st-grid2">
        <Field label="Full name" name="full_name" autoComplete="name" defaultValue={state.fields?.full_name} error={err.full_name} />
        <Field label="Phone" name="phone" type="tel" autoComplete="tel" placeholder="0803 000 0000" defaultValue={state.fields?.phone} error={err.phone} />
        <Field label="Email" name="email" type="email" autoComplete="email" defaultValue={state.fields?.email} error={err.email} />
        <Field label="Password" name="password" type="password" autoComplete="new-password" help="At least 8 characters." error={err.password} />
      </div>

      {/* Hidden, not removed, when "Find a service" is chosen, so nothing typed is lost by switching back. */}
      <div className="st-stack" aria-hidden={role !== "vendor"} style={{ display: role === "vendor" ? undefined : "none", borderTop: "1px solid var(--line)", paddingTop: 16 }}>
          <b>Vendor details</b>
          {loadError || categories.length === 0 ? (
            <div className="st-banner err" role="alert">
              <b>The category list could not be loaded</b>
              {loadError ? `Reason: ${loadError}` : "The list is empty. Check that the categories table has rows."} Refresh the page, or check your .env.local keys.
            </div>
          ) : null}
          <div className="st-grid2">
            <Field label="Business name" name="business_name" defaultValue={state.fields?.business_name} error={err.business_name} />
            <label className="st-field" htmlFor="f-category_id">
              Service category
              <select id="f-category_id" name="category_id" className="st-input" defaultValue={state.fields?.category_id ?? ""} aria-invalid={err.category_id ? true : undefined}>
                <option value="" disabled>Choose a category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {err.category_id ? <span className="st-err" role="alert">{err.category_id}</span> : null}
            </label>
            <AreaPicker label="Service areas" groups={areaGroups} variant="st" defaultValue={state.fields?.areas ? state.fields.areas.split("|") : []} error={err.areas} />
          </div>
          <p className="st-muted">After signing up you add your ID and a short description. An admin reviews vendors before they appear in search, usually in 1 to 2 working days.</p>
      </div>

      <div className="st-stack" style={{ gap: 6 }}>
        <label className="st-row st-muted" style={{ gap: 8, alignItems: "flex-start" }}>
          <input type="checkbox" name="agree" style={{ marginTop: 4 }} /> <span>I agree to the <a href="/terms" target="_blank" rel="noreferrer">Terms of use</a> and <a href="/privacy" target="_blank" rel="noreferrer">Privacy policy</a></span>
        </label>
        {err.agree ? <span className="st-err" role="alert">{err.agree}</span> : null}
      </div>
      <SubmitButton pendingLabel="Creating account…">Create account</SubmitButton>
    </KeepForm>
  );
}
