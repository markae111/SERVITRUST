"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

export type Col = { key: string; label: string; sort?: boolean };
export type Act = { label: string; act?: string; href?: string; primary?: boolean; reason?: boolean; title?: string; text?: string; cta?: string };
export type Row = { id: string; name: string; cells: Record<string, React.ReactNode>; sort: Record<string, string | number>; search: string; filter?: string; actions?: Act[] };
export type ActResult = { ok?: string; error?: string };

// The UI's list table: search, a status filter, sortable columns, row selection and bulk actions.
// Sorting and filtering happen in the browser; actions run through a server action.
export function DataTable({ cols, rows, selectable, bulk, filter, searchLabel, placeholder, sortKey, dir = 1, noun, onAct, bare, initialQ = "", emptyTitle = "Nothing matches", emptyText = "Try a different search or clear the filters.", extra }: {
  cols: Col[]; rows: Row[]; selectable?: boolean; bulk?: Act[]; filter?: { label: string; options: string[] };
  searchLabel: string; placeholder: string; sortKey: string; dir?: 1 | -1; noun: string;
  onAct?: (act: string, ids: string[], reason: string) => Promise<ActResult>;
  bare?: boolean; initialQ?: string; emptyTitle?: string; emptyText?: string; extra?: React.ReactNode;
}) {
  const router = useRouter();
  const [q, setQ] = useState(initialQ);
  const [flt, setFlt] = useState("all");
  const [sort, setSort] = useState({ key: sortKey, dir });
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [modal, setModal] = useState<{ act: Act; ids: string[]; name: string } | null>(null);
  const [reason, setReason] = useState("");
  const [tried, setTried] = useState(false);
  const [toast, setToast] = useState("");
  const [pending, start] = useTransition();

  const out = useMemo(() => {
    const t = q.toLowerCase().trim();
    const list = rows.filter((r) => (flt === "all" || r.filter === flt) && (!t || r.search.toLowerCase().includes(t)));
    list.sort((a, b) => {
      const x = a.sort[sort.key], y = b.sort[sort.key];
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x ?? "").localeCompare(String(y ?? ""), undefined, { numeric: true })) * sort.dir;
    });
    return list;
  }, [rows, q, flt, sort]);
  const ids = out.filter((r) => sel[r.id]).map((r) => r.id);
  const say = (m: string) => { setToast(m); setTimeout(() => setToast(""), 3500); };

  function run(a: Act, who: string[], name: string) {
    if (a.href) { router.push(a.href); return; }
    if (a.reason) { setModal({ act: a, ids: who, name }); setReason(""); setTried(false); return; }
    exec(a, who, "");
  }
  function exec(a: Act, who: string[], why: string) {
    if (!onAct || !a.act) return;
    start(async () => {
      const r = await onAct(a.act as string, who, why);
      setModal(null); setSel({});
      say(r.error ?? r.ok ?? "Done.");
      router.refresh();
    });
  }
  const fill = (s: string | undefined, name: string, n: number) => (s ?? "").replace("{name}", name).replace("{n}", String(n));

  return (
    <>
      {bare ? null : <div className="tools">
        <div className="search-box">
          <label className="sr-only" htmlFor="adm-q">{searchLabel}</label>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input id="adm-q" className="i" type="search" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {filter ? (
          <label className="m">{filter.label}
            <select className="i" value={flt} onChange={(e) => setFlt(e.target.value)}><option value="all">All</option>{filter.options.map((o) => <option key={o} value={o}>{o}</option>)}</select>
          </label>
        ) : null}
      </div>}
      {selectable && ids.length ? (
        <div className="bulk" role="region" aria-label="Bulk actions">
          <span>{ids.length} selected</span>
          {(bulk ?? []).map((b) => <button key={b.label} type="button" className={b.primary ? "b p" : "o"} disabled={pending} onClick={() => run(b, ids, "")}>{b.label}</button>)}
          <button type="button" className="o" onClick={() => setSel({})}>Clear selection</button>
        </div>
      ) : null}
      <div>
        <table className="tb">
          <thead>
            <tr>
              {selectable ? <th scope="col"><input type="checkbox" aria-label="Select all rows" checked={out.length > 0 && ids.length === out.length}
                onChange={() => setSel(ids.length === out.length ? {} : Object.fromEntries(out.map((r) => [r.id, true])))} /></th> : null}
              {cols.map((c) => (
                <th key={c.key} scope="col" aria-sort={c.sort && sort.key === c.key ? (sort.dir > 0 ? "ascending" : "descending") : "none"}>
                  {c.sort ? <button type="button" onClick={() => setSort((s) => ({ key: c.key, dir: s.key === c.key ? (-s.dir as 1 | -1) : 1 }))}>{c.label}</button> : c.label}
                </th>
              ))}
              {onAct || rows.some((r) => r.actions?.length) ? <th scope="col"><span className="sr-only">Actions</span></th> : null}
            </tr>
          </thead>
          <tbody>
            {out.map((r) => (
              <tr key={r.id}>
                {selectable ? <td><input type="checkbox" aria-label={`Select ${r.name}`} checked={!!sel[r.id]} onChange={() => setSel((s) => { const n = { ...s }; if (n[r.id]) delete n[r.id]; else n[r.id] = true; return n; })} /></td> : null}
                {cols.map((c) => <td key={c.key} data-label={c.label}>{r.cells[c.key]}</td>)}
                {onAct || r.actions?.length ? (
                  <td data-label="">{(r.actions ?? []).map((a) => a.href && !a.reason
                    ? <Link key={a.label} href={a.href} className={a.primary ? "b p" : "o"} style={{ display: "inline-flex", alignItems: "center", textDecoration: "none", marginRight: 6 }}>{a.label}</Link>
                    : <button key={a.label} type="button" className={a.primary ? "b p" : "o"} style={{ marginRight: 6 }} disabled={pending} onClick={() => run(a, [r.id], r.name)}>{a.label}</button>)}</td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {out.length === 0 ? (
          <div className="state"><span className="ico"></span><h3>{emptyTitle}</h3><p>{emptyText}</p><button type="button" className="o" onClick={() => { setQ(""); setFlt("all"); }}>Clear search and filters</button></div>
        ) : null}
      </div>
      {extra}
      {bare ? null : <p className="m" aria-live="polite">Showing {out.length} of {rows.length} {noun}.</p>}
      {modal ? (
        <div className="modal-back" onClick={() => setModal(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mt" onClick={(e) => e.stopPropagation()}>
            <h2 id="mt">{fill(modal.act.title, modal.name, modal.ids.length)}</h2>
            <p>{fill(modal.act.text, modal.name, modal.ids.length)}</p>
            <label className="m">Reason (required, saved in the audit log)
              <textarea className={`i${tried && !reason.trim() ? " bad" : ""}`} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            {tried && !reason.trim() ? <p className="field-err" role="alert">Enter a reason so this action can be audited.</p> : null}
            <div className="r">
              <button type="button" className="o" onClick={() => setModal(null)}>Cancel</button>
              <button type="button" className="b btn-danger" disabled={pending} onClick={() => { if (!reason.trim()) { setTried(true); return; } exec(modal.act, modal.ids, reason.trim()); }}>{modal.act.cta ?? modal.act.label}</button>
            </div>
          </div>
        </div>
      ) : null}
      {toast ? <div role="status" className="toast">{toast}</div> : null}
    </>
  );
}
