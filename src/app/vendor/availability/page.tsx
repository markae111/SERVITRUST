import { VendorShell } from "@/components/VendorShell";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import { nowMs } from "@/lib/customer";
import { DAYS, DAY_ORDER, hhmm } from "@/lib/format";
import { hoursText } from "@/lib/vendor";
import { blockDate, saveAvailUi, unblockDate } from "./ui";
import { FormMemory } from "@/components/FormMemory";

export const metadata = { title: "Availability · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const fmtDay = (iso: string) => new Intl.DateTimeFormat("en-GB", { month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T12:00:00Z`)).replace(/^(\d+) (\w+)$/, "$2 $1");

export default async function Availability(props: PageProps<"/vendor/availability">) {
  const sp = await props.searchParams;
  const s = await requireRole("vendor");
  const supabase = await createClient();
  const today = new Date(nowMs() + 3600000).toISOString().slice(0, 10);
  const [hr, bl, vn] = await Promise.all([
    supabase.from("vendor_hours").select("weekday, opens, closes").eq("vendor_id", s.id),
    supabase.from("vendor_blocked_dates").select("id, day, reason").eq("vendor_id", s.id).gte("day", today).order("day"),
    supabase.from("vendors").select("min_notice_hours").eq("id", s.id).maybeSingle(),
  ]);
  const hours = new Map((hr.data ?? []).map((h) => [h.weekday as number, h]));
  const notice = (vn.data?.min_notice_hours as number | undefined) ?? 2;
  const done = one(sp.done), err = one(sp.err);
  const sentence = hoursText((hr.data ?? []) as { weekday: number; opens: string | null; closes: string | null }[]);
  return (
    <VendorShell active="availability">
      <h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Availability</h1>
      {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Not saved</b>{err}</div></div> : null}
      <form id="avail" action={saveAvailUi} />
      <div className="c"><h2 className="h2">Weekly hours</h2>
        <div className="av-list">
          {DAY_ORDER.map((d) => {
            const h = hours.get(d);
            return (
              <div key={d} className="av-row">
                <b className="av-day">{DAYS[d]}</b>
                <label className="av-f"><span className="av-lab">Opens</span><input form="avail" className="i" type="time" name={`opens_${d}`} defaultValue={h ? hhmm(h.opens as string) : ""} aria-label={`${DAYS[d]} open`} /></label>
                <label className="av-f"><span className="av-lab">Closes</span><input form="avail" className="i" type="time" name={`closes_${d}`} defaultValue={h ? hhmm(h.closes as string) : ""} aria-label={`${DAYS[d]} close`} /></label>
                <label className="av-closed"><input form="avail" type="checkbox" name={`closed_${d}`} defaultChecked={!h} aria-label={`${DAYS[d]} closed`} />Closed</label>
              </div>
            );
          })}
        </div>
      </div>
      <div className="g" style={{ gridTemplateColumns: "1fr 1fr", alignItems: "start" }}>
        <form action={blockDate} className="c g"><FormMemory id="block" /><h2 className="h2" style={{ margin: 0 }}>Blocked dates</h2>
          <label className="m">Date<input className="i" type="date" name="day" min={today} /></label>
          <label className="m">Reason (optional)<input className="i" name="reason" maxLength={80} placeholder="Example: Public holiday" /></label>
          <button className="o" type="submit">Block date</button></form>
        <div className="c g"><h2 className="h2" style={{ margin: 0 }}>Booking rules</h2>
          <label className="m">Minimum notice<select form="avail" className="i" name="notice" defaultValue={String(notice)}><option value="2">2 hours</option><option value="24">24 hours</option></select></label>
          <button form="avail" className="b p" type="submit">Save</button></div>
      </div>
      <div className="g" style={{ gridTemplateColumns: "1fr 1fr", alignItems: "start" }}>
        <div className="c"><h2 className="h2">Upcoming blocked dates</h2>
          {(bl.data ?? []).length ? (
            <table className="tb"><tbody><tr><th>Date</th><th>Reason</th><th></th></tr>
              {(bl.data ?? []).map((b) => <tr key={b.id as string}><td>{fmtDay(b.day as string)}</td><td>{(b.reason as string) || "-"}</td><td><form action={unblockDate}><input type="hidden" name="id" value={b.id as string} /><button className="o" type="submit">Unblock</button></form></td></tr>)}
            </tbody></table>
          ) : <p className="m" style={{ margin: 0 }}>No blocked dates. Customers can book you on any day you are open.</p>}
        </div>
        <div className="c"><h2 className="h2">What customers see</h2><p className="m" style={{ margin: 0 }}>{sentence}. Closed on blocked dates. Bookings need at least {notice} hours notice.</p></div>
      </div>
    </VendorShell>
  );
}
