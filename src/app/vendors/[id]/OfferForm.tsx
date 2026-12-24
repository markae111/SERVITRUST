"use client";

import { useActionState, useState } from "react";
import { sendOffer, type BookingState } from "@/app/bookings/actions";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { KeepForm } from "@/components/KeepForm";

const gSend = guard<BookingState>(sendOffer);

export type OfferService = { name: string; price: number };

export function OfferForm({ vendorId, services, min, feePercent, minPercent }: { vendorId: string; services: OfferService[]; min: number; feePercent: number; minPercent: number }) {
  const [state, action, actionPending] = useActionState<BookingState, FormData>(gSend, {});
  const f = state.fields;
  const [chosen, setChosen] = useState<string>("");
  const picked = services.find((s) => s.name === (chosen || f?.service));
  const low = picked ? Math.max(min, Math.ceil((picked.price * minPercent) / 100)) : null;
  const fe = state.fieldErrors;
  // Earliest choosable date: today in Nigeria.
  const [today] = useState(() => new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 10));
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" noValidate>
      <input type="hidden" name="vendor_id" value={vendorId} />
      <FormError error={state.error} network={state.network} title="Offer not sent" />
      <label className="st-field" htmlFor="o-service">Service
        <select id="o-service" name="service" className="st-input" defaultValue={f?.service ?? ""} onChange={(e) => setChosen(e.target.value)} required aria-invalid={fe?.service ? true : undefined}>
          <option value="" disabled>Choose a service</option>
          {services.map((s) => <option key={s.name} value={s.name}>{s.name} · price ₦{s.price.toLocaleString("en-NG")}</option>)}
        </select>
        {fe?.service ? <span className="st-err" role="alert">{fe.service}</span> : null}
      </label>
      <label className="st-field" htmlFor="o-description">What needs to be done?
        <textarea id="o-description" name="description" className="st-input" defaultValue={f?.description ?? ""} placeholder="The kitchen tap drips all day and the handle is loose" required aria-invalid={fe?.description ? true : undefined} />
        {fe?.description ? <span className="st-err" role="alert">{fe.description}</span> : null}
      </label>
      <Field label="Address" name="address" defaultValue={f?.address ?? ""} placeholder="12 Ring Road, Benin City" error={fe?.address} />
      <div className="st-grid2">
        <label className="st-field" htmlFor="o-date">Date
          <input id="o-date" name="date" type="date" min={today} className="st-input" defaultValue={f?.date ?? ""} required />
        </label>
        <label className="st-field" htmlFor="o-time">Time
          <input id="o-time" name="time" type="time" className="st-input" defaultValue={f?.time ?? "10:00"} required />
        </label>
      </div>
      {fe?.date ? <span className="st-err" role="alert">{fe.date}</span> : null}
      <Field label="Your offer (₦)" name="offer" defaultValue={f?.offer ?? ""} placeholder="8000" error={fe?.offer}
        help={`${picked && low ? `You can offer from ₦${low.toLocaleString("en-NG")} to ₦${picked.price.toLocaleString("en-NG")} for this service.` : `Choose a service to see the range you can offer.`} You pay your offer plus a ${feePercent}% ServiTrust fee, held safely until the job is done.`} />
      <SubmitButton pendingLabel="Sending…" className="st-btn st-primary">Send offer</SubmitButton>
    </KeepForm>
  );
}
