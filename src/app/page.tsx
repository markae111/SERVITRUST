/* eslint-disable @next/next/no-img-element */
import "./prototype.css";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSession, customersOnly } from "@/lib/session";
import { naira } from "@/lib/format";
import { initials } from "@/components/Avatar";
import { loadCats, picFor } from "@/lib/home";
import { ProtoNav } from "@/components/proto/ProtoNav";
import { ProtoFooter } from "@/components/proto/ProtoFooter";
import { HeroSearch } from "@/components/proto/HeroSearch";
import { CustomerHome } from "@/components/proto/CustomerHome";

export const metadata = { title: "ServiTrust: Trusted Services. Better Living." };

const Stars = ({ n }: { n: number }) => (
  <span role="img" aria-label={`Rated ${n} out of 5`} style={{ display: "inline-flex", gap: "2px", verticalAlign: "middle" }}>
    {[1, 2, 3, 4, 5].map((i) => (
      <svg key={i} width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none" }}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill={i <= n ? "#B06A00" : "none"} stroke="#C98700" strokeWidth="1.6" strokeLinejoin="round"></polygon></svg>
    ))}
  </span>
);

export default async function Home() {
  await customersOnly();
  const session = await getSession();
  if (session && !session.suspended && session.role === "customer") return <CustomerHome session={session} />;

  const supabase = await createClient();
  const cats = await loadCats(supabase);
  const tiles = cats.slice(0, 16);

  // Real vendors and reviews only. Nothing on this page is made up.
  const { data: vs } = await supabase
    .from("vendors").select("id, business_name, starting_price, category_id")
    .eq("status", "approved").eq("suspended", false).limit(24);
  const trusts = await Promise.all((vs ?? []).map(async (v) => (await supabase.rpc("vendor_trust", { p_vendor: v.id })).data as { score: number | null; avg_rating: number | null; finished_jobs: number } | null));
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const featured = (vs ?? [])
    .map((v, i) => ({ v, t: trusts[i] }))
    .sort((a, b) => (b.t?.score ?? -1) - (a.t?.score ?? -1))
    .slice(0, 6);
  const { data: rv } = await supabase
    .from("reviews").select("id, rating, comment, vendor_id").gte("rating", 4).not("comment", "is", null)
    .order("created_at", { ascending: false }).limit(8);
  const nameOf = new Map((vs ?? []).map((v) => [v.id, v.business_name]));
  const quotes = (rv ?? []).filter((r) => r.comment && r.comment.trim().length >= 20 && nameOf.has(r.vendor_id)).slice(0, 4);
  const still = quotes.length < 4; // the rotating carousel needs four cards; fewer are shown side by side

  return (
    <div className="dc">
      <ProtoNav who={session ? { role: session.role, fullName: session.fullName } : null} />
      <HeroSearch cats={cats} />
      <section style={{ position: "relative", zIndex: "7", marginTop: "-70px", paddingLeft: "clamp(16px,4vw,48px)", paddingRight: "clamp(16px,4vw,48px)" }}><div style={{ maxWidth: "1240px", margin: "0 auto", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: "18px" }}><div style={{ background: "var(--surface)", borderRadius: "20px", padding: "22px", boxShadow: "0 14px 34px rgba(20,24,30,.14)" }}><span style={{ display: "grid", placeItems: "center", width: "46px", height: "46px", borderRadius: "14px", background: "#E2F4EA" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#1F8A55" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"></path><path d="M8.5 12l2.5 2.5 4.5-5"></path></svg></span><div style={{ fontSize: "18px", fontWeight: "700", marginTop: "14px" }}>Trusted Professionals</div><p className="m" style={{ margin: "6px 0 0", fontSize: "15px", lineHeight: "1.5" }}>Every vendor is checked and approved by our team before they appear in search.</p></div><div style={{ background: "var(--surface)", borderRadius: "20px", padding: "22px", boxShadow: "0 14px 34px rgba(20,24,30,.14)" }}><span style={{ display: "grid", placeItems: "center", width: "46px", height: "46px", borderRadius: "14px", background: "#FFF3D6" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#B06A00" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"></rect><path d="M3 10h18M16 14.5h2"></path></svg></span><div style={{ fontSize: "18px", fontWeight: "700", marginTop: "14px" }}>Secure Payments (demo)</div><p className="m" style={{ margin: "6px 0 0", fontSize: "15px", lineHeight: "1.5" }}>Pay through ServiTrust. Your money is held until the job is done.</p></div><div style={{ background: "var(--surface)", borderRadius: "20px", padding: "22px", boxShadow: "0 14px 34px rgba(20,24,30,.14)" }}><span style={{ display: "grid", placeItems: "center", width: "46px", height: "46px", borderRadius: "14px", background: "#EFE9FB" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#7A4FD6" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"></path></svg></span><div style={{ fontSize: "18px", fontWeight: "700", marginTop: "14px" }}>Honest Reviews</div><p className="m" style={{ margin: "6px 0 0", fontSize: "15px", lineHeight: "1.5" }}>Only customers who finished a booking can leave a review.</p></div><div style={{ background: "var(--surface)", borderRadius: "20px", padding: "22px", boxShadow: "0 14px 34px rgba(20,24,30,.14)" }}><span style={{ display: "grid", placeItems: "center", width: "46px", height: "46px", borderRadius: "14px", background: "#E8EEFC" }}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2F5FD0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"></path><circle cx="12" cy="10" r="2.5"></circle></svg></span><div style={{ fontSize: "18px", fontWeight: "700", marginTop: "14px" }}>Neighbourhood Search</div><p className="m" style={{ margin: "6px 0 0", fontSize: "15px", lineHeight: "1.5" }}>Find help in your area, such as Benin City or Lagos.</p></div></div></section>
      <section style={{ padding: "80px clamp(16px,4vw,48px) 8px" }}><div style={{ maxWidth: "1240px", margin: "0 auto" }}><div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: "12px" }}><h2 style={{ font: "800 clamp(28px,4vw,40px)/1.1 Inter,sans-serif", letterSpacing: "-.01em", margin: "0" }}>What do you need done?</h2><Link className="o" href="/vendors" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>View All</Link></div>
        <div className="svc-grid">
          {tiles.map((c) => (
            <Link key={c.id} data-cat={c.name} className="card svc" href={`/vendors?category=${c.id}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picFor(c.name)} alt="" loading="lazy" /><div className="svc-ov"></div><div className="svc-t"><span>{c.name}</span><span className="svc-go"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#2B1D16" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></span></div>
            </Link>
          ))}
        </div>
      </div></section>
      <div className="w" style={{ paddingTop: "8px" }}>
        <h2 className="h2" id="how-it-works" style={{ marginTop: "40px", scrollMarginTop: "90px" }}>How it works</h2><div className="g" style={{ gridTemplateColumns: "repeat(3,1fr)" }}><div className="c r" style={{ alignItems: "flex-start" }}><div style={{ minWidth: "40px", height: "40px", borderRadius: "20px", background: "linear-gradient(135deg,#3F6AD8,#2F4FA3)", color: "var(--surface)", display: "grid", placeItems: "center", fontWeight: "700" }}>1</div><div><b>Search and compare</b><p className="m" style={{ margin: "4px 0 0" }}>Filter by service, area, price and rating.</p></div></div><div className="c r" style={{ alignItems: "flex-start" }}><div style={{ minWidth: "40px", height: "40px", borderRadius: "20px", background: "var(--grad-terra)", color: "var(--surface)", display: "grid", placeItems: "center", fontWeight: "700" }}>2</div><div><b>Send an offer</b><p className="m" style={{ margin: "4px 0 0" }}>Pick a service, describe the job and offer a price.</p></div></div><div className="c r" style={{ alignItems: "flex-start" }}><div style={{ minWidth: "40px", height: "40px", borderRadius: "20px", background: "linear-gradient(135deg,var(--success-500),var(--success))", color: "var(--surface)", display: "grid", placeItems: "center", fontWeight: "700" }}>3</div><div><b>Pay and review</b><p className="m" style={{ margin: "4px 0 0" }}>Pay securely, then rate your vendor.</p></div></div></div>

        {quotes.length ? (
          <>
            <h2 className="h2" style={{ marginTop: "40px" }}>What customers are saying</h2>
            <div className="rv-wrap" style={still ? { minHeight: 0, display: "grid", gap: 16 } : undefined}>
              {quotes.map((r, n) => (
                <div key={r.id} className="rv c g" style={still ? { position: "static", opacity: 1, animation: "none", alignContent: "center" } : { animationDelay: `${n * 5}s`, alignContent: "center" }}>
                  <div className="r"><Stars n={r.rating} /></div>
                  <p style={{ margin: 0, fontSize: "18px", color: "var(--ink-900)" }}>“{r.comment!.trim()}”</p>
                  <p className="m" style={{ margin: 0 }}><b>Verified customer</b> · {nameOf.get(r.vendor_id)}</p>
                </div>
              ))}
            </div>
          </>
        ) : null}
        {featured.length ? (
          <>
            <h2 className="h2" style={{ marginTop: "40px" }}>Featured verified vendors</h2>
            <div className="fv-grid">
              {featured.map(({ v, t }) => (
                <div key={v.id} className="c fv">
                  <div className="fv-top"><span className="fv-av" aria-hidden="true">{initials(v.business_name)}</span><div><span className="t t-ok">Verified</span><h3 style={{ margin: "6px 0 0" }}>{v.business_name}</h3></div></div>
                  <p className="m" style={{ margin: "0" }}>{v.category_id ? catName.get(v.category_id) : "Services"}{t?.avg_rating ? <> · <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", verticalAlign: "middle" }}><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none" }}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="#B06A00" stroke="#C98700" strokeWidth="1.6" strokeLinejoin="round"></polygon></svg><span>{t.avg_rating.toFixed(1)}</span><span style={{ position: "absolute", width: "1px", height: "1px", overflow: "hidden", clip: "rect(0 0 0 0)" }}> rating</span></span></> : " · New"}{t && t.finished_jobs > 0 ? ` · ${t.finished_jobs} job${t.finished_jobs === 1 ? "" : "s"}` : ""}</p>
                  <p className="m" style={{ margin: "0" }}>From {naira(v.starting_price)}</p>
                  <Link className="o" href={`/vendors/${v.id}`} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }}>View profile</Link>
                </div>
              ))}
            </div>
          </>
        ) : null}
        {!session ? (
          <div className="c r" style={{ marginTop: "32px", justifyContent: "space-between", background: "var(--grad-terra-soft)", border: "0" }}><div style={{ color: "var(--surface)" }}><b style={{ fontSize: "20px" }}>Offer a service?</b><div style={{ color: "var(--on-dark)", fontSize: "14px", marginTop: "4px" }}>Join ServiTrust as a vendor and reach customers near you.</div></div><Link className="b" href="/signup" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }}>Become a vendor</Link></div>
        ) : null}
      </div>
      <ProtoFooter />
    </div>
  );
}
