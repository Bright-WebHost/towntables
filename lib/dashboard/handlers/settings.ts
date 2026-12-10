import { getRules, setRules } from "@/lib/delivery-settings";
import { menu } from "@/lib/store";
import { clearBranchCache, getSettings, HttpError, needRole, str } from "@/lib/dashboard/server";
import { SETTING_KEYS, type SettingKey } from "@/lib/dashboard/settings";
import type { Handler } from "./index";

export const settingsHandler: Handler = {
  sections: ["settings"],
  async get(ctx) {
    const [settings, rules, dishes] = await Promise.all([
      getSettings(ctx),
      getRules(),
      menu(),
    ]);
    const categories = [...new Set(dishes.map((d) => d.category))].map(
      (name) => ({ id: name, name, image_url: null }),
    );
    const pincodes = rules.pincodes.map((pincode) => ({
      pincode,
      area: null,
    }));

    let staff: unknown[] = [];
    let promotions: unknown[] = [];
    if (ctx.admin) {
      try {
        const [st, pr] = await Promise.all([
          ctx.admin
            .from("staff")
            .select("id, name, email, role, is_active"),
          ctx.admin.from("promotions").select("*").order("sort_order"),
        ]);
        staff = (st.data ?? []).map((r) => ({
          user_id: r.id,
          name: r.name,
          email: r.email,
          role: r.role,
          branch_id: null,
          is_active: r.is_active ?? true,
        }));
        promotions = pr.data ?? [];
      } catch {
        // ignore
      }
    }
    return {
      branch: ctx.branch,
      settings,
      me: ctx.staff.userId,
      pincodes,
      staff,
      categories,
      promotions,
    };
  },
  actions: {
    async save(ctx, body) {
      needRole(ctx, "owner");
      const updates = (body.settings ?? {}) as Record<string, string>;
      if (updates.day_close_time !== undefined) {
        const v = String(updates.day_close_time).trim();
        if (!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v) || v > "12:00") {
          throw new HttpError(400, "Business day end must be between 00:00 and 12:00, like 03:00");
        }
        updates.day_close_time = v;
      }

      const pincodesRaw = updates.pincodes ?? (await getSettings(ctx)).pincodes;
      const pincodes = Array.from(
        new Set(
          String(pincodesRaw)
            .split(/[,\s]+/)
            .map((s) => s.trim())
            .filter((s) => /^\d{6}$/.test(s)),
        ),
      );
      const allPincodes =
        updates.deliver_all_pincodes !== undefined
          ? String(updates.deliver_all_pincodes) === "true"
          : Boolean((await getRules()).allPincodes);
      const fee = Math.max(0, Math.round(Number(updates.delivery_fee ?? 35)));
      const minimum = Math.max(0, Math.round(Number(updates.min_order ?? 150)));
      const freeEnabled = String(updates.free_delivery_enabled) === "true";
      const freeAt = freeEnabled
        ? Math.max(0, Math.round(Number(updates.free_delivery_above ?? 499)))
        : null;
      await setRules({ pincodes, allPincodes, fee, minimum, freeAt });
      clearBranchCache();

      if (ctx.admin) {
        try {
          const rows = Object.entries(updates)
            .filter(([k]) => SETTING_KEYS.includes(k as SettingKey))
            .map(([key, value]) => ({
              key,
              value: str(value, 1000),
              updated_at: new Date().toISOString(),
            }));
          if (rows.length) {
            const { error } = await ctx.admin
              .from("restaurant_settings")
              .upsert(rows, { onConflict: "key" });
            if (error) throw new HttpError(500, error.message);
          }
        } catch (err) {
          if (err instanceof HttpError) throw err;
        }
      }
      return { ok: true };
    },
    async addPincode(ctx, body) {
      needRole(ctx, "owner");
      const pin = str(body.pincode, 10);
      if (!/^\d{6}$/.test(pin)) throw new HttpError(400, "Enter a 6-digit pincode");
      const rules = await getRules();
      const pincodes = Array.from(new Set([...rules.pincodes, pin]));
      await setRules({ ...rules, pincodes });
      return { ok: true };
    },
    async removePincode(ctx, body) {
      needRole(ctx, "owner");
      const pin = str(body.pincode, 10);
      const rules = await getRules();
      await setRules({ ...rules, pincodes: rules.pincodes.filter((p) => p !== pin) });
      return { ok: true };
    },
    async shiftReportNow() {
      return { ok: true };
    },
    async staffRole(ctx, body) {
      needRole(ctx, "owner");
      if (ctx.admin) await ctx.admin.from("staff").update({ role: str(body.role, 20) }).eq("id", str(body.userId, 64));
      return { ok: true };
    },
    async staffActive(ctx, body) {
      needRole(ctx, "owner");
      if (ctx.admin) await ctx.admin.from("staff").update({ is_active: Boolean(body.active) }).eq("id", str(body.userId, 64));
      return { ok: true };
    },
    async removeStaff(ctx, body) {
      needRole(ctx, "owner");
      if (ctx.admin) await ctx.admin.from("staff").delete().eq("id", str(body.userId, 64));
      return { ok: true };
    },
  },
};
