// Areas and landmarks vendors can pick, grouped as in the Find services filter.
export const AREAS: [string, [string, string][]][] = [["Near UNIBEN", [["Ugbowo", "Ugbowo (UNIBEN main campus, UBTH)"], ["Ekosodin", "Ekosodin (student area)"], ["Uselu", "Uselu (Uselu Market)"], ["Aduwawa", "Aduwawa"]]], ["Benin City centre", [["Ring Road", "Ring Road"], ["Sapele Road", "Sapele Road"], ["Akpakpava Road", "Akpakpava Road"], ["New Benin Market", "New Benin Market"], ["Oba's Palace and Igun Street", "Oba's Palace and Igun Street"], ["GRA", "GRA"], ["Airport Road", "Airport Road"]]], ["Other Benin areas", [["Ikpoba Hill", "Ikpoba Hill"], ["Ugbor", "Ugbor"], ["Ogida", "Ogida"], ["Oluku", "Oluku"], ["Evbuotubu", "Evbuotubu"]]], ["Benin City LGAs", [["Benin", "All Benin City"], ["Egor", "Egor"], ["Oredo", "Oredo"], ["Ikpoba-Okha", "Ikpoba-Okha"], ["Ovia North-East", "Ovia North-East"], ["Uhunmwonde", "Uhunmwonde"], ["Orhionmwon", "Orhionmwon"]]], ["Lagos", [["Ikeja", "Ikeja"], ["Eti-Osa", "Eti-Osa"], ["Lagos Mainland", "Lagos Mainland"], ["Surulere", "Surulere"], ["Alimosho", "Alimosho"]]]];
export const AREA_KEYS = AREAS.flatMap(([, o]) => o.map(([k]) => k));

export type AreaGroup = [string, [string, string][]];
// Which admin setting switches each group of areas on or off, and which city and state it belongs to.
const GROUP_INFO: Record<string, { setting: string; city: string; state: "edo" | "lagos" }> = {
  "Near UNIBEN": { setting: "area_benin", city: "Benin City", state: "edo" },
  "Benin City centre": { setting: "area_benin", city: "Benin City", state: "edo" },
  "Other Benin areas": { setting: "area_benin", city: "Benin City", state: "edo" },
  "Benin City LGAs": { setting: "area_benin", city: "Benin City", state: "edo" },
  "Lagos": { setting: "area_lagos", city: "Lagos", state: "lagos" },
};
export const AREA_LABEL: Record<string, string> = Object.fromEntries(AREAS.flatMap(([, o]) => o.map(([k, l]) => [k, l])));
// Short name for showing an area on a card or profile ("Ugbowo", not "Ugbowo (UNIBEN main campus, UBTH)").
export const areaName = (k: string) => k;

// The groups the admin has switched on in Settings (all of them when the settings are unknown).
export function enabledGroups(settings: Record<string, string> | null): AreaGroup[] {
  return AREAS.filter(([g]) => {
    const info = GROUP_INFO[g];
    return !info || !settings || settings[info.setting] !== "false";
  });
}
const groupOf = (key: string) => AREAS.find(([, o]) => o.some(([k]) => k === key))?.[0] ?? "";
// City and state worked out from the first area picked.
export function placeFor(keys: string[]): { city: string; state: "edo" | "lagos" | null } {
  const info = GROUP_INFO[groupOf(keys[0] ?? "")];
  return info ? { city: info.city, state: info.state } : { city: "", state: null };
}
