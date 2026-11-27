export type Mode = "table" | "pickup" | "delivery";
export type Checkout = {
  mode: Mode;
  name: string;
  phone: string;
  address: string;
  pincode: string;
  instructions: string;
};
export type DeliveryRules = {
  pincodes: string[];
  fee: number;
  minimum: number;
  freeAt: number | null;
};
export function deliveryCharge(subtotal: number, rules: DeliveryRules) {
  return rules.freeAt !== null && subtotal >= rules.freeAt ? 0 : rules.fee;
}
export function dietOf(category: string, name: string) {
  if (/chicken|mutton|egg\b|non.?veg|fish|prawn/i.test(category + " " + name))
    return "Non-veg";
  if (
    /\bveg\b|paneer|green salad|masala papad|fried papad/i.test(
      category + " " + name,
    )
  )
    return "Veg";
  return "";
}
