// Shared by server pages and client forms (must not live in a "use client" file).
export const DURATIONS: [number, string][] = [[30, "30 min"], [60, "1 hr"], [120, "2 hrs"], [180, "3 hrs"], [240, "Half day"], [480, "Full day"]];
export const durLabel = (m: number | null) => (m == null ? "Not set" : (DURATIONS.find((d) => d[0] === m)?.[1] ?? `${m} min`));
