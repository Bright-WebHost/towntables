import { tables as loadTables, addTable, orders as loadOrders } from "@/lib/store";
import { HttpError, str, type Ctx } from "@/lib/dashboard/server";
import { ticketToDOrder } from "./orders";
import type { Ticket } from "@/lib/types";
import type { DSession, DTable } from "@/lib/dashboard/types";
import type { Handler } from "./index";

export const tablesHandler: Handler = {
  sections: ["orders", "tables", "pos"],
  async get() {
    const [tableRows, orderRows] = await Promise.all([
      loadTables(),
      loadOrders(),
    ]);
    const dineIn = orderRows
      .filter(
        (o) =>
          o.checkout?.mode === "table" ||
          (!o.checkout &&
            o.table_name !== "Takeaway" &&
            o.table_name !== "Delivery"),
      )
      .map((t, i) =>
        ticketToDOrder(
          t as Ticket & Record<string, unknown>,
          orderRows.length - i,
        ),
      );

    const tables: DTable[] = tableRows.map((t, idx) => ({
      id: t.id,
      table_number: Number(t.name.replace(/\D/g, "")) || idx + 1,
      seats: 4,
      section: null,
      sort_order: idx,
    }));

    const sessions: DSession[] = [];
    for (const tb of tables) {
      const active = dineIn.filter(
        (o) =>
          o.status !== "delivered" &&
          o.status !== "cancelled" &&
          o.table_number === tb.table_number,
      );
      if (active.length) {
        sessions.push({
          id: active[0].table_session_id ?? tb.id,
          table_id: tb.id,
          status: "open",
          customer_name: active[0].customer?.name ?? null,
          phone: active[0].customer?.phone ?? null,
          opened_at: active[0].created_at,
          opened_by_name: "Website",
        });
      }
    }

    return { tables, sessions, orders: dineIn };
  },
  actions: {
    async add(_ctx: Ctx, body) {
      const name = str(body.name, 60) || `Table ${str(body.tableNumber, 10)}`;
      if (!name) throw new HttpError(400, "Enter a table name");
      await addTable(name);
      return { ok: true };
    },
    async create(_ctx: Ctx, body) {
      const name = str(body.name, 60) || `Table ${str(body.tableNumber, 10)}`;
      if (!name) throw new HttpError(400, "Enter a table name");
      await addTable(name);
      return { ok: true };
    },
    async ready() {
      return { ok: true };
    },
    async close() {
      return { ok: true };
    },
  },
};
