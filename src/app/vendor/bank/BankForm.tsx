"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { Field } from "@/components/Field";
import { guard } from "@/lib/guard";
import { BANKS } from "@/lib/banks";
import { saveBank, type BankState } from "./actions";
import { KeepForm } from "@/components/KeepForm";

const gSave = guard<BankState>(saveBank);

export function BankForm({ askName }: { askName: boolean }) {
  const [s, run, runPending] = useActionState<BankState, FormData>(gSave, {});
  return (
    <KeepForm action={run} pending={runPending} className="st-stack" noValidate>
      {s.done ? <div className="st-banner ok" role="status"><b>Saved</b>{s.done}</div> : null}
      <FormError error={s.error} network={s.network} title="Not saved" />
      <label className="st-field" htmlFor="b-bank">Bank
        <select id="b-bank" name="bank_code" className="st-input" defaultValue={s.fields?.bank_code ?? ""} required>
          <option value="" disabled>Choose your bank</option>
          {BANKS.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
        </select>
        {s.fieldErrors?.bank_code ? <span className="st-err" role="alert">{s.fieldErrors.bank_code}</span> : null}
      </label>
      <Field label="Account number" name="account_number" defaultValue={s.fields?.account_number ?? ""} placeholder="0123456789" error={s.fieldErrors?.account_number} help="The 10-digit number." />
      {askName ? <Field label="Name on the account" name="account_name" defaultValue={s.fields?.account_name ?? ""} error={s.fieldErrors?.account_name} help="Practice mode only. With real payments, the bank supplies this name." /> : null}
      <SubmitButton pendingLabel="Saving…" className="st-btn st-primary">Save bank details</SubmitButton>
    </KeepForm>
  );
}
