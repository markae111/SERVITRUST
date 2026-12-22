"use client";

import { useActionState } from "react";
import { saveVendorProfile, type VendorFormState } from "@/app/vendor/actions";
import { Field } from "@/components/Field";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";

const guardedSave = guard<VendorFormState>(saveVendorProfile);

export type Category = { id: number; name: string };
export type VendorValues = {
  business_name: string;
  category_id: number | null;
  city: string;
  bio: string;
  starting_price: number | null;
};

export function ProfileForm({ categories, values }: { categories: Category[]; values: VendorValues }) {
  const [state, action] = useActionState<VendorFormState, FormData>(guardedSave, {});
  return (
    <form action={action} className="st-stack" noValidate>
      {state.saved ? <div className="st-banner ok" role="status"><b>Saved</b>Your profile is up to date.</div> : null}
      <FormError error={state.error} network={state.network} title="Not saved" />
      <div className="st-grid2">
        <Field label="Business name" name="business_name" defaultValue={state.fields?.business_name ?? values.business_name} error={state.fieldErrors?.business_name} />
        <label className="st-field" htmlFor="f-category_id">
          Category
          <select id="f-category_id" name="category_id" className="st-input" defaultValue={state.fields?.category_id ?? values.category_id ?? ""} required aria-invalid={state.fieldErrors?.category_id ? true : undefined}>
            <option value="" disabled>Choose a category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {state.fieldErrors?.category_id ? <span className="st-err" role="alert">{state.fieldErrors.category_id}</span> : null}
        </label>
        <Field label="City" name="city" defaultValue={state.fields?.city ?? values.city} placeholder="Benin City" error={state.fieldErrors?.city} />
        <Field label="Starting price (₦)" name="starting_price" defaultValue={state.fields?.starting_price ?? values.starting_price?.toString() ?? ""} placeholder="5000" help="The lowest price customers should expect." error={state.fieldErrors?.starting_price} />
      </div>
      <label className="st-field" htmlFor="f-bio">
        About your business
        <textarea id="f-bio" name="bio" className="st-input" defaultValue={state.fields?.bio ?? values.bio} required aria-invalid={state.fieldErrors?.bio ? true : undefined} />
        {state.fieldErrors?.bio ? <span className="st-err" role="alert">{state.fieldErrors.bio}</span> : null}
      </label>
      <SubmitButton pendingLabel="Saving…" className="st-btn st-outline">Save profile</SubmitButton>
    </form>
  );
}
