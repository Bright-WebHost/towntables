import { orders as loadRawOrders } from "@/lib/store";
import { HttpError, needRole, optStr, str } from "@/lib/dashboard/server";
import type { DCustomer } from "@/lib/dashboard/types";
import type { Handler } from "./index";

export const contactsHandler: Handler = {
  sections: ["contacts", "blast"],
  async get(ctx, params) {
    const map = new Map<string, DCustomer>();
    if (ctx.admin) {
      try {
        const { data } = await ctx.admin
          .from("customers")
          .select("*")
          .order("last_order_at", { ascending: false });
        for (const c of data ?? []) {
          map.set(c.phone, {
            id: c.id,
            phone: c.phone,
            name: c.name,
            created_at: c.created_at,
            opted_out: Boolean(c.opted_out),
            source: c.source ?? "web",
            total_orders: c.total_orders ?? 0,
            last_order_at: c.last_order_at ?? null,
            points_balance: 0,
            lifetime_points: 0,
            tier: null,
          });
        }
      } catch {
        // fallback to extracting from orders
      }
    }

    const raw = await loadRawOrders();
    for (const o of raw) {
      const phone = o.checkout?.phone;
      if (!phone || map.has(phone)) continue;
      map.set(phone, {
        id: phone,
        phone,
        name: o.checkout?.name ?? "Guest",
        created_at: o.created_at,
        opted_out: false,
        source: "web",
        total_orders: raw.filter((x) => x.checkout?.phone === phone).length,
        last_order_at: o.created_at,
        points_balance: 0,
        lifetime_points: 0,
        tier: null,
      });
    }

    const all = Array.from(map.values());
    const q = str(params.get("q"), 80).toLowerCase();
    const filtered = q
      ? all.filter(
          (c) =>
            (c.name ?? "").toLowerCase().includes(q) || c.phone.includes(q),
        )
      : all;
    const page = Math.max(1, Number(params.get("page") ?? 1));
    const size = Math.max(1, Number(params.get("size") ?? 100));

    return {
      customers: filtered.slice((page - 1) * size, page * size),
      matching: filtered.length,
      total: all.length,
      optedOut: all.filter((c) => c.opted_out).length,
      page,
      size,
    };
  },
  actions: {
    async setName(ctx, body) {
      needRole(ctx, "owner");
      if (!ctx.admin) throw new HttpError(400, "Supabase required");
      const phone = str(body.phone, 20);
      const name = optStr(body.name, 100);
      if (!phone) throw new HttpError(400, "Phone number required");
      await ctx.admin.from("customers").upsert({ phone, name, source: "manual" }, { onConflict: "phone" });
      return { ok: true };
    },
    async toggle_opt_out(ctx, body) {
      needRole(ctx, "owner");
      if (!ctx.admin) throw new HttpError(400, "Supabase required");
      await ctx.admin
        .from("customers")
        .update({ opted_out: Boolean(body.opted_out) })
        .eq("id", str(body.id, 64));
      return { ok: true };
    },
    async add(ctx, body) {
      needRole(ctx, "owner");
      if (!ctx.admin) throw new HttpError(400, "Supabase required");
      const phone = str(body.phone, 20);
      const name = optStr(body.name, 100);
      if (!phone) throw new HttpError(400, "Phone number required");
      await ctx.admin
        .from("customers")
        .upsert({ phone, name, source: "manual" }, { onConflict: "phone" });
      return { ok: true };
    },
  },
};
