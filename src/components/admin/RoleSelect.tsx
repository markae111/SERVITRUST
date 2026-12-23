"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changeAdminRole } from "@/app/admin/manage";

export function RoleSelect({ user, name, value }: { user: string; name: string; value: string }) {
  const router = useRouter();
  const [v, setV] = useState(value);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <label className="sr-only" htmlFor={`role-${user}`}>Role for {name}</label>
      <select id={`role-${user}`} className="i" value={v} disabled={pending} onChange={(e) => {
        const next = e.target.value; const prev = v; setV(next);
        start(async () => { const r = await changeAdminRole(user, next); if (r.error) { setV(prev); setMsg(r.error); } else { setMsg(r.ok ?? ""); router.refresh(); } setTimeout(() => setMsg(""), 4000); });
      }}>
        <option>Super admin</option><option>Verifier</option><option>Support agent</option><option>Finance</option>
      </select>
      {msg ? <div role="status" className="toast">{msg}</div> : null}
    </>
  );
}
