"use client";

import { useActionState } from "react";
import type { VendorFormState } from "@/app/vendor/actions";
import { saveProfileUi } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { AREAS } from "@/lib/areas";

const guardedSave = guard<VendorFormState>(saveProfileUi);

function Field({ label, name, defaultValue, placeholder, error }: { label: string; name: string; defaultValue?: string; placeholder?: string; error?: string; help?: string }) {
  return (
    <label className="m">{label}
      <input className={`i${error ? " field-err-i" : ""}`} name={name} defaultValue={defaultValue} placeholder={placeholder} aria-invalid={error ? true : undefined} />
      {error ? <span className="field-err" role="alert">{error}</span> : null}
    </label>
  );
}

export type Category = { id: number; name: string };
export type VendorValues = {
  business_name: string;
  category_id: number | null;
  city: string;
  bio: string;
  starting_price: number | null;
  state: string;
  area: string;
  call_out_fee: number | null;
  extra_hour_rate: number | null;
  phone: string;
};

export function ProfileForm({ categories, values }: { categories: Category[]; values: VendorValues }) {
  const [state, action] = useActionState<VendorFormState, FormData>(guardedSave, {});
  return (
    <form action={action} className="g" noValidate style={{ gap: 16 }}>
      {state.saved ? <div className="banner ok" role="status"><div><b>Saved</b>Your profile is up to date.</div></div> : null}
      <FormError error={state.error} network={state.network} title="Not saved" />
      <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <Field label="Business name" name="business_name" defaultValue={state.fields?.business_name ?? values.business_name} error={state.fieldErrors?.business_name} />
        <label className="m" htmlFor="f-category_id">
          Category
          <select id="f-category_id" name="category_id" className="i" defaultValue={state.fields?.category_id ?? values.category_id ?? ""} required aria-invalid={state.fieldErrors?.category_id ? true : undefined}>
            <option value="" disabled>Choose a category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {state.fieldErrors?.category_id ? <span className="field-err" role="alert">{state.fieldErrors.category_id}</span> : null}
        </label>
        <Field label="Phone" name="phone" defaultValue={state.fields?.phone ?? values.phone} placeholder="08012345678" error={state.fieldErrors?.phone} />
        <Field label="City" name="city" defaultValue={state.fields?.city ?? values.city} placeholder="Benin City" error={state.fieldErrors?.city} />
        <Field label="Starting price (₦)" name="starting_price" defaultValue={state.fields?.starting_price ?? values.starting_price?.toString() ?? ""} placeholder="5000" help="The lowest price customers should expect." error={state.fieldErrors?.starting_price} />
      </div>
      <div className="g" style={{ gridTemplateColumns: "1fr 1fr" }}>
        <label className="m" htmlFor="f-state">
          State
          <select id="f-state" name="state" className="i" defaultValue={state.fields?.state ?? values.state}>
            <option value="">Not set</option><option value="edo">Edo (Benin City)</option><option value="lagos">Lagos</option>
          </select>
          {state.fieldErrors?.state ? <span className="field-err" role="alert">{state.fieldErrors.state}</span> : null}
        </label>
        <label className="m" htmlFor="f-area">
          Area or landmark you serve
          <select id="f-area" name="area" className="i" defaultValue={state.fields?.area ?? values.area}>
            <option value="">Not set</option>
            {AREAS.map(([g, opts]) => <optgroup key={g} label={g}>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>)}
          </select>
          <span className="m" style={{ fontSize: 13 }}>Customers can filter by this and see it on your profile.</span>
          {state.fieldErrors?.area ? <span className="field-err" role="alert">{state.fieldErrors.area}</span> : null}
        </label>
        <Field label="Call-out fee (₦, optional)" name="call_out_fee" defaultValue={state.fields?.call_out_fee ?? values.call_out_fee?.toString() ?? ""} placeholder="2000" error={state.fieldErrors?.call_out_fee} />
        <Field label="Extra time rate (₦ per hour, optional)" name="extra_hour_rate" defaultValue={state.fields?.extra_hour_rate ?? values.extra_hour_rate?.toString() ?? ""} placeholder="5000" error={state.fieldErrors?.extra_hour_rate} />
      </div>
      <label className="m" htmlFor="f-bio">
        About your business
        <textarea id="f-bio" name="bio" className="i" defaultValue={state.fields?.bio ?? values.bio} required aria-invalid={state.fieldErrors?.bio ? true : undefined} />
        {state.fieldErrors?.bio ? <span className="field-err" role="alert">{state.fieldErrors.bio}</span> : null}
      </label>
      <div><SubmitButton pendingLabel="Saving…" className="b p">Save profile</SubmitButton></div>
    </form>
  );
}
