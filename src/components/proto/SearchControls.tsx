"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { matchCats } from "./HeroSearch";
import type { AreaGroup } from "@/lib/areas";

export type SearchValues = { q: string; category: string; state: string; area: string; rating: string; avail: boolean; sort: string };
type Cat = { id: number; name: string };

// The title row, sort box and filter panel from the prototype's Find services page.
// The top bar, the title row and the filters stay in place. Only the list of vendors scrolls.
export function SearchControls({ values, areaGroups, cats, count, title, active, children }: { values: SearchValues; areaGroups: AreaGroup[]; cats: Cat[]; count: number; title: string; active: string; children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [typed, setTyped] = useState(values.q);
  const [focus, setFocus] = useState(false);
  const go = (patch: Partial<SearchValues>) => {
    const v = { ...values, ...patch };
    const p = new URLSearchParams();
    if (v.q) p.set("q", v.q);
    if (v.category) p.set("category", v.category);
    if (v.state) p.set("state", v.state);
    if (v.area) p.set("area", v.area);
    if (v.rating) p.set("rating", v.rating);
    if (v.avail) p.set("avail", "1");
    if (v.sort && v.sort !== "match") p.set("sort", v.sort);
    router.replace(p.toString() ? `${path}?${p}` : path);
  };
  const sugg = focus ? matchCats(typed, cats) : [];
  return (
    <div className="find-wrap">
      <div className="r find-head" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
        <div><h1 className="h2" style={{ margin: 0 }}>{title}</h1><p className="m" style={{ margin: "4px 0 0" }} aria-live="polite">{count} verified vendor{count === 1 ? "" : "s"}</p></div>
        <div className="r" style={{ gap: 16, flexWrap: "wrap" }}><label className="m">Sort by<select className="i" value={values.sort} onChange={(e) => go({ sort: e.target.value })}><option value="match">Best match</option><option value="rating">Highest rated</option><option value="price">Lowest price</option><option value="near">Nearest</option></select></label></div>
      </div>
      <div className="g find-grid" style={{ gridTemplateColumns: "260px 1fr", marginTop: 20, alignItems: "start" }}>
        <div className="c g find-filters">
          <div className="r" style={{ justifyContent: "space-between" }}><b>Filters</b>{active ? <span className="t t-info">{active}</span> : null}</div>
          <div style={{ position: "relative" }}>
            <label className="m">Search<input className="i" value={typed} placeholder="e.g. plumber" autoComplete="off" aria-controls="find-sug"
              onChange={(e) => setTyped(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setTimeout(() => setFocus(false), 150)}
              onKeyDown={(e) => { if (e.key === "Enter") go({ q: typed.trim(), category: "" }); }} /></label>
            <div id="find-sug" aria-live="polite">
              {sugg.length ? (
                <div className="c g" style={{ position: "absolute", left: 0, right: 0, zIndex: 20, marginTop: 4, padding: 8, gap: 0 }}>
                  {sugg.map((m) => <Link key={m.name} href={m.href} className="r sug" style={{ justifyContent: "space-between", padding: "10px 12px", borderRadius: 8, textDecoration: "none" }}><b>{m.name}</b></Link>)}
                </div>
              ) : null}
              {focus && typed.trim() && !sugg.length ? (
                <div className="c g" role="status" style={{ position: "absolute", left: 0, right: 0, zIndex: 20, marginTop: 4, padding: 12, gap: 4 }}><b>No match for “{typed.trim()}”</b><span className="m" style={{ fontSize: 13 }}>Press Enter to search vendor names.</span></div>
              ) : null}
            </div>
          </div>
          <label className="m">Category<select className="i" value={values.category} onChange={(e) => go({ category: e.target.value })}><option value="">All categories</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="m">State<select className="i" value={values.state} onChange={(e) => go({ state: e.target.value })}><option value="">Any state</option><option value="edo">Edo (Benin City)</option><option value="lagos">Lagos</option></select></label>
          <label className="m">Area or landmark<select className="i" value={values.area} onChange={(e) => go({ area: e.target.value })}><option value="">Any area</option>{areaGroups.map(([g, opts]) => <optgroup key={g} label={g}>{opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>)}</select></label>
          <label className="m">Minimum rating<select className="i" value={values.rating} onChange={(e) => go({ rating: e.target.value })}><option value="">Any</option><option value="4">4+</option><option value="4.5">4.5+</option></select></label>
          <label className="m"><input type="checkbox" checked readOnly aria-describedby="ver-note" /> Verified only</label><span id="ver-note" className="sr-only">Every vendor shown is verified.</span>
          <label className="m"><input type="checkbox" checked={values.avail} onChange={(e) => go({ avail: e.target.checked })} /> Available this week</label>
          {active ? <button type="button" className="o" onClick={() => router.replace(path)}>Clear all filters</button> : null}
        </div>
        <div className="find-list">{children}</div>
      </div>
    </div>
  );
}
