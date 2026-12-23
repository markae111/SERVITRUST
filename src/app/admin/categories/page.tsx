import Link from "next/link";
import { AdminShell } from "@/components/AdminShell";
import { CategoryForm } from "@/components/admin/CategoryForm";
import { requireAdminCan } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { toggleCategory } from "../manage";

export const metadata = { title: "Categories · ServiTrust" };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function AdminCategories(props: PageProps<"/admin/categories">) {
  const sp = await props.searchParams;
  await requireAdminCan("categories");
  const supabase = await createClient();
  const [cats, vs] = await Promise.all([
    supabase.from("categories").select("id, name, active, icon_path, sort_order").order("sort_order").order("name"),
    supabase.from("vendors").select("category_id").eq("status", "approved").eq("suspended", false).limit(5000),
  ]);
  const count = new Map<number, number>();
  for (const v of vs.data ?? []) if (v.category_id != null) count.set(v.category_id as number, (count.get(v.category_id as number) ?? 0) + 1);
  const list = cats.data ?? [];
  const editing = list.find((c) => String(c.id) === one(sp.edit));
  const done = one(sp.done), err = one(sp.err);
  return (
    <AdminShell active="categories">
      <div className="r" style={{ justifyContent: "space-between" }}><h1 className="h2" style={{ margin: 0, fontSize: 28 }}>Categories</h1><a className="b" href="#new" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}>Add category</a></div>
      {done ? <div className="banner ok" role="status"><div><b>Done</b>{done}</div></div> : null}
      {err ? <div className="banner err" role="alert"><div><b>Not saved</b>{err}</div></div> : null}
      <div className="c">
        <table className="tb"><thead><tr><th>Category</th><th>Vendors</th><th>Visible</th><th></th></tr></thead>
          <tbody>{list.map((c) => (
            <tr key={c.id as number}>
              <td data-label="Category">{c.icon_path ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={supabase.storage.from("category-icons").getPublicUrl(c.icon_path as string).data.publicUrl} alt="" style={{ width: 20, height: 20, verticalAlign: "middle", marginRight: 8, objectFit: "contain" }} />
              ) : null}{c.name as string}</td>
              <td data-label="Vendors">{count.get(c.id as number) ?? 0}</td>
              <td data-label="Visible">{c.active ? "Yes" : "No"}</td>
              <td data-label="">
                <Link className="o" href={`/admin/categories?edit=${c.id}`} style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", marginRight: 6 }}>Edit</Link>
                <form action={toggleCategory} style={{ display: "inline" }}><input type="hidden" name="id" value={c.id as number} /><input type="hidden" name="name" value={c.name as string} /><input type="hidden" name="show" value={c.active ? "no" : "yes"} />
                  <button className="o" type="submit">{c.active ? "Hide" : "Show"}</button></form>
              </td>
            </tr>
          ))}</tbody></table>
      </div>
      <div className="c g" id="new"><h2 className="h2">New category</h2><CategoryForm id={null} name="" active /></div>
      {editing ? <CategoryForm key={editing.id as number} id={editing.id as number} name={editing.name as string} active={!!editing.active} modal /> : null}
    </AdminShell>
  );
}
