export const naira = (n: number | null | undefined) =>
  n == null ? "Not set" : "₦" + n.toLocaleString("en-NG");

// 0 = Sunday ... 6 = Saturday (the same numbers as JavaScript and Postgres use).
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// The order people expect to see: Monday first.
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");

export function warrantyText(days: number) {
  if (!days) return "No warranty";
  if (days % 30 === 0 && days >= 30) return `${days / 30} month${days === 30 ? "" : "s"} warranty`;
  return `${days} day${days === 1 ? "" : "s"} warranty`;
}
