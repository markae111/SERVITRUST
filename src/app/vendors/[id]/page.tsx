import Link from "next/link";
import { notFound } from "next/navigation";
import "../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { initials } from "@/components/Avatar";
import type { Trust } from "@/components/TrustBadge";
import { createClient } from "@/lib/supabase/server";
import { getSession, customersOnly } from "@/lib/session";
import { Gallery } from "./Gallery";
import { TrustCard } from "./TrustCard";
const durText = (m?: number | null) => (m ? (m % 60 === 0 ? `${m / 60} hr${m === 60 ? "" : "s"}` : m < 60 ? `${m} min` : `${(m / 60).toFixed(1)} hrs`) : "Not set");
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
  await customersOnly();
  const { id } = await props.params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const session = await getSession();

  // Row security only lets anyone see vendors that are approved and not suspended.
  const base = "id, business_name, bio, city, starting_price, category_id, created_at";
  let vres = await supabase.from("vendors").select(`${base}, photo_path, state, areas, call_out_fee, extra_hour_rate`).eq("id", id).maybeSingle();
  if (vres.error) vres = (await supabase.from("vendors").select(base).eq("id", id).maybeSingle()) as typeof vres;
  const v = vres.data as (NonNullable<typeof vres.data> & { photo_path?: string | null; areas?: string[] | null; call_out_fee?: number | null; extra_hour_rate?: number | null }) | null;
  if (!v) notFound();

  const [cat, svc, hrs, rev, trustRes, settingsRes, galRes] = await Promise.all([
    v.category_id ? supabase.from("categories").select("name").eq("id", v.category_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("vendor_services").select("id, name, starting_price, warranty_days, included, duration_minutes").eq("vendor_id", id).order("starting_price").then((r) => r.error ? supabase.from("vendor_services").select("id, name, starting_price, warranty_days, included").eq("vendor_id", id).order("starting_price") : r),
    supabase.from("vendor_hours").select("weekday, opens, closes").eq("vendor_id", id),
    supabase.from("reviews").select("id, rating, comment, vendor_reply, created_at").eq("vendor_id", id).order("created_at", { ascending: false }).limit(10),
    supabase.rpc("vendor_trust", { p_vendor: id }),
    supabase.from("settings").select("key, value"),
    supabase.from("vendor_gallery").select("id, path, caption").eq("vendor_id", id).order("sort_order").order("created_at"),
  ]);
  const gallery = (galRes.data ?? []).map((g) => ({ id: g.id as string, caption: (g.caption as string | null) || "Finished work", url: supabase.storage.from("vendor-photos").getPublicUrl(g.path as string).data.publicUrl }));
  const setting = (k: string, d: number) => Number((settingsRes.data ?? []).find((r) => r.key === k)?.value) || d;
  const trust = (trustRes.data ?? null) as Trust;
  const hours = new Map((hrs.data ?? []).filter((h) => h.opens && h.closes).map((h) => [h.weekday, h]));

  const since = v.created_at ? new Date(v.created_at).getFullYear() : null;
  const hoursLine = (() => {
    const open = DAY_ORDER.filter((d) => hours.has(d));
    if (!open.length) return null;
    const first = hours.get(open[0])!;
    const same = open.every((d) => hours.get(d)!.opens === first.opens && hours.get(d)!.closes === first.closes);
    const ab = (d: number) => DAYS[d].slice(0, 3);
    const run = open.length === 7 ? "Daily" : open.length > 1 && open.every((d, i) => i === 0 || DAY_ORDER.indexOf(d) === DAY_ORDER.indexOf(open[i - 1]) + 1) ? `${ab(open[0])} to ${ab(open[open.length - 1])}` : open.map(ab).join(", ");
    return same ? `${run}, ${hhmm(first.opens)} to ${hhmm(first.closes)}` : null;
  })();
  const photo = v.photo_path ? supabase.storage.from("vendor-photos").getPublicUrl(v.photo_path).data.publicUrl : null;
  const measures: [string, number | null][] = [
    ["Reviews", trust?.avg_rating != null ? Math.round((trust.avg_rating / 5) * 100) : null],
    ["Jobs completed", trust?.completion_percent ?? null],
    ["Arrives on time", trust?.on_time_percent ?? null],
    ["Replies quickly", trust?.response_percent ?? null],
    ["Keeps agreed jobs", trust?.not_cancelled_percent ?? null],
  ];

  const stars = (n: number, size = 16) => (
    <span role="img" aria-label={`Rated ${n} out of 5`} style={{ display: "inline-flex", gap: 2, verticalAlign: "middle" }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none" }}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill={i <= n ? "#B06A00" : "none"} stroke="#C98700" strokeWidth="1.6" strokeLinejoin="round"></polygon></svg>
      ))}
    </span>
  );
  const services = svc.data ?? [];
  const link = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;
  return (
    <ProtoShell>
      <div className="w">
        <Link className="backlink" href="/vendors"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5"></path><path d="M12 19l-7-7 7-7"></path></svg>Back</Link>
        <div className="g" style={{ gridTemplateColumns: "1fr 340px", alignItems: "start" }}>
          <div className="g">
            <div className="c r">
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo} alt={`${v.business_name} display picture`} style={{ width: 110, height: 110, borderRadius: 55, objectFit: "cover" }} />
              ) : (
                <div aria-hidden="true" style={{ width: 110, height: 110, borderRadius: 55, background: "var(--on-dark)", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 34, color: "var(--primary-500)" }}>{initials(v.business_name)}</div>
              )}
              <div>
                <span className="t t-ok">Verified vendor</span>
                <h1 className="h2" style={{ margin: "8px 0 4px", fontSize: 28 }}>{v.business_name}</h1>
                <p className="m" style={{ margin: 0 }}>
                  {trust?.avg_rating != null ? <><span style={{ display: "inline-flex", alignItems: "center", gap: 4, verticalAlign: "middle" }}><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" style={{ flex: "none" }}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="#B06A00" stroke="#C98700" strokeWidth="1.6" strokeLinejoin="round"></polygon></svg><span>{trust.avg_rating.toFixed(1)}</span><span className="sr-only"> rating</span></span> · {trust.review_count} review{trust.review_count === 1 ? "" : "s"}</> : "No reviews yet"}
                  {[v.areas?.length ? `Serves ${v.areas.join(", ")}` : null, v.city].filter(Boolean).length ? ` · ${[v.areas?.length ? `Serves ${v.areas.join(", ")}` : null, v.city].filter(Boolean).join(", ")}` : ""}{since ? ` · Member since ${since}` : ""}
                </p>
              </div>
            </div>
            {session ? <TrustCard trust={trust} measures={measures} /> : null}
            {v.bio ? <div className="c"><h2 className="h2">About</h2><p className="m" style={{ margin: 0 }}>{v.bio}</p></div> : null}
            <div className="c g" style={{ gap: 12 }}>
              <h2 className="h2" style={{ margin: 0 }}>Services and prices</h2>
              {services.length === 0 ? <p className="m" style={{ margin: 0 }}>This vendor has not listed services yet.</p> : (
                <table className="tb"><thead><tr><th scope="col">Service</th><th scope="col">Duration</th><th scope="col">Warranty</th><th scope="col">Price</th></tr></thead>
                  <tbody>{services.map((s) => (
                    <tr key={s.id}><td data-label="Service">{s.name}{s.included ? <><br /><span className="m" style={{ fontSize: 13 }}>Includes: {s.included}</span></> : null}</td><td data-label="Duration">{durText((s as { duration_minutes?: number | null }).duration_minutes)}</td><td data-label="Warranty">{warrantyText(s.warranty_days)}</td><td data-label="Price"><b>Up to {naira(s.starting_price)}</b></td></tr>
                  ))}</tbody></table>
              )}
              <details className="f"><summary>How pricing works</summary>
                <ul className="m" style={{ margin: "8px 0 0", paddingLeft: 20, display: "grid", gap: 6 }}>
                  <li>The price shown is the vendor&apos;s top price for that service.</li>
                  <li>You can offer from {setting("min_offer_percent", 50)}% of it up to the full price.</li>
                  <li>The vendor can accept, suggest one different price, or decline.</li>
                  {v.call_out_fee != null ? <li>A call-out fee of {naira(v.call_out_fee)} applies. Further away, the vendor agrees any extra with you first.</li> : null}
                  {v.extra_hour_rate != null ? <li>Extra time is charged at {naira(v.extra_hour_rate)} per hour, only if you agree.</li> : null}
                  <li>You only pay once you agree. ServiTrust adds a {setting("service_fee_percent", 10)}% service fee at checkout.</li>
                  <li><b>Warranty</b> is the number of days after the job when you can report a problem with the work. The vendor sets it for each service.</li>
                </ul>
              </details>
            </div>
            <Gallery photos={gallery} />
          </div>
          <div className="g" style={{ alignContent: "start", position: "sticky", top: 96 }}>
            {services.length === 0 ? (
              <div className="c g"><h2 className="h2" style={{ margin: 0 }}>Booking</h2><p className="m" style={{ margin: 0 }}>This vendor has not listed a service yet, so you cannot send an offer.</p></div>
            ) : !session ? (
              <div className="c g" id="offer"><h2 className="h2" style={{ margin: 0 }}>Log in to book</h2><p className="m" style={{ margin: 0 }}>Browsing is free. You need an account to book, pay or leave a review.</p><Link className="b p" href="/login" style={link}>Log in</Link><Link className="o" href="/signup" style={link}>Create a free account</Link>{hoursLine ? <p className="m" style={{ margin: 0 }}>{hoursLine}</p> : null}</div>
            ) : session.role !== "customer" ? (
              <div className="c g"><h2 className="h2" style={{ margin: 0 }}>Booking</h2><p className="m" style={{ margin: 0 }}>Only customer accounts can send offers.</p></div>
            ) : (
              <form className="c g" id="offer" action="/customer/bookings/new" method="get"><h2 className="h2" style={{ margin: 0 }}>Book this vendor</h2>
                <input type="hidden" name="v" value={id} />
                <label className="m">Service<select className="i" name="s">{services.map((s) => <option key={s.name} value={s.name}>{s.name}, {naira(s.starting_price)}</option>)}</select></label>
                <button className="b p" type="submit" style={link}>Book now</button>
                <p className="m" style={{ margin: 0, fontSize: 13 }}>You choose a day and time and name your price. You pay only after the vendor agrees.</p>
                {hoursLine ? <p className="m" style={{ margin: 0 }}>{hoursLine}</p> : null}
              </form>
            )}
            {!hoursLine ? (
            <div className="c g" style={{ gap: 8 }}>
              <h2 className="h2" style={{ margin: 0 }}>Working hours</h2>
              <table className="tb"><tbody>{DAY_ORDER.map((d) => { const h = hours.get(d); return <tr key={d}><td>{DAYS[d]}</td><td>{h ? `${hhmm(h.opens)} to ${hhmm(h.closes)}` : "Closed"}</td></tr>; })}</tbody></table>
            </div>
            ) : null}
            <div className="c">
              <h2 className="h2">Reviews</h2>
              {(rev.data ?? []).length === 0 ? <p className="m" style={{ margin: 0 }}>No reviews yet.</p> : null}
              {(rev.data ?? []).map((r) => (
                <div key={r.id} style={{ marginBottom: 12 }}>
                  <p style={{ margin: 0 }}><b>{new Date(r.created_at).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}</b> {stars(r.rating)}</p>
                  {r.comment ? <p className="m" style={{ margin: 0 }}>{r.comment}</p> : null}
                  {r.vendor_reply ? <p className="m" style={{ margin: "4px 0 0" }}><b>Vendor reply:</b> {r.vendor_reply}</p> : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </ProtoShell>
  );
}
