import { menu, editDish, client, cloud } from "@/lib/store";
import { dietOf } from "@/lib/ordering";
import { HttpError, needRole, str } from "@/lib/dashboard/server";
import type { DCategory, DMenuItem } from "@/lib/dashboard/types";
import type { Handler } from "./index";

export const menuHandler: Handler = {
  sections: ["menu", "pos", "stock", "pnl"],
  async get(ctx) {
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

    let promotions: unknown[] = [];
    let ingredients: unknown[] = [];
    let recipes: unknown[] = [];
    if (ctx.admin) {
      try {
        const [p, ing, rec] = await Promise.all([
          ctx.admin.from("promotions").select("*").order("sort_order"),
          ctx.admin.from("ingredients").select("*").order("name"),
          ctx.admin.from("recipes").select("*"),
        ]);
        promotions = p.data ?? [];
        ingredients = ing.data ?? [];
        recipes = rec.data ?? [];
      } catch {
        // tables optional until 03_dashboard_schema.sql is run
      }
    }

    return { categories, items, ingredients, recipes, promotions };
  },
  actions: {
    async save(ctx, body) {
      needRole(ctx, "owner", "manager");
      const id = body.itemId ? Number(body.itemId) : null;
      const dishes = await menu();
      if (id) {
        const d = dishes.find((x) => x.id === id);
        if (!d) throw new HttpError(404, "Dish not found");
        const prices = { ...d.prices };
        if (body.price != null && Number(body.price) > 0) {
          const firstKey = Object.keys(prices)[0] ?? "Regular";
          prices[firstKey] = Math.round(Number(body.price));
        }
        await editDish({
          ...d,
          name: str(body.name, 120) || d.name,
          notes: body.description !== undefined ? str(body.description, 250) : d.notes,
          prices,
          available: body.isActive !== undefined ? body.isActive === "true" || body.isActive === true : d.available,
        });
      }
      return { ok: true };
    },
    async remove(ctx, body) {
      needRole(ctx, "owner", "manager");
      if (cloud) {
        await client().from("menu").delete().eq("id", Number(body.itemId ?? body.id));
      }
      return { ok: true };
    },
    async toggle_item(ctx, body) {
      needRole(ctx, "owner", "manager");
      const id = Number(body.id);
      const dishes = await menu();
      const d = dishes.find((x) => x.id === id);
      if (!d) throw new HttpError(404, "Dish not found");
      await editDish({
        ...d,
        available: Boolean(body.is_active ?? !d.available),
      });
      return { ok: true };
    },

    async update_item(ctx, body) {
      needRole(ctx, "owner", "manager");
      const id = Number(body.id);
      const dishes = await menu();
      const d = dishes.find((x) => x.id === id);
      if (!d) throw new HttpError(404, "Dish not found");
      const name = str(body.name, 120) || d.name;
      const notes =
        body.description !== undefined ? str(body.description, 250) : d.notes;
      const prices = { ...d.prices };
      if (typeof body.price_paise === "number" && body.price_paise > 0) {
        const firstKey = Object.keys(prices)[0] ?? "Regular";
        prices[firstKey] = Math.round(body.price_paise / 100);
      }
      await editDish({
        ...d,
        name,
        notes,
        prices,
        available:
          body.is_active !== undefined ? Boolean(body.is_active) : d.available,
      });
      return { ok: true };
    },

    async toggle_featured(ctx, body) {
      needRole(ctx, "owner", "manager");
      if (cloud) {
        await client()
          .from("menu")
          .update({ featured: Boolean(body.featured) })
          .eq("id", Number(body.id));
      }
      return { ok: true };
    },
  },
};
