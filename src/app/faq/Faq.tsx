"use client";
import { useState } from "react";

type Group = { title: string; items: { q: string; a: string }[] };

// Markup and classes from the prototype's FAQ page. The answers are the app's own.
export function Faq({ groups }: { groups: Group[] }) {
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState("All");
  const term = q.toLowerCase().trim();
  const shown = groups
    .filter((g) => topic === "All" || g.title === topic)
    .map((g) => ({ ...g, items: g.items.filter((i) => !term || `${i.q} ${i.a}`.toLowerCase().includes(term)) }))
    .filter((g) => g.items.length);
  const n = shown.reduce((a, g) => a + g.items.length, 0);
  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }} className="g">
      <h1 className="h1" style={{ fontSize: 40 }}>Frequently asked questions</h1>
      <p className="m" style={{ margin: 0, fontSize: 16 }}>Quick answers about booking, paying and becoming a vendor.</p>
      <div className="search-box" style={{ maxWidth: "none" }}><label className="sr-only" htmlFor="faq-q">Search the FAQs</label><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input id="faq-q" className="i" type="search" placeholder="Search questions, e.g. refund, verification" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <div className="r" role="group" aria-label="Topic" style={{ gap: 8, flexWrap: "wrap" }}>
        {["All", ...groups.map((g) => g.title)].map((t) => (
          <button key={t} type="button" className="tab" style={{ minHeight: 36, padding: "0 14px", fontSize: 13 }} aria-pressed={topic === t} aria-selected={topic === t} onClick={() => setTopic(t)}>{t}</button>
        ))}
      </div>
      <p className="m" style={{ margin: 0, fontSize: 13 }} aria-live="polite">{n} {n === 1 ? "answer" : "answers"}</p>
      {shown.map((g) => (
        <section key={g.title} className="g" style={{ gap: 8 }}>
          <h2 className="h2" style={{ margin: "12px 0 0" }}>{g.title}</h2>
          {g.items.map((i) => <details key={i.q} className="f" open={!!term}><summary>{i.q}</summary><p className="m">{i.a}</p></details>)}
        </section>
      ))}
      {n === 0 ? (
        <div className="state"><span className="ico"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg></span><h3>No answers found</h3><p>Try fewer words, or ask us directly and we will get back to you.</p>
          <div className="r" style={{ justifyContent: "center" }}><button type="button" className="o" onClick={() => { setQ(""); setTopic("All"); }}>Clear search</button><a className="b" href="mailto:support@servitrust.example">Email support</a></div></div>
      ) : null}
      <div className="c g" style={{ textAlign: "center", justifyItems: "center" }}><b>Still need help?</b><p className="m" style={{ margin: 0 }}>Send us a message and we will get back to you.</p><a className="b" href="mailto:support@servitrust.example" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Email support</a></div>
    </div>
  );
}
