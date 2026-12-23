/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { Session } from "@/lib/session";
import { loadCats, picFor, greeting, startsIn, fmtDate, fmtTime, fmtShort, openTag } from "@/lib/home";
import { ProtoNav } from "./ProtoNav";
import { ProtoFooter } from "./ProtoFooter";
import { HomeSearch } from "./HomeSearch";

type Vend = { id: string; business_name: string; category_id: number | null };

// The signed-in customer's home page, built from the prototype's markup.
export async function CustomerHome({ session }: { session: Session }) {
  const supabase = await createClient();
  const cats = await loadCats(supabase);
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  const first = session.fullName.split(" ")[0] || "there";

  const nowIso = new Date().toISOString();
  const [unread, nextQ, doneQ] = await Promise.all([
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", session.id).eq("read", false),
    supabase.from("bookings").select("id, vendor_id, service_name, scheduled_for, status").eq("customer_id", session.id)
      .in("status", ["paid", "agreed"]).gte("scheduled_for", nowIso).order("scheduled_for", { ascending: true }).limit(1),
    supabase.from("bookings").select("vendor_id, scheduled_for").eq("customer_id", session.id)
      .in("status", ["released", "complete"]).order("scheduled_for", { ascending: false }).limit(30),
  ]);
  const next = nextQ.data?.[0] ?? null;

  // Vendors this customer has finished a job with, newest first, one card each.
  const seen = new Set<string>();
  const again: { vendor_id: string; last: string }[] = [];
  for (const b of doneQ.data ?? []) {
    if (seen.has(b.vendor_id)) continue;
    seen.add(b.vendor_id);
    again.push({ vendor_id: b.vendor_id, last: b.scheduled_for });
    if (again.length === 3) break;
  }
  const ids = [...new Set([...again.map((a) => a.vendor_id), ...(next ? [next.vendor_id] : [])])];
  const vendors = ids.length ? ((await supabase.from("vendors").select("id, business_name, category_id").in("id", ids)).data ?? []) as Vend[] : [];
  const vmap = new Map(vendors.map((v) => [v.id, v]));
  const hours = ids.length ? ((await supabase.from("vendor_hours").select("vendor_id, weekday").in("vendor_id", ids)).data ?? []) : [];
  const days = (id: string) => hours.filter((h) => h.vendor_id === id).map((h) => h.weekday as number);
  const rates = await Promise.all(again.map(async (a) => (await supabase.rpc("vendor_trust", { p_vendor: a.vendor_id })).data as { avg_rating: number | null } | null));

  // Picked for you: the services with the most verified vendors.
  const { data: vcats } = await supabase.from("vendors").select("category_id").eq("status", "approved").eq("suspended", false).not("category_id", "is", null).limit(500);
  const count = new Map<number, number>();
  for (const v of vcats ?? []) count.set(v.category_id as number, (count.get(v.category_id as number) ?? 0) + 1);
  const picks = cats.filter((c) => count.has(c.id)).sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0)).slice(0, 4);

  const nv = next ? vmap.get(next.vendor_id) : null;
  const quick = again.map((a) => vmap.get(a.vendor_id)).filter((v): v is Vend => !!v).map((v) => ({ name: v.category_id ? catName.get(v.category_id) ?? v.business_name : v.business_name, href: `/vendors/${v.id}` }));
  const quickUnique = quick.filter((q, i) => quick.findIndex((x) => x.name === q.name) === i);
  const lead = next && nv
    ? `Your booking with ${nv.business_name} is ${startsIn(next.scheduled_for) === "Today" ? "today" : startsIn(next.scheduled_for) === "Tomorrow" ? "tomorrow" : "in " + startsIn(next.scheduled_for)}. Need anything else sorted?`
    : "Find a verified vendor, send your offer and pay securely.";

  return (
    <div className="dc">
      <ProtoNav who={{ role: "customer", fullName: session.fullName }} unread={unread.count ?? 0} />
      <section className="lh-hero"><div className="w lh-grid"><div>
        <span className="lh-chip"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"></path><circle cx="12" cy="10" r="2.5"></circle></svg> Benin City, Edo State</span>
        <h1 className="lh-h1">{greeting()},<br /><span className="lh-name">{first}</span> 👋</h1>
        <p className="lh-lead">{lead}</p>
        <HomeSearch cats={cats} quick={quickUnique} />
      </div>
      <div className="c lh-next"><div className="lh-ph" style={{ height: "150px" }}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={picFor(nv?.category_id ? catName.get(nv.category_id) ?? "" : "")} alt="" /><span className="lh-tag lh-lt">Next booking</span>{next ? <span className="lh-tag lh-ok lh-r"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="m8 12.5 2.5 2.5L16 9.5"></path></svg> {next.status === "paid" ? "Confirmed" : "Awaiting payment"}</span> : null}</div>
        <div style={{ padding: "22px 26px 26px" }}>
          {next && nv ? (
            <>
              <b style={{ fontSize: "22px" }}>{nv.business_name}</b><div className="m">{next.service_name}</div>
              <div className="lh-facts"><div><span>Date</span><b>{fmtDate(next.scheduled_for)}</b></div><div><span>Time</span><b>{fmtTime(next.scheduled_for)}</b></div><div className="lh-hi"><span>Starts in</span><b>{startsIn(next.scheduled_for)}</b></div></div>
              <Link className="b" href={`/customer/bookings/${next.id}`} style={{ display: "flex", justifyContent: "center", textDecoration: "none" }}>View booking</Link>
            </>
          ) : (
            <>
              <b style={{ fontSize: "22px" }}>No upcoming booking</b><div className="m">Your next paid booking will show here.</div>
              <div className="lh-facts"><div><span>Date</span><b>None</b></div><div><span>Time</span><b>None</b></div><div className="lh-hi"><span>Starts in</span><b>None</b></div></div>
              <Link className="b" href="/vendors" style={{ display: "flex", justifyContent: "center", textDecoration: "none" }}>Find a service</Link>
            </>
          )}
        </div></div>
      </div></section>
      <div className="w lh-sec"><h2 className="h2" style={{ margin: "0" }}>Book again</h2><p className="m" style={{ margin: "2px 0 20px" }}>Vendors you&apos;ve used and rated well</p>
        {again.length ? (
          <div className="g lh-g3">
            {again.map((a, n) => {
              const v = vmap.get(a.vendor_id);
              if (!v) return null;
              const cat = v.category_id ? catName.get(v.category_id) ?? "" : "";
              const tag = openTag(days(v.id));
              const r = rates[n]?.avg_rating;
              return (
                <div key={v.id} className="c lh-v"><div className="lh-ph">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={picFor(cat)} alt="" />{tag ? <span className="lh-tag lh-ok">{tag}</span> : null}</div>
                  <div className="lh-vb"><div className="r" style={{ justifyContent: "space-between", alignItems: "center" }}><b style={{ fontSize: "18px" }}>{v.business_name}</b>{r ? <span className="lh-rate"><svg width="14" height="14" viewBox="0 0 24 24" fill="#B77A0A" aria-hidden="true"><path d="M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z"></path></svg>{r.toFixed(1)}</span> : null}</div>
                    <div className="m" style={{ margin: "4px 0 16px", fontSize: "14px" }}>{cat ? `${cat} · ` : ""}last booked {fmtShort(a.last)}</div>
                    <Link className="b p" href={`/vendors/${v.id}`} style={{ display: "flex", justifyContent: "center", textDecoration: "none" }}>Rebook</Link></div></div>
              );
            })}
          </div>
        ) : (
          <div className="c" style={{ padding: 24 }}><b>Nothing to rebook yet</b><p className="m" style={{ margin: "4px 0 16px" }}>Vendors you finish a job with will show up here.</p><Link className="b" href="/vendors" style={{ display: "inline-flex", textDecoration: "none" }}>Find a service</Link></div>
        )}
      </div>
      {picks.length ? (
        <div className="w lh-sec" style={{ paddingBottom: "24px", marginTop: "48px" }}><h2 className="h2" style={{ margin: "0" }}>Picked for you</h2><p className="m" style={{ margin: "2px 0 20px" }}>Services with the most verified vendors</p>
          <div className="g lh-g4">
            {picks.map((c) => (
              <Link key={c.id} data-cat={c.name} className="lh-pick" href={`/vendors?category=${c.id}`}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={picFor(c.name)} alt="" /><span className="lh-tag lh-lt">{count.get(c.id)} verified vendor{count.get(c.id) === 1 ? "" : "s"}</span><div className="lh-pk"><b>{c.name}</b><span className="lh-go"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"></path></svg></span></div></Link>
            ))}
          </div>
        </div>
      ) : null}
      <ProtoFooter />
    </div>
  );
}
