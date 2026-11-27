const fs = require("fs");
const path = require("path");
const https = require("https");
const crypto = require("crypto");

function getApiKey() {
  let key =
    process.env.N8N_API_KEY ||
    process.env.RASOI_N8N_API_KEY ||
    process.env.N8NKEY;
  for (const p of [
    "c:/brightmedia/friedking/.env.local",
    "c:/brightmedia/rasoi/.env.local",
    "c:/brightmedia/towntable/.env.local",
  ]) {
    if (!key && fs.existsSync(p)) {
      const m = fs
        .readFileSync(p, "utf8")
        .match(/(?:N8N_API_KEY|RASOI_N8N_API_KEY|N8NKEY)\s*=\s*(.+)/);
      if (m) key = m[1].trim();
    }
  }
  if (!key) throw new Error("N8N API key not found");
  return key;
}

const API_KEY = getApiKey();

function api(method, endpoint, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const req = https.request(
      {
        hostname: "staff.brightmedia.tech",
        path: "/api/v1" + endpoint,
        method,
        headers: {
          "X-N8N-API-KEY": API_KEY,
          Accept: "application/json",
          ...(data
            ? {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(data),
              }
            : {}),
        },
      },
      (res) => {
        let d = "";
        res.on("data", (c) => (d += c));
        res.on("end", () => {
          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(JSON.parse(d || "{}"));
          } else {
            reject(new Error(`HTTP ${res.statusCode} ${endpoint}: ${d}`));
          }
        });
      },
    );
    req.on("error", reject);
    if (data) req.write(data);
    req.end();
  });
}

const FILES = [
  "town-tables-main.json",
  "town-tables-order-events.json",
  "town-tables-chat-replies.json",
  "town-tables-shift-report.json",
  "town-tables-send-otp.json",
  "town-tables-dashboard-ai.json",
  "town-tables-blast-sender.json",
];

async function main() {
  // 1. Ensure 'town-tables' tag exists
  const existingTags = (await api("GET", "/tags")).data || [];
  let tag = existingTags.find((t) => t.name.toLowerCase() === "town-tables");
  if (!tag) {
    tag = await api("POST", "/tags", { name: "town-tables" });
    console.log("Created tag:", tag.name, tag.id);
  } else {
    console.log("Using existing tag:", tag.name, tag.id);
  }

  // 2. Check existing workflows so we don't duplicate
  const existingWfs = (await api("GET", "/workflows?limit=250")).data || [];
  const byName = new Map(existingWfs.map((w) => [w.name, w]));

  const created = {};
  const webhooks = {};

  for (const file of FILES) {
    const raw = JSON.parse(
      fs.readFileSync(path.join("c:/brightmedia/towntable/n8n", file), "utf8"),
    );

    if (byName.has(raw.name)) {
      const ex = byName.get(raw.name);
      console.log(`Already exists: ${raw.name} (${ex.id})`);
      created[file] = ex.id;
      await api("PUT", `/workflows/${ex.id}/tags`, [{ id: tag.id }]).catch(
        () => {},
      );
      continue;
    }

    // Generate fresh webhook IDs and paths so nothing collides with Fried King
    const nodes = (raw.nodes || []).map((n) => {
      const copy = { ...n, parameters: { ...(n.parameters || {}) } };
      if (copy.type === "n8n-nodes-base.webhook") {
        copy.webhookId = crypto.randomUUID();
        const slug = file.replace("town-tables-", "").replace(".json", "");
        const newPath = `towntable-${slug}-${crypto.randomBytes(8).toString("hex")}`;
        copy.parameters.path = newPath;
        webhooks[file] = `https://staff.brightmedia.tech/webhook/${newPath}`;
      }
      return copy;
    });

    const payload = {
      name: raw.name,
      nodes,
      connections: raw.connections || {},
      settings: raw.settings || { executionOrder: "v1" },
    };

    const made = await api("POST", "/workflows", payload);
    await api("PUT", `/workflows/${made.id}/tags`, [{ id: tag.id }]).catch(
      () => {},
    );
    created[file] = made.id;
    console.log(`Created (inactive): ${made.name} (${made.id})`);
  }

  fs.writeFileSync(
    "c:/brightmedia/towntable/n8n/CREATED.json",
    JSON.stringify({ tagId: tag.id, ids: created, webhooks }, null, 2),
  );
  console.log("Saved c:/brightmedia/towntable/n8n/CREATED.json");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
