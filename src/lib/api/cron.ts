import { timingSafeEqual } from "node:crypto";

/** Vercel Cron stuurt `Authorization: Bearer $CRON_SECRET`. Zonder CRON_SECRET is de route dicht. */
export function isCron(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
