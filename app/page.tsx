import "./guest.css";
import { menu, tables } from "../lib/store";
import { getRules } from "../lib/delivery-settings";
import { phoneEnabled } from "../lib/phone-provider";
import Guest from "./guest";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ table?: string }>;
}) {
  const { table } = await searchParams;
  const current = table
    ? (await tables()).find((t) => t.id === table)
    : undefined;
  return (
    <>
      {table && !current && (
        <p role="alert" className="wrap">
          This table link is unavailable. Ask staff for the table QR code.
        </p>
      )}
      <Guest
        phoneEnabled={await phoneEnabled()}
        rules={await getRules()}
        dishes={await menu()}
        table={current ?? null}
      />
      <footer>
        <div className="wrap">
          <b>Town Tables Restaurant</b>
          <p>Attavar, Mangaluru, Karnataka 575001</p>
          <a href="tel:+918904015777">8904015777</a> ·{" "}
          <a href="/dashboard">Staff dashboard</a>
        </div>
      </footer>
    </>
  );
}
