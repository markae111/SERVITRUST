import Link from "next/link";
import { redirect } from "next/navigation";
import { VendorShell } from "@/components/VendorShell";
import { getVendorState, requireRole, vendorIsLive } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { BOOKING_COLS, type Booking } from "@/lib/bookings";
import { custShort, vendAmount, vendStatus, type VGroup } from "@/lib/vendor";
import { nowMs, timeUi, whenUi } from "@/lib/customer";
import { naira } from "@/lib/format";

export const metadata = { title: "Bookings · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const bt = { display: "inline-flex", alignItems: "center", textDecoration: "none" } as const;
const TABS: [string, string][] = [["all", "All"], ["new", "New requests"], ["upcoming", "Upcoming"], ["completed", "Completed"], ["declined", "Declined"]];

export default async function VendorBookings(props: PageProps<"/vendor/bookings">) {
  const sp = await props.searchParams;
  const s = await requireRole("vendor");
  if (!vendorIsLive(await getVendorState())) redirect("/vendor/locked?p=Bookings");
  const supabase = await createClient();
  const { data } = await supabase.from("bookings").select(BOOKING_COLS).eq("vendor_id", s.id).order("scheduled_for", { ascending: false }).limit(300);
  const rows = (data ?? []) as Booking[];
  const ids = [...new Set(rows.map((b) => b.customer_id))];
  const { data: cn } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = new Map((cn ?? []).map((c) => [c.id as string, custShort(c.full_name as string)]));
  const now = nowMs();
  const view = one(sp.view) === "cal" ? "cal" : "list";
  const tab = TABS.some((t) => t[0] === one(sp.tab)) ? one(sp.tab) : "all";
  const st = rows.map((b) => ({ b, s: vendStatus(b, now) }));
  const count = (g: string) => st.filter((x) => g === "all" || x.s.group === (g as VGroup)).length;
  const shown = st.filter((x) => tab === "all" || x.s.group === tab);

  // Calendar for the current month in Lagos time, Monday first.
  const lagos = new Date(now + 3600000);
  const y = lagos.getUTCFullYear(), m = lagos.getUTCMonth();
  const first = new Date(Date.UTC(y, m, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const iso = (d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const { data: bl } = view === "cal" ? await supabase.from("vendor_blocked_dates").select("day").eq("vendor_id", s.id).gte("day", iso(1)).lte("day", iso(dim)) : { data: [] };
  const blocked = new Set((bl ?? []).map((r) => r.day as string));
  const byDay = new Map<string, typeof st>();
  for (const x of st) {
    if (["declined", "withdrawn", "expired", "refunded"].includes(x.b.status)) continue;
    const d = new Date(new Date(x.b.scheduled_for).getTime() + 3600000).toISOString().slice(0, 10);
    byDay.set(d, [...(byDay.get(d) ?? []), x]);
  }
  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
  return (
    <VendorShell active="bookings">
      <div className="r" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Bookings</h1>
        <div className="r" role="tablist" aria-label="View" style={{ gap: 8 }}>
          <Link className="tab" role="tab" aria-selected={view === "list"} href="/vendor/bookings">List</Link>
          <Link className="tab" role="tab" aria-selected={view === "cal"} href="/vendor/bookings?view=cal">Calendar</Link>
        </div>
      </div>
      {view === "list" ? (
        <div className="g">
          <div className="r" role="tablist" aria-label="Filter bookings" style={{ gap: 10, flexWrap: "wrap" }}>
            {TABS.map(([k, label]) => (
              <Link key={k} className="tab" role="tab" aria-selected={tab === k} href={k === "all" ? "/vendor/bookings" : `/vendor/bookings?tab=${k}`}>{label}<span className="nb" style={{ background: "var(--surface)", color: "var(--primary)" }}>{count(k)}</span></Link>
            ))}
          </div>
          <div className="c" style={{ padding: 0, overflowX: "auto" }}>
            <table className="tb"><thead><tr><th scope="col" style={{ paddingLeft: 20 }}>Booking</th><th scope="col">Customer</th><th scope="col">Service</th><th scope="col">Date and time</th><th scope="col">Amount</th><th scope="col">Status</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {shown.map(({ b, s: u }) => {
                  const amt = vendAmount(b);
                  return (
                    <tr key={b.id}>
                      <td data-label="Booking" style={{ paddingLeft: 20 }}><b>#{b.id}</b></td>
                      <td data-label="Customer">{name.get(b.customer_id) ?? "Customer"}</td>
                      <td data-label="Service">{b.service_name}</td>
                      <td data-label="Date and time">{whenUi(b.scheduled_for)}</td>
                      <td data-label="Amount">{amt == null ? "-" : naira(amt)}</td>
                      <td data-label="Status"><span className={`t ${u.cls}`}>{u.label}</span></td>
                      <td data-label="" style={{ whiteSpace: "nowrap" }}>
                        {u.group === "new" ? <><Link className="b p" href={`/vendor/messages?b=${b.id}`} style={bt}>Reply in chat</Link> <Link className="o" href={`/vendor/bookings/${b.id}?decline=1`} style={bt}>Decline</Link></> : <Link className="o" href={`/vendor/bookings/${b.id}`} style={bt}>View</Link>}
                      </td>
                    </tr>
                  );
                })}
              </tbody></table>
            {shown.length === 0 ? <div className="state" style={{ margin: 20 }}><span className="ico" /><h3>No bookings here yet</h3><p>When customers book you, requests appear under New requests and you will get a notification.</p></div> : null}
          </div>
        </div>
      ) : (
        <div className="c" style={{ display: "grid", gap: 12 }}>
          <div className="r" style={{ justifyContent: "space-between" }}><h2 className="h2" style={{ margin: 0 }}>{monthName}</h2><span className="m" style={{ fontSize: 13 }}>Tap a booking to open it. Blocked dates come from Availability.</span></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,minmax(0,1fr))", gap: 6 }}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="m" style={{ fontWeight: 700, textAlign: "center", padding: "6px 0" }}>{d}</div>)}
            {Array.from({ length: lead }, (_, i) => <div key={`l${i}`} />)}
            {Array.from({ length: dim }, (_, i) => {
              const d = i + 1;
              const items = byDay.get(iso(d)) ?? [];
              return (
                <div key={d} style={{ minHeight: 92, padding: 6, border: "1px solid var(--line)", borderRadius: 8, background: "var(--surface)" }}>
                  <b style={{ fontSize: 14 }}>{d}</b>
                  {items.map(({ b }) => <Link key={b.id} href={`/vendor/bookings/${b.id}`} className="t t-info" style={{ display: "block", marginTop: 4, textDecoration: "none", fontSize: 12, whiteSpace: "normal", lineHeight: 1.3 }}>{timeUi(b.scheduled_for)} {name.get(b.customer_id) ?? "Customer"}</Link>)}
                  {blocked.has(iso(d)) ? <span className="t t-no" style={{ display: "block", marginTop: 4, fontSize: 12 }}>Blocked</span> : null}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </VendorShell>
  );
}
