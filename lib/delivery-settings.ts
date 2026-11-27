import "server-only";
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { client, cloud } from "./store";
import type { DeliveryRules } from "./ordering";
const defaults: DeliveryRules = {
  pincodes: ["575001"],
  fee: 35,
  minimum: 150,
  freeAt: 499,
};
const bucket = "restaurant-settings";
export async function readSetting<T>(file: string, defaults: T): Promise<T> {
  const localFile = ".local/" + file;
  if (!cloud) {
    try {
      return JSON.parse(await readFile(localFile, "utf8"));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return defaults;
      throw error;
    }
  }
  const { data, error } = await client().storage.from(bucket).download(file);
  if (error) {
    if (/not found|does not exist/i.test(error.message)) return defaults;
    throw error;
  }
  return JSON.parse(await data.text());
}
export async function writeSetting(file: string, rules: unknown) {
  const localFile = ".local/" + file;
  const json = JSON.stringify(rules);
  if (!cloud) {
    await mkdir(".local", { recursive: true });
    const path = localFile + randomUUID();
    await writeFile(path, json);
    await rename(path, localFile);
    return;
  }
  const storage = client().storage;
  const { error } = await storage.createBucket(bucket, { public: false });
  if (error && !/already exists|duplicate/i.test(error.message)) throw error;
  const save = await storage
    .from(bucket)
    .upload(file, json, {
      upsert: true,
      contentType: "application/json",
      cacheControl: "0",
    });
  if (save.error) throw save.error;
}

export function getRules() {
  return readSetting("delivery.json", defaults);
}
export function setRules(rules: DeliveryRules) {
  return writeSetting("delivery.json", rules);
}
