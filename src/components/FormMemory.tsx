"use client";

import { useEffect, useRef } from "react";

// For forms that post straight to a server action and come back with ?err=...
// Remembers what was typed (never passwords) and puts it back when the page returns with an error.
export function FormMemory({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const key = `st-form:${id}`;
    let saved: Record<string, string | string[]> | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(key) ?? "null"); } catch { saved = null; }
    const failed = /[?&](err|error)=/.test(window.location.search);
    if (saved && failed) {
      for (const el of Array.from(form.elements) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[]) {
        if (!el.name || !(el.name in saved) || el.type === "password" || el.type === "file" || el.type === "hidden") continue;
        const v = saved[el.name];
        if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) el.checked = Array.isArray(v) ? v.includes(el.value) : v === el.value;
        else el.value = Array.isArray(v) ? v[0] : v;
      }
    }
    try { sessionStorage.removeItem(key); } catch { /* storage can be blocked */ }
    const onSubmit = () => {
      const data: Record<string, string | string[]> = {};
      for (const el of Array.from(form.elements) as (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[]) {
        if (!el.name || el.type === "password" || el.type === "file" || el.type === "hidden") continue;
        if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
          if (!el.checked) continue;
          const cur = data[el.name];
          data[el.name] = cur === undefined ? el.value : ([] as string[]).concat(cur, el.value);
        } else data[el.name] = el.value;
      }
      try { sessionStorage.setItem(key, JSON.stringify(data)); } catch { /* storage can be blocked */ }
    };
    form.addEventListener("submit", onSubmit);
    return () => form.removeEventListener("submit", onSubmit);
  }, [id]);
  return <span ref={ref} hidden />;
}
