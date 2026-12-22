import Link from "next/link";
import { notFound } from "next/navigation";
import { BrowseShell } from "@/components/BrowseShell";
import { Avatar } from "@/components/Avatar";
import { Rating, TrustBadge, type Trust } from "@/components/TrustBadge";
import { createClient } from "@/lib/supabase/server";
import { getSession } from "@/lib/session";
import { OfferForm } from "./OfferForm";
import { DAYS, DAY_ORDER, hhmm, naira, warrantyText } from "@/lib/format";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function generateMetadata(props: PageProps<"/vendors/[id]">) {
  const { id } = await props.params;
  if (!UUID.test(id)) return { title: "Vendor · ServiTrust" };
  const supabase = await createClient();
  const { data } = await supabase.from("vendors").select("business_name").eq("id", id).maybeSingle();
  return { title: `${data?.business_name ?? "Vendor"} · ServiTrust` };
}

export default async function VendorProfile(props: PageProps<"/vendors/[id]">) {
  const { id } = await props.params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const session = await getSession();

  // Row security only lets anyone see vendors that are approved and not suspended.
  let vres = await supabase.from("vendors").select("id, business_name, bio, city, starting_price, category_id, photo_path").eq("id", id).maybeSingle();
  if (vres.error) vres = (await supabase.from("vendors").select("id, business_name, bio, city, starting_price, category_id").eq("id", id).maybeSingle()) as typeof vres;
  const v = vres.data as (NonNullable<typeof vres.data> & { photo_path?: string | null }) | null;
  if (!v) notFound();

  const [cat, svc, hrs, rev, trustRes, settingsRes] = await Promise.all([
    v.category_id ? supabase.from("categories").select("name").eq("id", v.category_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("vendor_services").select("id, name, starting_price, warranty_days, included").eq("vendor_id", id).order("starting_price"),
    supabase.from("vendor_hours").select("weekday, opens, closes").eq("vendor_id", id),
    supabase.from("reviews").select("id, rating, comment, vendor_reply, created_at").eq("vendor_id", id).order("created_at", { ascending: false }).limit(10),
    supabase.rpc("vendor_trust", { p_vendor: id }),
    supabase.from("settings").select("key, value"),
  ]);
  const setting = (k: string, d: number) => Number((settingsRes.data ?? []).find((r) => r.key === k)?.value) || d;
  const trust = (trustRes.data ?? null) as Trust;
  const hours = new Map((hrs.data ?? []).filter((h) => h.opens && h.closes).map((h) => [h.weekday, h]));
  const photo = v.photo_path ? supabase.storage.from("vendor-photos").getPublicUrl(v.photo_path).data.publicUrl : null;
  const measures: [string, number | null][] = [
    ["Reviews", trust?.avg_rating != null ? Math.round((trust.avg_rating / 5) * 100) : null],
    ["Jobs completed", trust?.completion_percent ?? null],
    ["Arrives on time", trust?.on_time_percent ?? null],
    ["Replies quickly", trust?.response_percent ?? null],
    ["Keeps agreed jobs", trust?.not_cancelled_percent ?? null],
  ];

  return (
    <BrowseShell>
      <p><Link href="/vendors">← All vendors</Link></p>
      <div className="st-card st-row" style={{ alignItems: "flex-start", gap: 20 }}>
        <Avatar url={photo} name={v.business_name} size={96} />
        <div className="st-stack" style={{ gap: 8, flex: 1, minWidth: 0 }}>
          <h1 className="st-title">{v.business_name}</h1>
          <p className="st-muted">{[cat.data?.name, v.city].filter(Boolean).join(" · ")}</p>
          <div className="st-row" style={{ flexWrap: "wrap" }}>
            <span className="st-tag ok">Verified by ServiTrust</span>
            <TrustBadge trust={trust} />
          </div>
          <Rating avg={trust?.avg_rating ?? null} count={trust?.review_count ?? 0} />
          {v.bio ? <p>{v.bio}</p> : null}
        </div>
      </div>

      <div className="st-card st-stack">
        <h2 className="st-h3">How this vendor is scored</h2>
        {trust?.score == null ? (
          <p className="st-muted">This vendor is new. A Trust Score appears after they finish a few paid jobs.</p>
        ) : null}
        <table className="st-table">
          <thead><tr><th scope="col">Measure</th><th scope="col">Result</th></tr></thead>
          <tbody>
            {measures.map(([name, val]) => (
              <tr key={name}><td>{name}</td><td>{val == null ? "Not enough jobs yet" : `${val}%`}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="st-card st-stack">
        <h2 className="st-h3">Services and prices</h2>
        {(svc.data ?? []).length === 0 ? <p className="st-muted">This vendor has not listed services yet.</p> : null}
        {(svc.data ?? []).map((s) => (
          <div key={s.id} className="st-stack" style={{ gap: 4, paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
            <div className="st-row" style={{ justifyContent: "space-between", alignItems: "baseline" }}>
              <b>{s.name}</b><b>{naira(s.starting_price)}</b>
            </div>
            <span className="st-muted">{warrantyText(s.warranty_days)}{s.included ? ` · Includes: ${s.included}` : ""}</span>
          </div>
        ))}
        <p className="st-muted">This is the vendor&apos;s top price for each service. You can offer from {setting("min_offer_percent", 50)}% of it up to that price. The vendor can accept, suggest one different price, or decline.</p>
      </div>

      <div className="st-card st-stack" id="offer">
        <h2 className="st-h3">Send an offer</h2>
        {(svc.data ?? []).length === 0 ? (
          <p className="st-muted">This vendor has not listed a service yet, so you cannot send an offer.</p>
        ) : !session ? (
          <>
            <p>Log in or create a free account to send an offer.</p>
            <div className="st-row">
              <Link href="/login" className="st-btn st-primary">Log in</Link>
              <Link href="/signup" className="st-btn st-outline">Sign up</Link>
            </div>
          </>
        ) : session.role !== "customer" ? (
          <p className="st-muted">Only customer accounts can send offers.</p>
        ) : (
          <OfferForm
            vendorId={id}
            services={(svc.data ?? []).map((s) => ({ name: s.name, price: s.starting_price }))}
            min={setting("min_offer", 500)} feePercent={setting("service_fee_percent", 10)} minPercent={setting("min_offer_percent", 50)}
          />
        )}
      </div>

      <div className="st-card st-stack">
        <h2 className="st-h3">Working hours</h2>
        <table className="st-table">
          <tbody>
            {DAY_ORDER.map((d) => {
              const h = hours.get(d);
              return <tr key={d}><td>{DAYS[d]}</td><td>{h ? `${hhmm(h.opens)} to ${hhmm(h.closes)}` : "Closed"}</td></tr>;
            })}
          </tbody>
        </table>
      </div>

      <div className="st-card st-stack">
        <h2 className="st-h3">Reviews</h2>
        {(rev.data ?? []).length === 0 ? <p className="st-muted">No reviews yet.</p> : null}
        {(rev.data ?? []).map((r) => (
          <div key={r.id} className="st-stack" style={{ gap: 4, paddingBottom: 12, borderBottom: "1px solid var(--line)" }}>
            <b>{r.rating} out of 5</b>
            {r.comment ? <p>{r.comment}</p> : null}
            {r.vendor_reply ? <p className="st-muted"><b>Vendor reply:</b> {r.vendor_reply}</p> : null}
            <span className="st-muted">{new Date(r.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "long", year: "numeric" })}</span>
          </div>
        ))}
      </div>
    </BrowseShell>
  );
}
