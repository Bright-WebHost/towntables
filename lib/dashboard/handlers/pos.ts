import { randomUUID } from "node:crypto";
import { menu, submit } from "@/lib/store";
import { dietOf } from "@/lib/ordering";
import { emitOrderEvent, HttpError, str, type Ctx } from "@/lib/dashboard/server";
import type { DCategory, DMenuItem } from "@/lib/dashboard/types";
import type { Handler } from "./index";

export const posHandler: Handler = {
  sections: ["pos", "orders", "tables"],
  async get(ctx, params) {
    const lookup = str(params.get("lookup"), 60);
    if (lookup) {
      if (!ctx.admin) return { hits: [] };
      try {
        const { data } = await ctx.admin
          .from("customers")
          .select("*")
          .or(`phone.ilike.%${lookup}%,name.ilike.%${lookup}%`)
          .limit(10);
        return { hits: data ?? [] };
      } catch {
        return { hits: [] };
      }
    }

    const dishes = await menu();
    const catNames = [...new Set(dishes.map((d) => d.category))];
    const categories: DCategory[] = catNames.map((name, i) => ({
      id: name,
      name,
      sort_order: i,
      is_active: true,
      image_url: null,
    }));
    const items: DMenuItem[] = dishes.map((d, i) => {
      const minPrice = Math.min(...Object.values(d.prices));
      return {
        id: String(d.id),
        category_id: d.category,
        name: d.name,
        description: d.notes || null,
        price_paise: Math.round(minPrice * 100),
        image_url: `/menu-images/dishes/${d.id}.webp`,
        is_veg: dietOf(d.category, d.name) === "Veg",
        is_active: d.available,
        sort_order: i,
        featured: false,
        track_stock: false,
        stock_qty: 0,
        low_stock_threshold: null,
        par_level: null,
        stock_updated_at: null,
        stock_updated_by: null,
        prices: d.prices,
      };
    });
    const popularIds = items.slice(0, 8).map((i) => i.id);
    return { categories, items, popularIds, program: null };
  },
  actions: {
    async create(ctx, body) {
      const rawItems = Array.isArray(body.items) ? body.items : [];
      if (!rawItems.length) throw new HttpError(400, "Add at least one item");
      const orderType = str(body.orderType, 20) || "pickup";
      const tableId = str(body.tableId, 64);
      const customerName = str(body.customerName, 100) || "Walk-in Guest";
      const customerPhone = str(body.customerPhone, 20) || "0000000000";
      const notes = str(body.notes, 400);

      const dishes = await menu();
      const lines = rawItems.map(
        (entry: {
          itemId: string | number;
          quantity: number;
          portion?: string;
          note?: string;
        }) => {
          const d = dishes.find((x) => String(x.id) === String(entry.itemId));
          if (!d) throw new HttpError(400, "Dish not found");
          const portion =
            entry.portion && d.prices[entry.portion]
              ? entry.portion
              : Object.keys(d.prices)[0];
          return {
            dish: d.id,
            portion,
            qty: Math.max(1, Number(entry.quantity || 1)),
            quotedPrice: d.prices[portion],
            note: entry.note,
          };
        },
      );

      const id = randomUUID();
      const mode =
        orderType === "dine-in"
          ? "table"
          : orderType === "delivery"
            ? "delivery"
            : "pickup";

      await submit(id, tableId, lines, {
        mode,
        name: customerName,
        phone: customerPhone,
        address: str(body.deliveryAddress, 400),
        pincode: str(body.deliveryPincode, 10),
        instructions: notes,
      });

      await emitOrderEvent(ctx, id, "order_created", { source: "pos" });
      return { ok: true, id, orderId: id };
    },
  },
};
