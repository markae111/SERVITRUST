import { getSession } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ProtoNav } from "./ProtoNav";
import { ProtoFooter } from "./ProtoFooter";

// The frame for every public page: the prototype's top bar and footer around the page.
export async function ProtoShell({ children }: { children: React.ReactNode }) {
  const s = await getSession();
  const who = s && !s.suspended ? { role: s.role, fullName: s.fullName } : null;
  let unread = 0;
  if (who?.role === "customer" && s) {
    const supabase = await createClient();
    const r = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", s.id).eq("read", false);
    unread = r.count ?? 0;
  }
  return (
    <div className="dc">
      <ProtoNav who={who} unread={unread} />
      {children}
      <ProtoFooter />
    </div>
  );
}
