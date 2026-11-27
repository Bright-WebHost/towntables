import { orders as loadOrders, menu as loadMenu } from "@/lib/store";
import { getSettings, HttpError, str } from "@/lib/dashboard/server";
import type { Handler } from "./index";

export const aiHandler: Handler = {
  sections: ["ai"],
  async get(ctx) {
    const settings = await getSettings(ctx);
    return {
      configured: Boolean(settings.ai_webhook_url),
      restaurantName: ctx.branch.name,
    };
  },
  actions: {
    async ask(ctx, body) {
      const prompt = str(body.prompt, 1000);
      if (!prompt) throw new HttpError(400, "Ask a question first");
      const settings = await getSettings(ctx);
      if (!settings.ai_webhook_url) {
        const [orders, dishes] = await Promise.all([loadOrders(), loadMenu()]);
        const todayRevenue = orders
          .filter((o) => o.created_at.slice(0, 10) === new Date().toISOString().slice(0, 10))
          .reduce((s, o) => s + o.total, 0);
        return {
          reply: `Town Tables snapshot: ${orders.length} total orders, ₹${todayRevenue} revenue today, ${dishes.filter((d) => d.available).length} active dishes. Connect an n8n AI webhook in Settings to enable conversational AI.`,
        };
      }
      const res = await fetch(settings.ai_webhook_url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, restaurant: ctx.branch.name }),
      });
      const data = await res.json().catch(() => ({}));
      return { reply: data.reply ?? data.output ?? "No response from AI." };
    },
  },
};
