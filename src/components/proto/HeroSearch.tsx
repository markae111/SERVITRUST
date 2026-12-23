"use client";
/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

const SLIDES = [
  { src: "/assets/hero-gardening.jpg", name: "Gardening" },
  { src: "/assets/hero-plumbing.jpg", name: "Plumbing" },
  { src: "/assets/hero-electrical.jpg", name: "Electrical" },
  { src: "/assets/hero-carpentry.jpg", name: "Carpentry" },
  { src: "/assets/hero-beauty.jpg", name: "Beauty & Wellness" },
  { src: "/assets/hero-catering.jpg", name: "Catering" },
];

// What people type, mapped to the category names. Same word lists as the prototype.
const INDEX: { cat: string; kw: string[] }[] = [{"cat": "Plumbing", "kw": ["plumber", "plumbing", "leak", "pipe", "tap", "toilet", "drain", "boiler"]}, {"cat": "Electrical", "kw": ["electrician", "electrical", "wiring", "socket", "light", "fuse", "power"]}, {"cat": "Cleaning", "kw": ["cleaner", "cleaning", "deep clean", "maid", "sweep"]}, {"cat": "Repairs", "kw": ["repair", "fix", "appliance", "furniture", "door", "handyman"]}, {"cat": "Beauty & Wellness", "kw": ["beauty", "makeup", "nails", "massage", "spa", "facial", "skin"]}, {"cat": "Tutoring", "kw": ["tutor", "lesson", "maths", "english", "exam", "teacher", "coaching"]}, {"cat": "Painting", "kw": ["painter", "paint", "wall", "ceiling"]}, {"cat": "Carpentry", "kw": ["carpenter", "wood", "cabinet", "wardrobe", "furniture"]}, {"cat": "AC & Cooling", "kw": ["ac", "air conditioner", "fridge", "freezer", "cooling", "refrigerator"]}, {"cat": "Gardening", "kw": ["gardener", "garden", "lawn", "landscaping", "plants"]}, {"cat": "Pest Control", "kw": ["pest", "fumigation", "rodent", "cockroach", "termite", "mosquito"]}, {"cat": "Auto Mechanic", "kw": ["mechanic", "car", "vehicle", "engine", "tyre", "brake"]}, {"cat": "Phone & Laptop", "kw": ["phone", "laptop", "screen", "computer", "tv", "tablet"]}, {"cat": "Catering", "kw": ["caterer", "catering", "chef", "cook", "food", "party food"]}, {"cat": "Photography", "kw": ["photographer", "photo", "video", "shoot", "camera"]}, {"cat": "Tailoring", "kw": ["tailor", "sewing", "alteration", "fashion", "aso ebi", "dress"]}, {"cat": "Moving & Delivery", "kw": ["mover", "moving", "relocation", "haulage", "delivery", "dispatch", "courier", "truck"]}, {"cat": "Security & CCTV", "kw": ["security", "cctv", "camera", "alarm", "gate", "guard"]}, {"cat": "Solar & Generator", "kw": ["solar", "generator", "inverter", "battery", "panel"]}, {"cat": "Laundry", "kw": ["laundry", "dry clean", "ironing", "wash", "clothes"]}, {"cat": "Event Planning", "kw": ["event", "planner", "party", "wedding", "mc", "decor"]}, {"cat": "Welding & Fabrication", "kw": ["welder", "welding", "iron", "gate", "burglar proof", "fabrication"]}, {"cat": "Tiling & Roofing", "kw": ["tiler", "tiling", "roof", "roofing", "floor", "pop"]}, {"cat": "Interior Design", "kw": ["interior", "decor", "design", "curtain", "furnishing"]}, {"cat": "Hair & Barbing", "kw": ["hair", "barber", "barbing", "braids", "stylist", "salon", "wig"]}, {"cat": "Fitness Training", "kw": ["fitness", "trainer", "gym", "workout", "yoga", "coach"]}, {"cat": "Pet Care", "kw": ["pet", "dog", "cat", "vet", "grooming"]}, {"cat": "Childcare & Nanny", "kw": ["nanny", "babysitter", "childcare", "baby", "kids"]}, {"cat": "Car Wash & Detailing", "kw": ["car wash", "detailing", "wash", "polish"]}, {"cat": "Errands & Personal Assistant", "kw": ["errand", "assistant", "pickup", "shopping", "queue"]}];

