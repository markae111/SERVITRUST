import { customersOnly } from "@/lib/session";
import Link from "next/link";
import "../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { SearchControls } from "@/components/proto/SearchControls";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";
import { loadCats } from "@/lib/home";
import { loadAreaGroups } from "@/lib/availableAreas";

export const metadata = { title: "Find services · ServiTrust" };

const PER = 10;
// Keep user text safe inside a PostgREST filter.
const clean = (v: string | string[] | undefined, max = 60) =>
  (Array.isArray(v) ? v[0] : v ?? "").replace(/[%,()*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

type Row = { id: string; business_name: string; bio: string | null; city: string | null; areas?: string[] | null; starting_price: number | null; category_id: number | null; photo_path?: string | null };

export default async function FindServices(props: PageProps<"/vendors">) {
  await customersOnly();
  const sp = await props.searchParams;
  const q = clean(sp.q);
  const area = clean(sp.area, 40);
  const state = ["edo", "lagos"].includes(clean(sp.state, 5)) ? clean(sp.state, 5) : "";
  const category = String(Number(clean(sp.category, 6)) || "") === "0" ? "" : String(Number(clean(sp.category, 6)) || "");
  const maxPrice = Number(clean(sp.max, 9).replace(/\D/g, "")) || 0;
  const rating = ["4", "4.5"].includes(clean(sp.rating, 3)) ? clean(sp.rating, 3) : "";
  const avail = clean(sp.avail, 1) === "1";
  const sort = ["rating", "price", "near"].includes(clean(sp.sort, 6)) ? clean(sp.sort, 6) : "match";
  const page = Math.max(1, Number(clean(sp.page, 4)) || 1);

  const supabase = await createClient();
  const [cats, areaGroups] = await Promise.all([loadCats(supabase), loadAreaGroups()]);
  const catName = new Map(cats.map((c) => [c.id, c.name]));

  // A search word matches the business name or the name of one of its services.
  let serviceVendorIds: string[] = [];
  if (q) {
    const { data: sv } = await supabase.from("vendor_services").select("vendor_id").ilike("name", `%${q}%`).limit(200);
    serviceVendorIds = [...new Set((sv ?? []).map((r) => r.vendor_id))];
  }
  const build = (cols: string) => {
    let query = supabase.from("vendors").select(cols).eq("status", "approved").eq("suspended", false);
    if (q) query = query.or(`business_name.ilike.%${q}%${serviceVendorIds.length ? `,id.in.(${serviceVendorIds.join(",")})` : ""}`);
    if (state) query = query.eq("state", state);
    if (area) query = query.contains("areas", [area]);
    if (category) query = query.eq("category_id", Number(category));
    if (maxPrice) query = query.lte("starting_price", maxPrice);
    return query.order("business_name").limit(300);
  };
  const res = await build("id, business_name, bio, city, areas, starting_price, category_id, photo_path");
  // Still works if the display-picture column has not been added to the database yet.
  
  let vendors = (res.data ?? []) as unknown as Row[];

  const ids = vendors.map((v) => v.id);
  const [rt, hr] = ids.length
    ? await Promise.all([
        supabase.from("vendor_ratings").select("vendor_id, avg_rating, review_count").in("vendor_id", ids),
        avail ? supabase.from("vendor_hours").select("vendor_id").in("vendor_id", ids) : Promise.resolve({ data: [] as { vendor_id: string }[] }),
      ])
    : [{ data: [] }, { data: [] }];
  const rmap = new Map((rt.data ?? []).map((r) => [r.vendor_id as string, { avg: Number(r.avg_rating), n: Number(r.review_count) }]));
  if (avail) { const open = new Set((hr.data ?? []).map((h) => h.vendor_id)); vendors = vendors.filter((v) => open.has(v.id)); }
  if (rating) vendors = vendors.filter((v) => (rmap.get(v.id)?.avg ?? 0) >= Number(rating));
  if (sort === "price") vendors.sort((a, b) => (a.starting_price ?? Infinity) - (b.starting_price ?? Infinity));
  if (sort !== "price") vendors.sort((a, b) => (rmap.get(b.id)?.avg ?? 0) - (rmap.get(a.id)?.avg ?? 0) || (rmap.get(b.id)?.n ?? 0) - (rmap.get(a.id)?.n ?? 0));

  const total = vendors.length;
  const pages = Math.max(1, Math.ceil(total / PER));
  const cur = Math.min(page, pages);
  const rows = vendors.slice((cur - 1) * PER, cur * PER);
  const photoUrl = (p?: string | null) => (p ? supabase.storage.from("vendor-photos").getPublicUrl(p).data.publicUrl : null);

  const filters = [category && "category", state && "state", area && "area", rating && "rating", avail && "hours", q && "search"].filter(Boolean) as string[];
  const active = filters.length ? `${filters.length} active` : "";
  const title = category ? catName.get(Number(category)) ?? "Services" : q ? `Results for “${q}”` : "All services";
  const href = (n: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q); if (category) p.set("category", category); if (state) p.set("state", state); if (area) p.set("area", area);
    if (rating) p.set("rating", rating); if (avail) p.set("avail", "1"); if (sort !== "match") p.set("sort", sort); if (maxPrice) p.set("max", String(maxPrice));
    if (n > 1) p.set("page", String(n));
    return p.toString() ? `/vendors?${p}` : "/vendors";
  };

  return (
    <ProtoShell>
      <div className="w find-page">
        <SearchControls values={{ q, category, state, area, rating, avail, sort }} areaGroups={areaGroups} cats={cats} count={total} title={title} active={active}>
          <div className="g">
            {res.error ? (
              <div className="state err" role="alert"><span className="ico"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16.5v.5"></path></svg></span><h3>We could not load your results</h3><p>Check your connection and try again. Nothing was lost.</p><Link className="b" href={href(cur)}>Try again</Link></div>
            ) : null}
            {!res.error && total === 0 ? (
              <div className="state"><span className="ico"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg></span>
                <h3>{filters.length ? "No vendors match these filters" : "No vendors yet in your area"}</h3>
                <p>{filters.length ? "Try a different area, a lower minimum rating or fewer filters." : "We are adding vendors every week. Try a different area or check back soon."}</p>
                <div className="r" style={{ justifyContent: "center" }}>{filters.length ? <Link className="b" href="/vendors">Clear all filters</Link> : <Link className="b" href="/">Back to home</Link>}</div></div>
            ) : null}
            {rows.map((v) => {
              const r = rmap.get(v.id);
              const photo = photoUrl(v.photo_path);
              return (
                <div key={v.id} className="c r" style={{ gap: 16, flexWrap: "wrap" }}>
                  <span className="ph ph-card" aria-hidden="true" style={{ width: 96, flex: "none", ...(photo ? { backgroundImage: `url(${photo})`, backgroundSize: "cover", backgroundPosition: "center" } : {}) }}></span>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <span className="t t-ok">Verified</span>
                    <h3 style={{ margin: "8px 0 4px" }}><Link href={`/vendors/${v.id}`} style={{ textDecoration: "none" }}>{v.business_name}</Link></h3>
                    <p className="m" style={{ margin: 0 }}>
                      {r ? <><span style={{ display: "inline-flex", alignItems: "center", gap: 4, verticalAlign: "middle" }}><svg width="16" height="16" viewBox="0 0 24 24" fill="#B06A00" aria-hidden="true"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14 2 9.27l6.91-1.01z"></path></svg><span>{r.avg.toFixed(1)}</span><span className="sr-only"> rating</span></span> · {r.n} review{r.n === 1 ? "" : "s"}</> : "New vendor"}
                      {" · "}{[v.category_id ? catName.get(v.category_id) : null, (v.areas ?? []).slice(0, 2).join(", ") + ((v.areas ?? []).length > 2 ? ` +${(v.areas ?? []).length - 2}` : ""), v.city].filter(Boolean).join(" · ") || "Services"}{v.bio ? ` · ${v.bio.length > 70 ? v.bio.slice(0, 70).trimEnd() + "…" : v.bio}` : ""}
                    </p>
                  </div>
                  <div style={{ textAlign: "right" }}><b>From {naira(v.starting_price)}</b><br /><Link className="b p" href={`/vendors/${v.id}`} style={{ marginTop: 8 }}>View and book</Link></div>
                </div>
              );
            })}
            {pages > 1 ? (
              <nav aria-label="Pagination" className="r" style={{ justifyContent: "center", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
                {cur > 1 ? <Link href={href(cur - 1)} aria-label="Previous page" className="b" style={{ width: 44, padding: 0, borderRadius: 22 }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg></Link>
                  : <span className="pg-dis" aria-disabled="true" aria-label="Previous page (not available)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg></span>}
                {Array.from({ length: pages }, (_, i) => i + 1).slice(Math.max(0, cur - 3), cur + 2).map((n) => (
                  <Link key={n} href={href(n)} aria-label={`Page ${n}`} aria-current={n === cur ? "page" : undefined} className={n === cur ? "b" : "o"} style={{ width: 44, padding: 0, borderRadius: 22 }}>{n}</Link>
                ))}
                {cur < pages ? <Link href={href(cur + 1)} aria-label="Next page" className="b" style={{ width: 44, padding: 0, borderRadius: 22 }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg></Link> : null}
              </nav>
            ) : null}
          </div>
        </SearchControls>
      </div>
    </ProtoShell>
  );
}
