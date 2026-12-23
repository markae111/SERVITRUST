"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { sendRequest } from "@/app/customer/actions";
import { uploadBookingPhotos } from "@/lib/photos";

export type Svc = { name: string; price: number; duration: number | null; warranty: number; included: string[] };
export type Hours = Record<number, { opens: string; closes: string }>; // weekday 0..6

const LAGOS = "Africa/Lagos";
const pad = (n: number) => String(n).padStart(2, "0");
const naira = (n: number) => "₦" + Math.round(n).toLocaleString("en-NG");
const hm = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };

// The booking page from the UI: service, day and time, address, description, scope, offer and photos.
export function BookingForm({ vendorId, vendorName, hoursLine, services, hours, busy, today, userId, startAt, noticeHours, blocked, minPercent, savedAddresses, firstService }: {
  vendorId: string; vendorName: string; hoursLine: string; services: Svc[]; hours: Hours; busy: number[]; today: string; userId: string;
  startAt: number; noticeHours: number; blocked: string[]; minPercent: number; savedAddresses: { label: string; address: string }[]; firstService: number;
}) {
  const router = useRouter();
  const [si, setSi] = useState(firstService);
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [address, setAddress] = useState(savedAddresses[0]?.address ?? "");
  const [desc, setDesc] = useState("");
  const [offer, setOffer] = useState("");
  const [tried, setTried] = useState(false);
  const [busyNow, setBusyNow] = useState(false);
  const [serverErr, setServerErr] = useState<string | null>(null);
  const [fe, setFe] = useState<Record<string, string>>({});
  const svc = services[si];
  const scopeDefault = svc.included.length ? svc.included.slice(0, 2) : ["Complete the service as described", "Test the work before leaving"];
  const busySet = useMemo(() => new Set(busy), [busy]);
  const dur = svc.duration ?? 60;

  const days = useMemo(() => {
    const [y, m, d] = today.split("-").map(Number);
    return Array.from({ length: 14 }, (_, i) => {
      const dt = new Date(Date.UTC(y, m - 1, d + i, 12));
      const iso = `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
      return { iso, wd: dt.getUTCDay(), dow: new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(dt), num: dt.getUTCDate() };
    });
  }, [today]);
  const slotsFor = (iso: string, wd: number) => {
    const h = hours[wd];
    if (!h || blocked.includes(iso)) return [];
    const out: { t: string; ms: number; off: boolean }[] = [];
    for (let m = hm(h.opens); m + dur <= hm(h.closes); m += 60) {
      const t = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
      const ms = Date.parse(`${iso}T${t}:00+01:00`);
      out.push({ t, ms, off: ms < startAt || busySet.has(ms) });
    }
    return out;
  };
  const dayInfo = (d: (typeof days)[number]) => {
    if (blocked.includes(d.iso)) return { off: true, note: "Unavailable" };
    if (!hours[d.wd]) return { off: true, note: "Closed" };
    const free = slotsFor(d.iso, d.wd).some((s) => !s.off);
    return { off: !free, note: free ? "Open" : "Full" };
  };
  const curDay = days.find((d) => d.iso === day);
  const slots = curDay ? slotsFor(curDay.iso, curDay.wd) : [];
  const low = Math.ceil((svc.price * minPercent) / 100);
  const offerN = Number(offer.replace(/[^0-9]/g, "")) || 0;
  const dayLabel = curDay ? new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${curDay.iso}T12:00:00Z`)) : "";
  const when = day && time ? `${day}T${time}:00+01:00` : "";
  const whenText = day && time ? `${new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`)).replace(",", "")}, ${time}` : "Not chosen yet";
  const errs = {
    day: tried && !when ? "Choose a day and a start time." : fe.day,
    address: tried && address.trim().length < 5 ? "Enter the address where the work is needed." : fe.address,
    description: tried && desc.trim().length < 10 ? "Describe the problem in a few words so the vendor can judge your offer." : fe.description,
    offer: tried && !(offerN >= low && offerN <= svc.price) ? `Offer between ${naira(low)} and ${naira(svc.price)} for this service.` : fe.offer,
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setTried(true); setServerErr(null); setFe({});
    if (!when || address.trim().length < 5 || desc.trim().length < 10 || !(offerN >= low && offerN <= svc.price)) return;
    const fd = new FormData(e.currentTarget);
    const files = (fd.getAll("photos") as File[]).filter((f) => f && f.size > 0);
    fd.delete("photos");
    fd.set("vendor_id", vendorId); fd.set("service", svc.name); fd.set("when", when); fd.set("offer", String(offerN));
    setBusyNow(true);
    try {
      const res = await sendRequest(fd);
      if (!res.ok || !res.id) { setFe(res.fieldErrors ?? {}); setServerErr(res.error ?? null); setBusyNow(false); return; }
      const warn = await uploadBookingPhotos(userId, res.id, "request", files);
      router.push(`/customer/bookings/sent?b=${res.id}${warn ? "&photos=failed" : ""}`);
    } catch {
      setServerErr("We could not send your request. Check your internet connection and try again.");
      setBusyNow(false);
    }
  }
  const tabBtn = (on: boolean, off: boolean, extra: React.CSSProperties) => ({ className: "tab", role: "radio" as const, "aria-checked": on, "aria-selected": on, disabled: off, type: "button" as const, style: { opacity: off ? 0.45 : 1, ...extra } });
  return (
    <form onSubmit={submit} noValidate className="g" style={{ gridTemplateColumns: "minmax(0,1fr) 340px", alignItems: "start" }}>
      <div className="c g">
        <h2 className="h2" style={{ margin: 0 }}>Booking details</h2>
        {serverErr ? <div className="banner err" role="alert"><div><b>Request not sent</b>{serverErr}</div></div> : null}
        <label className="m">Service
          <select className="i" value={si} onChange={(e) => { setSi(Number(e.target.value)); setTime(""); }}>
            {services.map((s, i) => <option key={s.name} value={i}>{s.name}, {naira(s.price)}</option>)}
          </select>
          {fe.service ? <span className="field-err" role="alert">{fe.service}</span> : null}
        </label>
        <div className="g" style={{ gap: 8 }}>
          <div className="r" style={{ justifyContent: "space-between", flexWrap: "wrap" }}><b id="pick-day">Choose a day</b><span className="m" style={{ fontSize: 13 }}>{vendorName} works {hoursLine}. Needs at least {noticeHours} hours notice.</span></div>
          <div role="radiogroup" aria-labelledby="pick-day" className="r" style={{ gap: 8, flexWrap: "wrap" }}>
            {days.map((d) => { const inf = dayInfo(d); return (
              <button key={d.iso} {...tabBtn(day === d.iso, inf.off, { flexDirection: "column", gap: 0, minWidth: 70, padding: "6px 10px", minHeight: 60, borderRadius: 12 })} onClick={() => { setDay(d.iso); setTime(""); }}>
                <span style={{ fontSize: 12, fontWeight: 600 }}>{d.dow}</span><b style={{ fontSize: 18 }}>{d.num}</b><span style={{ fontSize: 11 }}>{inf.note}</span>
              </button>
            ); })}
          </div>
        </div>
        {curDay ? (
          <div className="g" style={{ gap: 8 }}>
            <b id="pick-time">Choose a start time on {dayLabel}</b>
            <div role="radiogroup" aria-labelledby="pick-time" className="r" style={{ gap: 8, flexWrap: "wrap" }}>
              {slots.map((s) => <button key={s.t} {...tabBtn(time === s.t, s.off, { minHeight: 40, padding: "0 14px" })} onClick={() => setTime(s.t)}>{s.t}{s.off ? <span className="sr-only"> (not available)</span> : null}</button>)}
            </div>
            <span className="m" style={{ fontSize: 13 }}>Greyed times are already booked.</span>
          </div>
        ) : null}
        {errs.day ? <p className="field-err" role="alert" style={{ margin: 0 }}>{errs.day}</p> : null}
        <label className="m">Service address
          <input className="i" name="address" placeholder="Street, area" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="street-address" list="saved-addr" aria-invalid={!!errs.address} />
          <datalist id="saved-addr">{savedAddresses.map((a) => <option key={a.label} value={a.address}>{a.label}</option>)}</datalist>
          {errs.address ? <span className="field-err" role="alert">{errs.address}</span> : null}
        </label>
        <label className="m">Describe the problem
          <textarea className="i" name="description" rows={4} placeholder="What is wrong, where it is and when it started. The vendor reads this before answering your offer." value={desc} onChange={(e) => setDesc(e.target.value)} aria-invalid={!!errs.description} />
          {errs.description ? <span className="field-err" role="alert">{errs.description}</span> : null}
        </label>
        <fieldset className="g" key={si} style={{ gap: 8, border: "1px solid var(--line)", borderRadius: 12, padding: "14px 16px", margin: 0 }}>
          <legend style={{ fontWeight: 700, padding: "0 6px" }}>What is included</legend>
          <p className="m" style={{ margin: 0, whiteSpace: "normal", fontSize: 13 }}>The vendor has listed what this service includes. Change an item only if you need to. The scope is locked once the vendor answers your offer, and it is used if there is a problem later.</p>
          {scopeDefault.map((x, i) => <label key={i} className="m"><span className="sr-only">Scope item {i + 1}</span><input className="i" name="scope" maxLength={200} defaultValue={x} /></label>)}
          <label className="m"><span className="sr-only">Scope item {scopeDefault.length + 1}</span><input className="i" name="scope" maxLength={200} placeholder="Add anything extra you need (optional)" /></label>
          <span className="m" style={{ fontSize: 13 }}>{svc.warranty ? `Warranty on this service: ${svc.warranty} days after you confirm the job. It starts by itself.` : "This service has no warranty."}</span>
        </fieldset>
        <label className="m">Your offer (&#8358;)
          <input className="i" inputMode="numeric" value={offer} onChange={(e) => setOffer(e.target.value)} placeholder="The price you are willing to pay" aria-invalid={!!errs.offer} />
          <span className="m" style={{ fontSize: 13 }}>You can offer from {naira(low)} up to {naira(svc.price)} for this service.</span>
          {errs.offer ? <span className="field-err" role="alert">{errs.offer}</span> : null}
        </label>
        <label className="m">Photos (optional, they help the vendor judge your offer)<input className="i" type="file" name="photos" accept="image/*" multiple /></label>
        <button className="b p" type="submit" disabled={busyNow}>{busyNow ? "Sending…" : "Send request"}</button>
      </div>
      <div className="c g">
        <h2 className="h2" style={{ margin: 0 }}>Summary</h2>
        <p className="m" style={{ margin: 0 }}>{vendorName}</p>
        <div className="r" style={{ justifyContent: "space-between", gap: 12 }}><span>{svc.name}</span></div>
        <div className="r" style={{ justifyContent: "space-between", gap: 12 }}><span>Your offer</span><b>{offerN ? naira(offerN) : "-"}</b></div>
        <div className="r" style={{ justifyContent: "space-between", gap: 12 }}><span className="m">Service fee (10%)</span><span className="m">{offerN ? naira(offerN * 0.1) : "-"}</span></div>
        <p className="m" style={{ margin: 0, borderTop: "1px solid var(--line)", paddingTop: 12 }}><b>You name the price.</b> The vendor can accept it, send one counter price or decline. You pay only after you agree. A 10% service fee is added at checkout.</p>
        <p className="m" style={{ margin: 0 }}><b>When:</b> {whenText}</p>
        <p className="m" style={{ margin: 0, fontSize: 13 }}>You are not charged until you accept a price. Free cancellation up to 24 hours before.</p>
      </div>
    </form>
  );
}
