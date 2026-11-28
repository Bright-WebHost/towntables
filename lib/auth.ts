import "server-only";
import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";
import { client, cloud } from "./store";
import type { StaffRole } from "./dashboard/access";

export const cookieName = "town_tables_staff";

export interface StaffContext {
  userId: string;
  email: string;
  name: string;
  role: StaffRole;
  branchId: string | null;
}

const digest = (s: string) =>
  createHmac("sha256", process.env.LOCAL_STAFF_PASSWORD || "")
    .update(s)
    .digest("hex");

const equal = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export async function signIn(email: string, password: string) {
  if (cloud) {
    const { data, error } = await client(
      process.env.SUPABASE_PUBLISHABLE_KEY!,
    ).auth.signInWithPassword({ email, password });
    if (error || !data.session || !(await isStaff(data.user.id))) return null;
    return { token: data.session.access_token, age: data.session.expires_in };
  }
  const secret = process.env.LOCAL_STAFF_PASSWORD;
  if (!secret || !equal(digest(password), digest(secret))) return null;
  const exp = String(Date.now() + 8 * 3600000);
  return { token: exp + "." + digest(exp), age: 8 * 3600 };
}

async function isStaff(id: string) {
  const { data, error } = await client()
    .from("staff")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  return !error && Boolean(data);
}

const staffCache = new Map<string, { at: number; staff: StaffContext }>();

export async function getStaffContext(): Promise<StaffContext | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;

  const hit = staffCache.get(token);
  if (hit && Date.now() - hit.at < 45_000) return hit.staff;

  if (cloud) {
    const { data, error } = await client().auth.getUser(token);
    if (error || !data.user) return null;
    const { data: row, error: staffErr } = await client()
      .from("staff")
      .select("*")
      .eq("id", data.user.id)
      .maybeSingle();
    if (staffErr || !row) return null;
    const r = row as Record<string, unknown>;
    const staff: StaffContext = {
      userId: data.user.id,
      email: data.user.email ?? String(r.email ?? ""),
      name: String(r.name ?? data.user.email?.split("@")[0] ?? "Staff"),
      role: (["owner", "manager", "staff"].includes(String(r.role))
        ? String(r.role)
        : "owner") as StaffRole,
      branchId: null,
    };
    staffCache.set(token, { at: Date.now(), staff });
    if (staffCache.size > 100) staffCache.clear();
    return staff;
  }

  const [exp, signature] = token.split(".");
  const valid =
    !!process.env.LOCAL_STAFF_PASSWORD &&
    /^\d+$/.test(exp) &&
    Number(exp) > Date.now() &&
    /^[a-f0-9]{64}$/.test(signature ?? "") &&
    equal(digest(exp), signature);
  if (!valid) return null;
  return {
    userId: "local-owner",
    email: "owner@towntables.local",
    name: "Owner",
    role: "owner",
    branchId: null,
  };
}

export async function authorized() {
  return Boolean(await getStaffContext());
}
