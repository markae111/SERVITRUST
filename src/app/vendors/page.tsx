import Link from "next/link";
import { BrowseShell } from "@/components/BrowseShell";
import { Avatar } from "@/components/Avatar";
import { Rating, TrustBadge, type Trust } from "@/components/TrustBadge";
import { createClient } from "@/lib/supabase/server";
import { naira } from "@/lib/format";

export const metadata = { title: "Find vendors · ServiTrust" };

const PAGE = 24;
// Keep user text safe inside a PostgREST filter.
const clean = (v: string | string[] | undefined, max = 60) =>
  (Array.isArray(v) ? v[0] : v ?? "").replace(/[%,()*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

type Row = { id: string; business_name: string; bio: string | null; city: string | null; starting_price: number | null; category_id: number | null; photo_path?: string | null };

export default async function FindVendors(props: PageProps<"/vendors">) {
  const sp = await props.searchParams;
  const q = clean(sp.q);
  const city = clean(sp.city);
  const category = Number(clean(sp.category, 6)) || 0;
  const maxPrice = Number(clean(sp.max, 9).replace(/\D/g, "")) || 0;
  const sort = clean(sp.sort, 10) === "price" ? "price" : "trust";

  const supabase = await createClient();
  const { data: cats } = await supabase.from("categories").select("id, name").eq("active", true).order("name");
  const catName = new Map((cats ?? []).map((c) => [c.id, c.name]));

  // A search word matches the business name or the name of one of its services.
  let serviceVendorIds: string[] = [];
  if (q) {
    const { data: sv } = await supabase.from("vendor_services").select("vendor_id").ilike("name", `%${q}%`).limit(200);
    serviceVendorIds = [...new Set((sv ?? []).map((r) => r.vendor_id))];
  }

  const build = (cols: string) => {
    let query = supabase.from("vendors").select(cols).eq("status", "approved").eq("suspended", false);
    if (q) query = query.or(`business_name.ilike.%${q}%${serviceVendorIds.length ? `,id.in.(${serviceVendorIds.join(",")})` : ""}`);
    if (city) query = query.ilike("city", `%${city}%`);
    if (category) query = query.eq("category_id", category);
    if (maxPrice) query = query.lte("starting_price", maxPrice);
    return query.order("business_name").limit(PAGE);
  };
  let res = await build("id, business_name, bio, city, starting_price, category_id, photo_path");
  // Still works if the display-picture column has not been added to the database yet.
  if (res.error) res = await build("id, business_name, bio, city, starting_price, category_id");
  const vendors = (res.data ?? []) as unknown as Row[];

  const trusts = await Promise.all(
    vendors.map(async (v) => {
      const { data } = await supabase.rpc("vendor_trust", { p_vendor: v.id });
      return (data ?? null) as Trust;
    }),
  );
  const list = vendors.map((v, i) => ({ v, t: trusts[i] }));
  if (sort === "price") list.sort((a, b) => (a.v.starting_price ?? Infinity) - (b.v.starting_price ?? Infinity));
  else list.sort((a, b) => (b.t?.score ?? -1) - (a.t?.score ?? -1) || (b.t?.avg_rating ?? 0) - (a.t?.avg_rating ?? 0));

  const photoUrl = (p?: string | null) => (p ? supabase.storage.from("vendor-photos").getPublicUrl(p).data.publicUrl : null);
  const filtered = !!(q || city || category || maxPrice);

  return (
    <BrowseShell>
      <h1 className="st-title">Find a vendor</h1>
      <form method="get" className="st-card st-stack" role="search">
        <div className="st-grid2">
          <label className="st-field" htmlFor="s-q">What do you need?
            <input id="s-q" name="q" defaultValue={q} className="st-input" placeholder="Plumbing, tap repair, hair braiding…" />
          </label>
          <label className="st-field" htmlFor="s-city">City
            <input id="s-city" name="city" defaultValue={city} className="st-input" placeholder="Benin City" />
          </label>
          <label className="st-field" htmlFor="s-cat">Category
            <select id="s-cat" name="category" defaultValue={category || ""} className="st-input">
              <option value="">All categories</option>
              {(cats ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label className="st-field" htmlFor="s-max">Highest starting price (₦)
            <input id="s-max" name="max" inputMode="numeric" defaultValue={maxPrice || ""} className="st-input" placeholder="20000" />
          </label>
          <label className="st-field" htmlFor="s-sort">Sort by
            <select id="s-sort" name="sort" defaultValue={sort} className="st-input">
              <option value="trust">Highest Trust Score</option>
              <option value="price">Lowest price</option>
            </select>
          </label>
        </div>
        <div className="st-row">
          <button type="submit" className="st-btn st-primary">Search</button>
          {filtered ? <Link href="/vendors" className="st-btn st-outline">Clear filters</Link> : null}
        </div>
      </form>

      {res.error ? <div className="st-banner err" role="alert"><b>Search failed</b>Check your internet connection and try again.</div> : null}
      <p className="st-muted" role="status">{list.length === 0 ? "" : `${list.length} vendor${list.length === 1 ? "" : "s"} found. Only verified vendors are shown.`}</p>

      {list.length === 0 && !res.error ? (
        <div className="st-banner info" role="status">
          <b>{filtered ? "No vendors match your search" : "No verified vendors yet"}</b>
          {filtered ? "Try a different word, a wider price or another city." : "Check back soon. Vendors appear here after ServiTrust has verified them."}
        </div>
      ) : null}

      <div className="st-stack">
        {list.map(({ v, t }) => (
          <Link key={v.id} href={`/vendors/${v.id}`} className="st-card" style={{ display: "flex", gap: 16, alignItems: "flex-start", textDecoration: "none", color: "inherit" }}>
            <Avatar url={photoUrl(v.photo_path)} name={v.business_name} size={64} />
            <div className="st-stack" style={{ gap: 6, flex: 1, minWidth: 0 }}>
              <h2 className="st-h3">{v.business_name}</h2>
              <p className="st-muted">{[v.category_id ? catName.get(v.category_id) : null, v.city].filter(Boolean).join(" · ")}</p>
              <div className="st-row" style={{ flexWrap: "wrap" }}>
                <TrustBadge trust={t} />
                <Rating avg={t?.avg_rating ?? null} count={t?.review_count ?? 0} />
              </div>
              <p><b>From {naira(v.starting_price)}</b></p>
            </div>
          </Link>
        ))}
      </div>
    </BrowseShell>
  );
}
