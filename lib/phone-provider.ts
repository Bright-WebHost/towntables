import "server-only";
import { cloud } from "./store";
export async function phoneEnabled() {
  if (!cloud) return false;
  const response = await fetch(process.env.SUPABASE_URL + "/auth/v1/settings", {
    headers: { apikey: process.env.SUPABASE_PUBLISHABLE_KEY! },
    next: { revalidate: 300 },
  });
  if (!response.ok)
    throw Error("Unable to load phone authentication settings.");
  return (await response.json()).external?.phone === true;
}
