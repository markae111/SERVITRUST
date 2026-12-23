"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useState } from "react";
import { matchCats, type CatRef } from "./HeroSearch";

// The search plate on the signed-in home page, with live suggestions.
export function HomeSearch({ cats, quick }: { cats: CatRef[]; quick: { name: string; href: string }[] }) {
  const [q, setQ] = useState("");
  const matches = matchCats(q, cats);
  return (
    <>
      <div className="c r sunk lh-search" style={{ padding: "10px", gap: "8px", alignItems: "center" }}><label className="m" style={{ flex: "1" }}><span className="sr-only">What do you need done today?</span><input className="i" placeholder="What do you need done?" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" aria-controls="home-results" /></label><Link className="b" aria-label="Search" href={q.trim() ? `/vendors?q=${encodeURIComponent(q.trim())}` : "/vendors"} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none", width: "52px", height: "52px", minHeight: "52px", padding: "0", borderRadius: "14px" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M21 21l-4.3-4.3"></path></svg></Link></div>
      <div id="home-results" aria-live="polite">
        {matches.length ? (
          <div className="c g" style={{ marginTop: "8px", padding: "8px", gap: 0 }}>
            {matches.map((m) => (
              <Link key={m.name} href={m.href} className="r sug" style={{ justifyContent: "space-between", padding: "10px 12px", borderRadius: "8px", textDecoration: "none" }}><b>{m.name}</b><span className="m" style={{ fontSize: "13px" }}>Verified vendors near you ›</span></Link>
            ))}
          </div>
        ) : null}
        {q.trim() && !matches.length ? (
          <div className="c g" role="status" style={{ marginTop: "8px", padding: "16px", gap: "10px" }}>
            <b>No vendors match “{q.trim()}”</b>
            <p className="m" style={{ margin: "2px 0 0", fontSize: "14px" }}>Try a service such as plumber, electrician or cleaner.</p>
            <div className="r" style={{ gap: "8px", flexWrap: "wrap" }}><Link className="o" href="/vendors" style={{ minHeight: 36, padding: "0 14px", fontSize: "13px" }}>Browse all services</Link></div>
          </div>
        ) : null}
      </div>
      {quick.length ? (
        <div className="r" style={{ gap: "8px", flexWrap: "wrap", alignItems: "center", marginTop: "16px" }}><span className="m" style={{ fontWeight: "600" }}>Quick rebook:</span>{quick.map((c) => <Link key={c.name} className="t" href={c.href}>{c.name}</Link>)}</div>
      ) : null}
    </>
  );
}