const QUERY = "(prefers-reduced-motion: reduce)";
const watch = (cb: () => void) => { const m = window.matchMedia(QUERY); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };

export type CatRef = { id: number; name: string };
export function hrefFor(name: string, cats: CatRef[]) {
  const c = cats.find((x) => x.name.toLowerCase() === name.toLowerCase());
  return c ? `/vendors?category=${c.id}` : `/vendors?q=${encodeURIComponent(name)}`;
}
export function matchCats(q: string, cats: CatRef[]) {
  const lq = q.trim().toLowerCase();
  if (!lq) return [];
  return INDEX.filter((x) => x.cat.toLowerCase().includes(lq) || x.kw.some((k) => k.includes(lq) || (lq.length > 3 && lq.includes(k))))
    .slice(0, 6).map((x) => ({ name: x.cat, href: hrefFor(x.cat, cats) }));
}

export function HeroSearch({ cats }: { cats: CatRef[] }) {
  const [cur, setCur] = useState(0);
  const [q, setQ] = useState("");
  const still = useSyncExternalStore(watch, () => window.matchMedia(QUERY).matches, () => false);
  useEffect(() => {
    if (still) return;
    const t = setInterval(() => setCur((n) => (n + 1) % SLIDES.length), 5000);
    return () => clearInterval(t);
  }, [cur, still]);
  const matches = matchCats(q, cats);
  const popular = ["Plumbing", "Electrical", "Cleaning", "AC & Cooling", "Painting"].map((name) => ({ name, href: hrefFor(name, cats) }));
  return (
    <section style={{ position: "relative", zIndex: "6", minHeight: "720px", background: "#2B1D16" }}>
<div aria-hidden="true" style={{ position: "absolute", left: "0", right: "0", top: "0", bottom: "0", overflow: "hidden" }}>{SLIDES.map((s, n) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={s.src} src={s.src} alt="" loading={n === 0 ? "eager" : "lazy"} style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "cover", opacity: n === cur ? 1 : 0, transform: `scale(${n === cur && !still ? 1.06 : 1})`, transition: "opacity 1.4s ease-in-out,transform 7s ease-out" }} />
        ))}<div style={{ position: "absolute", left: "0", right: "0", top: "0", bottom: "0", background: "linear-gradient(180deg,rgba(30,20,14,.74),rgba(30,20,14,.42) 55%,rgba(30,20,14,.78))" }}></div></div>
