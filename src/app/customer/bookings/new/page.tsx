import { nowMs } from "@/lib/customer";
import { notFound } from "next/navigation";
import "../../../prototype.css";
import { ProtoShell } from "@/components/proto/ProtoShell";
import { FlowSteps } from "@/components/cust/FlowSteps";
import { BookingForm, type Hours, type Svc } from "@/components/cust/BookingForm";
import { requireRole } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { DAYS, DAY_ORDER, hhmm } from "@/lib/format";

export const metadata = { title: "Book a service · ServiTrust" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function NewBooking(props: PageProps<"/customer/bookings/new">) {
  const sp = await props.searchParams;
  const s = await requireRole("customer");
  const vid = one(sp.v);
  if (!UUID.test(vid)) notFound();
  const supabase = await createClient();
  const { data: v } = await supabase.from("vendors").select("id, business_name").eq("id", vid).maybeSingle();
  if (!v) notFound();
  const lagosNow = new Date(nowMs() + 60 * 60 * 1000);
  const today = lagosNow.toISOString().slice(0, 10);
  const to = new Date(Date.parse(`${today}T00:00:00+01:00`) + 15 * 86400000).toISOString();
  const [svc, hrs, busy, st, addr, vr, bd] = await Promise.all([
    supabase.from("vendor_services").select("name, starting_price, warranty_days, included, duration_minutes").eq("vendor_id", vid).order("starting_price"),
    supabase.from("vendor_hours").select("weekday, opens, closes").eq("vendor_id", vid),
    supabase.rpc("vendor_busy_slots", { p_vendor: vid, p_from: new Date().toISOString(), p_to: to }),
    supabase.from("settings").select("key, value"),
    supabase.from("saved_addresses").select("label, address").eq("user_id", s.id).order("created_at"),
    supabase.from("vendors").select("min_notice_hours").eq("id", vid).maybeSingle(),
    supabase.rpc("vendor_blocked_days", { p_vendor: vid, p_from: today, p_to: to.slice(0, 10) }),
  ]);
  const notice = (vr.data as { min_notice_hours?: number } | null)?.min_notice_hours === 24 ? 24 : 2;
  const blocked = ((bd.data ?? []) as string[]).map((d) => String(d).slice(0, 10));
  const svcRes = svc.error ? await supabase.from("vendor_services").select("name, starting_price, warranty_days, included").eq("vendor_id", vid).order("starting_price") : svc;
  const services: Svc[] = (svcRes.data ?? []).map((x) => ({
    name: x.name as string, price: x.starting_price as number, warranty: (x.warranty_days as number) ?? 0,
    duration: ((x as { duration_minutes?: number | null }).duration_minutes ?? null),
    included: ((x.included as string | null) ?? "").split(/\r?\n|;/).map((l) => l.trim()).filter(Boolean),
  }));
  if (!services.length) notFound();
  const hours: Hours = {};
  for (const h of hrs.data ?? []) if (h.opens && h.closes) hours[h.weekday as number] = { opens: hhmm(h.opens as string), closes: hhmm(h.closes as string) };
  const open = DAY_ORDER.filter((d) => hours[d]);
  const first = hours[open[0]];
  const same = open.length > 0 && open.every((d) => hours[d].opens === first.opens && hours[d].closes === first.closes);
  const ab = (d: number) => DAYS[d].slice(0, 3);
  const hoursLine = !open.length ? "no hours listed" : same ? `${open.length === 7 ? "daily" : open.length > 1 && open.every((d, i) => i === 0 || DAY_ORDER.indexOf(d) === DAY_ORDER.indexOf(open[i - 1]) + 1) ? `${ab(open[0])} to ${ab(open[open.length - 1])}` : open.map(ab).join(", ")}, ${first.opens} to ${first.closes}` : "on the days shown below";
  const minPercent = Number((st.data ?? []).find((r) => r.key === "min_offer_percent")?.value) || 50;
  const idx = services.findIndex((x) => x.name === one(sp.s));
  return (
    <ProtoShell>
      <div className="w">
        <FlowSteps now={0} back={{ href: `/vendors/${vid}`, label: "Back to vendor profile" }} />
        <BookingForm vendorId={vid} vendorName={v.business_name as string} hoursLine={hoursLine} services={services} hours={hours} busy={((busy.data ?? []) as string[]).map((t) => Date.parse(t))}
          today={today} userId={s.id} startAt={nowMs() + notice * 3600000} noticeHours={notice} blocked={blocked} minPercent={minPercent} savedAddresses={(addr.data ?? []) as { label: string; address: string }[]} firstService={idx >= 0 ? idx : 0} />
      </div>
    </ProtoShell>
  );
}
