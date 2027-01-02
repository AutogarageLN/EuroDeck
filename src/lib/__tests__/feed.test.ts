import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FeedReminderRow, FeedUpdateRow } from "@/types/database";

const { requireUser, getOwnProfile, rpc } = vi.hoisted(() => ({ requireUser: vi.fn(), getOwnProfile: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/auth", () => ({ requireUser, getOwnProfile }));

import { GET } from "@/app/api/feed/route";
import { GET as COUNT } from "@/app/api/feed/count/route";
import { POST as SEEN } from "@/app/api/feed/seen/route";
import { toFeedItem, toFeedReminder } from "@/lib/feed";

const ride = { make: "VW", model: "Golf", pickup_city: "Venlo", pickup_country: "NL", dropoff_city: "Berlin", dropoff_country: "DE" };
const AT = "2027-01-02T08:00:00.123456+00:00";
const update = (o: Partial<FeedUpdateRow> = {}): FeedUpdateRow => ({
  id: "shipment_loaded:s1", type: "shipment_loaded", at: AT, shipment_id: "s1", is_new: true, data: { ...ride, company_name: "Trans X" }, ...o,
});
const reminder = (o: Partial<FeedReminderRow> = {}): FeedReminderRow => ({
  id: "pickup_due:s1", type: "pickup_due", due_at: "2027-01-02T09:00:00+00:00", is_late: false, shipment_id: "s1", data: { ...ride, company_name: "Trans X" }, ...o,
});

describe("feedteksten", () => {
  it("rit, prijs en vrije plekken", () => {
    expect(toFeedItem(update())).toMatchObject({ title: "Trans X heeft de auto geladen", body: "VW Golf, Venlo (NL) → Berlin (DE)", href: "/shipments/s1" });
    expect(toFeedItem(update({ type: "offer_received", data: { ...ride, company_name: "Trans X", price_eur: 280 } })).title).toMatch(/^Trans X biedt €\s280,00$/);
    expect(
      toFeedItem(update({ type: "driver_available", shipment_id: null, data: { company_name: "Trans X", from_label: "Venlo, NL", to_label: "Berlin, DE", free_spots: 1, departure_date: "2027-01-05" } })),
    ).toMatchObject({ title: "Trans X heeft 1 plek vrij", body: "Venlo, NL → Berlin, DE · Vertrek 5 jan", href: "/map" });
  });

  it("een leeg bedrijf geeft een nette zin", () => {
    expect(toFeedItem(update({ data: { ...ride, company_name: "" } })).title).toBe("Een transporteur heeft de auto geladen");
  });

  it("herinnering verschilt per rol en bij te laat; tijd in Nederlandse tijd", () => {
    expect(toFeedReminder(reminder(), "transporter")).toMatchObject({ title: "Binnenkort ophalen", body: expect.stringContaining("10:00") });
    expect(toFeedReminder(reminder({ is_late: true }), "transporter").title).toBe("Deze auto had al opgehaald moeten zijn");
    expect(toFeedReminder(reminder({ is_late: true }), "dealer").title).toBe("Trans X heeft de auto nog niet geladen");
    expect(toFeedReminder(reminder({ type: "offers_waiting", due_at: null, data: { ...ride, count: 2, price_eur: 250 } }), "dealer").title).toBe("2 biedingen wachten op je keuze");
    expect(toFeedReminder(reminder({ type: "availability_expired", is_late: true, shipment_id: null, data: {} }), "transporter")).toMatchObject({ is_late: false, href: "/driver" });
  });
});

describe("/api/feed", () => {
  const get = (q = "") => GET(new NextRequest(`http://localhost/api/feed${q}`));
  const seen = (body: unknown) => SEEN(new Request("http://localhost/api/feed/seen", { method: "POST", body: JSON.stringify(body) }));
  beforeEach(() => {
    rpc.mockReset();
    requireUser.mockResolvedValue({ ok: true, ctx: { supabase: { rpc }, user: { id: "u1" } } });
    getOwnProfile.mockResolvedValue({ role: "dealer" });
    rpc.mockImplementation(async (name: string) => ({
      data: name === "get_feed_updates" ? [update()] : name === "get_feed_counts" ? [{ new_updates: 1, reminders: 1 }] : [reminder()],
      error: null,
    }));
  });

  it("de cursor komt ongewijzigd terug in de volgende aanvraag, zonder herinneringen", async () => {
    const first = await (await get("?limit=1")).json();
    expect(first.reminders).toHaveLength(1);
    rpc.mockClear();
    const next = await (await get(`?limit=1&cursor=${encodeURIComponent(first.next_cursor)}`)).json();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("get_feed_updates", { p_limit: 1, p_before_at: AT, p_before_id: "shipment_loaded:s1" });
    expect(next.reminders).toEqual([]);
    expect((await (await get()).json()).next_cursor).toBeNull();
  });

  it("400 bij foute invoer, 401 zonder sessie, 500 bij een databasefout", async () => {
    expect((await get("?cursor=x")).status).toBe(400);
    expect((await seen({ seen_at: "gisteren" })).status).toBe(400);
    rpc.mockResolvedValue({ data: null, error: { message: "x" } });
    expect((await get()).status).toBe(500);
    requireUser.mockResolvedValue({ ok: false, response: new Response(null, { status: 401 }) });
    expect((await Promise.all([get(), COUNT(), seen({ seen_at: AT })])).map((r) => r.status)).toEqual([401, 401, 401]);
  });

  it("tellers en gezien", async () => {
    expect(await (await COUNT()).json()).toEqual({ new_updates: 1, reminders: 1 });
    expect((await seen({ seen_at: AT })).status).toBe(200);
    expect(rpc).toHaveBeenLastCalledWith("mark_feed_seen", { p_seen_at: AT });
  });
});
