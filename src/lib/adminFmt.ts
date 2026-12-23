const L = "Africa/Lagos";
export const dmy = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: L }).format(new Date(iso)) : "");
export const monthYear = (iso: string | null | undefined) => (iso ? new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: L }).format(new Date(iso)) : "");
export const dmyTime = (iso: string | null | undefined) => (iso ? `${dmy(iso)}, ${new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: L }).format(new Date(iso))}` : "");
export function rel(iso: string | null | undefined, nowMs: number) {
  if (!iso) return "";
  const h = Math.floor((nowMs - Date.parse(iso)) / 3600000);
  if (h < 1) return "Just now"; if (h < 24) return "Today"; if (h < 48) return "Yesterday"; return `${Math.floor(h / 24)} days ago`;
}
export const tagFor = (s: string) => ({ Active: "t-ok", Verified: "t-ok", Suspended: "t-no", Rejected: "t-no", "Pending verification": "t-warn", Draft: "t-info" } as Record<string, string>)[s] ?? "t-info";
