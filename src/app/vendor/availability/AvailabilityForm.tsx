"use client";

import { useActionState, useState } from "react";
import { saveAvailability, type HoursState } from "./actions";
import { SubmitButton } from "@/components/SubmitButton";
import { FormError } from "@/components/FormError";
import { guard } from "@/lib/guard";
import { DAYS, DAY_ORDER } from "@/lib/format";
import { KeepForm } from "@/components/KeepForm";

const guardedSave = guard<HoursState>(saveAvailability);
export type Hours = Record<number, { opens: string; closes: string }>;

export function AvailabilityForm({ initial }: { initial: Hours }) {
  const [state, action, actionPending] = useActionState<HoursState, FormData>(guardedSave, {});
  const [open, setOpen] = useState<Record<number, boolean>>(() => Object.fromEntries(DAY_ORDER.map((d) => [d, !!initial[d]])));
  return (
    <KeepForm action={action} pending={actionPending} className="st-stack" noValidate>
      {state.saved ? <div className="st-banner ok" role="status"><b>Saved</b>Your weekly hours are up to date.</div> : null}
      <FormError error={state.error} network={state.network} title="Not saved" />
      {DAY_ORDER.map((d) => (
        <div key={d} className="st-card st-stack" style={{ gap: 8 }}>
          <label className="st-row" style={{ fontWeight: 700 }}>
            <input type="checkbox" name={`open_${d}`} checked={open[d]} onChange={(e) => setOpen({ ...open, [d]: e.target.checked })} style={{ width: 22, height: 22 }} />
            {DAYS[d]} <span className="st-muted" style={{ fontWeight: 400 }}>{open[d] ? "Open" : "Closed"}</span>
          </label>
          {open[d] ? (
            <div className="st-row" style={{ flexWrap: "wrap" }}>
              <label className="st-field" style={{ minWidth: 140 }}>From
                <input type="time" name={`opens_${d}`} defaultValue={initial[d]?.opens ?? "08:00"} className="st-input" required />
              </label>
              <label className="st-field" style={{ minWidth: 140 }}>Until
                <input type="time" name={`closes_${d}`} defaultValue={initial[d]?.closes ?? "17:00"} className="st-input" required />
              </label>
            </div>
          ) : null}
          {state.dayErrors?.[d] ? <span className="st-err" role="alert">{state.dayErrors[d]}</span> : null}
        </div>
      ))}
      <SubmitButton pendingLabel="Saving…" className="st-btn st-primary">Save hours</SubmitButton>
    </KeepForm>
  );
}
