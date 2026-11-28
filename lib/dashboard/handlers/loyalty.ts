import { HttpError, int, needRole, str } from "@/lib/dashboard/server";
import type { Handler } from "./index";

export const loyaltyHandler: Handler = {
  sections: ["loyalty"],
  async get(ctx) {
    if (!ctx.admin) return { program: null, accounts: [], transactions: [] };
    try {
      const [p, a, l] = await Promise.all([
        ctx.admin.from("loyalty_programs").select("*").limit(1).maybeSingle(),
        ctx.admin
          .from("loyalty_accounts")
          .select("*, customer:customers(name, phone)")
          .order("points_balance", { ascending: false })
          .limit(100),
        ctx.admin
          .from("loyalty_ledger")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100),
      ]);
      return {
        program: p.data ?? null,
        accounts: a.data ?? [],
        transactions: l.data ?? [],
      };
    } catch {
      return { program: null, accounts: [], transactions: [] };
    }
  },
  actions: {
    async saveProgram(ctx, body) {
      return loyaltyHandler.actions!.save_program(ctx, body);
    },
    async saveTiers() {
      return { ok: true };
    },
    async save_program(ctx, body) {
      needRole(ctx, "owner", "manager");
      if (!ctx.admin)
        throw new HttpError(400, "Connect Supabase to configure loyalty.");
      const payload = {
        name: str(body.name, 80) || "Town Tables Rewards",
        currency_name: str(body.currency_name, 30) || "points",
        is_active: Boolean(body.is_active),
        points_per_100_rupees: int(body.points_per_100_rupees, 5),
        paise_per_point: int(body.paise_per_point, 100),
        max_redeem_pct_per_order: int(body.max_redeem_pct_per_order, 25),
        min_order_paise: int(body.min_order_paise, 10000),
        updated_at: new Date().toISOString(),
      };
      const { data: existing } = await ctx.admin
        .from("loyalty_programs")
        .select("id")
        .limit(1)
        .maybeSingle();
      if (existing?.id) {
        await ctx.admin
          .from("loyalty_programs")
          .update(payload)
          .eq("id", existing.id);
      } else {
        await ctx.admin.from("loyalty_programs").insert(payload);
      }
      return { ok: true };
    },
  },
};
