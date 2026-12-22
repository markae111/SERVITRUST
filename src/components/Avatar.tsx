import { createClient } from "@/lib/supabase/server";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

// The public web address of a vendor's display picture, or null if they have none.
export async function vendorPhotoUrl(path: string | null | undefined) {
  if (!path) return null;
  const supabase = await createClient();
  return supabase.storage.from("vendor-photos").getPublicUrl(path).data.publicUrl;
}

// A round picture, or the initials when there is no picture.
export function Avatar({ url, name, size = 40 }: { url?: string | null; name: string; size?: number }) {
  const box: React.CSSProperties = { width: size, height: size, minWidth: size, borderRadius: "50%", overflow: "hidden", display: "grid", placeItems: "center", background: "var(--sand-100)", color: "var(--ink-700)", fontWeight: 700, fontSize: Math.round(size * 0.38) };
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={`${name} display picture`} style={{ ...box, objectFit: "cover" }} />
  ) : (
    <span style={box} aria-hidden="true">{initials(name)}</span>
  );
}
