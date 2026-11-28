import { orders as loadOrders, menu as loadMenu, tables as loadTables } from "@/lib/store";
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
      const prompt = str(body.question ?? body.prompt, 1000);
      if (!prompt) throw new HttpError(400, "Ask a question first");
      const settings = await getSettings(ctx);

      if (settings.ai_webhook_url) {
        const res = await fetch(settings.ai_webhook_url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            question: prompt,
            prompt,
            history: body.history ?? [],
            restaurant: ctx.branch.name,
          }),
        });
        const data = await res.json().catch(() => ({}));
        return {
          reply: data.reply ?? data.output ?? "No response from AI.",
          proposals: Array.isArray(data.proposals) ? data.proposals : [],
        };
      }

      // Built-in live data summary when n8n AI webhook isn't connected yet
      const [orders, dishes, tables] = await Promise.all([
        loadOrders(),
        loadMenu(),
        loadTables(),
      ]);
      const todayKey = new Date().toISOString().slice(0, 10);
      const todayOrders = orders.filter((o) => o.created_at.slice(0, 10) === todayKey);
      const todayRevenue = todayOrders.reduce((s, o) => s + (o.total || 0), 0);
      const pendingCount = orders.filter((o) => o.status === "New" || o.status === "pending").length;
      const activeDishes = dishes.filter((d) => d.available).length;
      const soldOut = dishes.filter((d) => !d.available).map((d) => d.name);

      const q = prompt.toLowerCase();
      let reply = `Town Tables live snapshot: ${todayOrders.length} orders today (₹${todayRevenue} revenue), ${pendingCount} pending, ${tables.length} dining tables configured, ${activeDishes}/${dishes.length} dishes available.`;
      if (/sales|revenue|today/.test(q)) {
        reply = `Today's sales: ₹${todayRevenue} across ${todayOrders.length} orders (${pendingCount} pending).`;
      } else if (/stock|sold out|low/.test(q)) {
        reply = soldOut.length
          ? `Sold out items (${soldOut.length}): ${soldOut.slice(0, 10).join(", ")}.`
          : `All ${dishes.length} menu items are currently marked available.`;
      } else if (/table|open/.test(q)) {
        const openTableOrders = orders.filter(
          (o) => o.checkout?.mode === "table" && o.status !== "Served" && o.status !== "delivered" && o.status !== "cancelled",
        );
        reply = `${tables.length} dining tables configured; ${openTableOrders.length} active table order(s) right now.`;
      }

      return {
        reply: `${reply}\n\n(Connect the "Town Tables | Dashboard AI" n8n webhook in Settings for full OpenAI responses and action proposals.)`,
        proposals: [],
      };
    },

    async execute() {
      throw new HttpError(
        400,
        "Connect the Town Tables | Dashboard AI n8n webhook in Settings to execute AI actions.",
      );
    },
  },
};