<div style={{ position: "relative", maxWidth: "900px", margin: "0 auto", padding: "96px 20px 210px", textAlign: "center", color: "#fff", display: "flex", flexDirection: "column", alignItems: "center" }}>
<span style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(255,255,255,.16)", border: "1px solid rgba(255,255,255,.45)", borderRadius: "999px", padding: "7px 14px", fontSize: "14px", fontWeight: "600" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"></path><path d="M8.5 12l2.5 2.5 4.5-5"></path></svg>Trusted Services. Better Living.</span>
<h1 style={{ font: "800 clamp(36px,6vw,68px)/1.05 Inter,sans-serif", letterSpacing: "-.02em", margin: "20px 0 0" }}>Book trusted local services in minutes.</h1>
<p style={{ fontSize: "clamp(16px,2vw,20px)", lineHeight: "1.55", color: "#F3E6D8", margin: "18px 0 32px", maxWidth: "640px" }}>Discover verified professionals in your city, from artisans to experts, all in one place.</p>
<div style={{ width: "100%", maxWidth: "760px", color: "var(--ink-900)", textAlign: "left" }}>
<div className="c r sunk" style={{ padding: "12px", borderRadius: "20px", gap: "8px", flexWrap: "wrap" }}><label className="m" style={{ flex: "2 1 220px" }}><span className="sr-only">What service do you need?</span><input className="i" style={{ margin: "0", border: "0", height: "56px" }} placeholder="Search a service, e.g. plumber" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" aria-controls="hero-results" /></label><label className="m" style={{ flex: "1 1 170px" }}><span className="sr-only">Location</span><select className="i" aria-label="Location" defaultValue="Benin City, Edo" style={{ margin: "0", border: "0", height: "56px" }}><option>Benin City, Edo</option><option>Lagos</option></select></label><Link className="b" aria-label="Search" href={q.trim() ? `/vendors?q=${encodeURIComponent(q.trim())}` : "/vendors"} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: "56px", height: "56px", minHeight: "56px", padding: "0", borderRadius: "14px" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="M21 21l-4.3-4.3"></path></svg></Link></div>
<div id="hero-results" aria-live="polite">
{matches.length ? (
            <div className="c g" style={{ marginTop: "8px", padding: "8px", gap: 0 }}>
              {matches.map((m) => (
                <Link key={m.name} href={m.href} className="r sug" style={{ justifyContent: "space-between", padding: "10px 12px", borderRadius: "8px", textDecoration: "none" }}><b>{m.name}</b><span className="m" style={{ fontSize: "13px" }}>Verified vendors near you ›</span></Link>
              ))}
            </div>
          ) : null}
{q.trim() && !matches.length ? (
            <div className="c g" role="status" style={{ marginTop: "8px", padding: "16px", gap: "10px" }}>
              <div className="r" style={{ gap: "10px", alignItems: "flex-start" }}>
                <span className="state" style={{ padding: 0, border: 0, background: "transparent" }}><span className="ico" style={{ width: 40, height: 40 }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg></span></span>
                <div><b>No vendors match “{q.trim()}”</b><p className="m" style={{ margin: "2px 0 0", fontSize: "14px" }}>Try a service such as plumber, electrician or cleaner, or pick a category.</p></div>
              </div>
              <div className="r" style={{ gap: "8px", flexWrap: "wrap" }}>
                {popular.map((c) => <Link key={c.name} className="t" href={c.href}>{c.name}</Link>)}
                <Link className="o" href="/vendors" style={{ minHeight: 36, padding: "0 14px", fontSize: "13px" }}>Browse all services</Link>
              </div>
            </div>
          ) : null}</div>
</div><div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: "8px", marginTop: "16px" }}><span style={{ fontSize: "14px", fontWeight: "600", color: "rgba(255,255,255,.88)" }}>Popular:</span>{popular.map((c) => <Link key={c.name} href={c.href} style={{ display: "inline-flex", alignItems: "center", minHeight: "36px", padding: "0 14px", borderRadius: "999px", fontSize: "14px", fontWeight: "600", color: "#fff", background: "rgba(255,255,255,.16)", border: "1px solid rgba(255,255,255,.45)" }}>{c.name}</Link>)}</div></div>
<div style={{ position: "absolute", left: "0", right: "0", bottom: "100px", display: "flex", flexDirection: "column", alignItems: "center", gap: "8px", color: "#fff" }}><span aria-live="off" style={{ fontSize: "13px", fontWeight: "600", background: "rgba(0,0,0,.35)", padding: "4px 12px", borderRadius: "999px" }}>{SLIDES[cur].name}</span><div style={{ display: "flex", gap: "2px" }}>{SLIDES.map((d, n) => (
          <button key={d.name} type="button" aria-label={`Show ${d.name}`} onClick={() => setCur(n)} style={{ display: "grid", placeItems: "center", width: 24, height: 24, padding: 0, border: 0, background: "transparent", cursor: "pointer" }}><span style={{ display: "block", height: 8, width: n === cur ? 28 : 8, borderRadius: 99, background: "#fff", opacity: n === cur ? 1 : 0.55, transition: "width .4s,opacity .4s" }}></span></button>
        ))}</div></div>
</section>
  );
}
