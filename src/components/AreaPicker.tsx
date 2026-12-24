"use client";

import { useState } from "react";
import type { AreaGroup } from "@/lib/areas";

// A dropdown of the areas the admin has made available. A vendor can tick more than one.
// The ticked areas go with the form as several "areas" values.
export function AreaPicker({ label, groups, defaultValue = [], error, variant = "app" }: { label: string; groups: AreaGroup[]; defaultValue?: string[]; error?: string; variant?: "app" | "st" }) {
  const valid = new Set(groups.flatMap(([, o]) => o.map(([k]) => k)));
  const [picked, setPicked] = useState<string[]>(defaultValue.filter((k) => valid.has(k)));
  const toggle = (k: string) => setPicked((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  const input = variant === "st" ? "st-input" : "i";
  const muted = variant === "st" ? "st-muted" : "m";
  return (
    <div className={variant === "st" ? "st-field" : "m"} style={{ display: "grid", gap: 6 }}>
      <span>{label}</span>
      <details style={{ position: "relative" }}>
        <summary className={`${input}${error ? (variant === "st" ? " st-input-err" : " field-err-i") : ""}`} style={{ cursor: "pointer", listStyle: "none", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span>{picked.length ? `${picked.length} area${picked.length === 1 ? "" : "s"} chosen` : "Choose the areas you serve"}</span>
          <span aria-hidden="true">▾</span>
        </summary>
        <div style={{ marginTop: 6, maxHeight: 280, overflowY: "auto", background: "#fff", border: "1px solid var(--line, #e5e5e5)", borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
          {groups.map(([g, opts]) => (
            <fieldset key={g} style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 6 }}>
              <legend style={{ fontWeight: 600, fontSize: 13, padding: 0, marginBottom: 4 }}>{g}</legend>
              {opts.map(([k, l]) => (
                <label key={k} style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 400 }}>
                  <input type="checkbox" checked={picked.includes(k)} onChange={() => toggle(k)} /> {l}
                </label>
              ))}
            </fieldset>
          ))}
        </div>
      </details>
      {picked.map((k) => <input key={k} type="hidden" name="areas" value={k} />)}
      {picked.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {picked.map((k) => (
            <button key={k} type="button" onClick={() => toggle(k)} aria-label={`Remove ${k}`} style={{ border: "1px solid var(--line, #e5e5e5)", background: "#fff", borderRadius: 999, padding: "4px 10px", fontSize: 13, cursor: "pointer" }}>{k} ✕</button>
          ))}
        </div>
      ) : null}
      {error ? <span className={variant === "st" ? "st-err" : "field-err"} role="alert">{error}</span> : <span className={muted} style={{ fontSize: 13 }}>You can choose more than one area.</span>}
    </div>
  );
}
