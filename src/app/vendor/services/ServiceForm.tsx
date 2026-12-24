"use client";

import { useActionState, useState } from "react";
import { saveService, deleteService, type ServiceState } from "./actions";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { KeepForm } from "@/components/KeepForm";

const guardedSave = guard<ServiceState>(saveService);
const guardedDelete = guard<ServiceState>(deleteService);

export type ServiceValues = { id?: string; name: string; starting_price: number | null; warranty_days: number; included: string | null; duration_minutes?: number | null };

// Adds a service, or edits one when it has an id.
export function ServiceForm({ service, onDone }: { service?: ServiceValues; onDone?: () => void }) {
  const [state, action, actionPending] = useActionState<ServiceState, FormData>(async (prev, fd) => {
    const next = await guardedSave(prev, fd);
    if (next.saved && onDone) onDone();
    return next;
  }, {});
  const f = state.fields;
  // React clears the form after a successful add; after an error the typed values come back from state.fields.
  const added = state.saved && !service;
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" noValidate>
      {added ? <div className="st-banner ok" role="status"><b>Added</b>Your service is now listed.</div> : null}
      <FormError error={state.error} network={state.network} title="Not saved" />
      {service?.id ? <input type="hidden" name="id" value={service.id} /> : null}
      <div className="st-grid2">
        <Field label="Service name" name="name" defaultValue={f?.name ?? service?.name ?? ""} placeholder="Fix a leaking tap" error={state.fieldErrors?.name} />
        <Field label="Your price (₦)" name="starting_price" help="Your top price for this service. Customers can offer from 50% of it up to this price." defaultValue={f?.starting_price ?? service?.starting_price?.toString() ?? ""} placeholder="8000" error={state.fieldErrors?.starting_price} />
        <label className="st-field" htmlFor={`dur-${service?.id ?? "new"}`}>
          How long it takes
          <select id={`dur-${service?.id ?? "new"}`} name="duration_minutes" className="st-input" defaultValue={f?.duration_minutes ?? String(service?.duration_minutes ?? "")}>
            <option value="">Not set</option>
            {[30, 60, 90, 120, 180, 240, 300, 360, 480].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} hr${m === 60 ? "" : "s"}` : `${m / 60} hrs`}</option>)}
          </select>
          {state.fieldErrors?.duration_minutes ? <span className="st-err" role="alert">{state.fieldErrors.duration_minutes}</span> : null}
        </label>
        <Field label="Warranty (days)" name="warranty_days" defaultValue={f?.warranty_days ?? String(service?.warranty_days ?? 0)} help="How long you will fix problems with this work for free. 0 means no warranty." error={state.fieldErrors?.warranty_days} />
      </div>
      <label className="st-field" htmlFor={`inc-${service?.id ?? "new"}`}>
        What is included (optional)
        <textarea id={`inc-${service?.id ?? "new"}`} name="included" className="st-input" defaultValue={f?.included ?? service?.included ?? ""} placeholder="Parts, cleaning up after the job, a free check-up" />
        {state.fieldErrors?.included ? <span className="st-err" role="alert">{state.fieldErrors.included}</span> : null}
      </label>
      <div className="st-row">
        <SubmitButton pendingLabel="Saving…" className="st-btn st-primary">{service?.id ? "Save changes" : "Add service"}</SubmitButton>
        {onDone ? <button type="button" className="st-btn st-outline" onClick={onDone}>Cancel</button> : null}
      </div>
    </KeepForm>
  );
}

function DeleteButton({ id }: { id: string }) {
  const [confirm, setConfirm] = useState(false);
  const [state, action, actionPending] = useActionState<ServiceState, FormData>(guardedDelete, {});
  if (!confirm) return <button type="button" className="st-btn st-outline" onClick={() => setConfirm(true)}>Remove</button>;
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" style={{ gap: 8 }}>
      <FormError error={state.error} network={state.network} title="Not removed" />
      <input type="hidden" name="id" value={id} />
      <p>Remove this service? Customers will no longer see it.</p>
      <div className="st-row">
        <SubmitButton pendingLabel="Removing…" className="st-btn st-danger">Yes, remove</SubmitButton>
        <button type="button" className="st-btn st-outline" onClick={() => setConfirm(false)}>Keep it</button>
      </div>
    </KeepForm>
  );
}

export function ServiceRow({ service }: { service: ServiceValues & { id: string } }) {
  const [editing, setEditing] = useState(false);
  if (editing) return <div className="st-card"><ServiceForm service={service} onDone={() => setEditing(false)} /></div>;
  return (
    <div className="st-card st-stack" style={{ gap: 8 }}>
      <div className="st-row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
        <h3 className="st-h3">{service.name}</h3>
        <b>₦{(service.starting_price ?? 0).toLocaleString("en-NG")}</b>
      </div>
      <p className="st-muted">{service.warranty_days ? `${service.warranty_days}-day warranty` : "No warranty"}{service.included ? ` · Includes: ${service.included}` : ""}</p>
      <div className="st-row">
        <button type="button" className="st-btn st-outline" onClick={() => setEditing(true)}>Edit</button>
        <DeleteButton id={service.id} />
      </div>
    </div>
  );
}
