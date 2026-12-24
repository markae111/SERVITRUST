import { enabledGroups, type AreaGroup } from "@/lib/areas";
import { createClient } from "@/lib/supabase/server";

// The areas a vendor may choose: the groups the admin has switched on in Settings.
export async function loadAreaGroups(): Promise<AreaGroup[]> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from("settings").select("key, value").in("key", ["area_benin", "area_lagos"]);
    if (!data) return enabledGroups(null);
    return enabledGroups(Object.fromEntries(data.map((r) => [r.key as string, String(r.value)])));
  } catch {
    return enabledGroups(null);
  }
}
