import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const DEALER = "11111111-1111-4111-8111-111111111111";
const TRANSPORTER = "22222222-2222-4222-8222-222222222222";
const SHIPMENT = "33333333-3333-4333-8333-333333333333";
const OFFER = "44444444-4444-4444-8444-444444444444";

type Row = Record<string, unknown>;
type Db = Record<string, Row[]>;

/** Minimale in-memory vervanger voor de Supabase-querybuilder (alleen wat deze routes gebruiken). */
function fakeClient(db: Db) {
  return {
    // Alleen wat de verouderde verify-route nodig heeft; review_company zelf is op PostgreSQL getest.
    rpc: async (_fn: string, a: { p_user_id: string; p_verified: boolean }) => {
      const row = db.profiles.find((r) => r.id === a.p_user_id);
      if (row) row.is_verified = a.p_verified;
      return { data: Boolean(row), error: null };
    },
    from(table: string) {
      let rows = db[table] ?? [];
      let op: "select" | "update" | "delete" = "select";
      let patch: Row = {};
      const run = () => {
        if (op === "update") rows.forEach((r) => Object.assign(r, patch));
        if (op === "delete") db[table] = db[table].filter((r) => !rows.includes(r));
        return { data: rows, error: null, count: rows.length };
      };
      const q = {
        select: () => q,
        order: () => q,
        range: () => q,
        eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
        in: (k: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[k]))), q),
        update: (p: Row) => ((op = "update"), (patch = p), q),
        delete: () => ((op = "delete"), q),
        insert: async (r: Row) => {
          if (db[table].some((x) => x.event_key === r.event_key)) return { error: { code: "23505" } };
          db[table].push(r);
          return { error: null };
        },
        maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
      };
      return q;
    },
  };
}

const state = vi.hoisted(() => ({ user: {} as Record<string, unknown>, db: {} as Record<string, Record<string, unknown>[]>, adminClients: 0 }));
vi.mock("@/lib/supabase/auth", () => ({
  requireUser: async () => ({ ok: true, ctx: { user: state.user, supabase: fakeClient(state.db) } }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => (state.adminClients++, fakeClient(state.db)),
}));

import { GET } from "@/app/api/admin/transporters/route";
import { POST as VERIFY } from "@/app/api/admin/transporters/[id]/verify/route";
import { POST as NOTIFY } from "@/app/api/shipments/[id]/notify/route";
import { isAdminUser } from "@/lib/supabase/admin-auth";

const confirmed = { email_confirmed_at: "2026-12-01T00:00:00Z" };
const post = (body: unknown) => new Request("http://localhost:3040/api/x", { method: "POST", body: JSON.stringify(body) });
const p = (id: string) => ({ params: Promise.resolve({ id }) });
const fetchMock = vi.fn();

beforeEach(() => {
  vi.stubEnv("ADMIN_EMAILS", "Admin@Example.nl, tweede@example.nl");
  vi.stubEnv("RESEND_API_KEY", "re_test");
  vi.stubEnv("RESEND_FROM_EMAIL", "noreply@example.nl");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.nl");
  vi.stubGlobal("fetch", fetchMock.mockReset().mockImplementation(async () => Response.json({ id: "mail_1" })));
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  state.adminClients = 0;
  state.user = { id: DEALER, email: "admin@example.nl", ...confirmed };
  state.db = {
    profiles: [
      { id: DEALER, role: "dealer", email: "dealer@example.nl", company_name: "Dealer B.V.", is_verified: false },
      { id: TRANSPORTER, role: "transporter", email: "trans@example.nl", company_name: "Trans <b>", is_verified: false },
    ],
    shipments: [
      {
        id: SHIPMENT, dealer_id: DEALER, transporter_id: null, status: "open", pricing_mode: "bid", reference_code: "ED-1", make: "VW", model: "Golf",
        license_plate: "T001BB", vehicle_country: "NL", pickup_city: "Weeze", pickup_country: "DE", dropoff_city: "Leek", dropoff_country: "NL", agreed_price_eur: 280,
      },
    ],
    shipment_offers: [{ id: OFFER, shipment_id: SHIPMENT, transporter_id: TRANSPORTER, price_eur: 280, message: null, status: "pending" }],
    shipment_notifications: [],
  };
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("admin-check", () => {
  it("is dicht zonder env, bij onbevestigd adres en bij gedeeltelijke match", () => {
    expect(isAdminUser({ email: "ADMIN@example.nl", ...confirmed })).toBe(true);
    expect(isAdminUser({ email: "admin@example.nl" })).toBe(false);
    expect(isAdminUser({ email: "min@example.nl", ...confirmed })).toBe(false);
    vi.stubEnv("ADMIN_EMAILS", "");
    expect(isAdminUser({ email: "admin@example.nl", ...confirmed })).toBe(false);
    expect(isAdminUser({ email: "", ...confirmed })).toBe(false);
  });

  it("niet-admin krijgt 403 zonder dat de service role wordt gebruikt", async () => {
    state.user = { id: TRANSPORTER, email: "trans@example.nl", ...confirmed };
    expect((await GET(new NextRequest("http://localhost/api/admin/transporters"))).status).toBe(403);
    expect((await VERIFY(post({ verified: true }), p(TRANSPORTER))).status).toBe(403);
    expect(state.adminClients).toBe(0);
    expect(state.db.profiles[1].is_verified).toBe(false);
  });
});

describe("admin transporteurs", () => {
  it("lijst bevat alleen transporteurs en filtert op status", async () => {
    const all = await (await GET(new NextRequest("http://localhost/api/admin/transporters"))).json();
    expect(all.total).toBe(1);
    expect(all.transporters[0].id).toBe(TRANSPORTER);
    const verified = await (await GET(new NextRequest("http://localhost/api/admin/transporters?status=verified"))).json();
    expect(verified.transporters).toEqual([]);
    expect((await GET(new NextRequest("http://localhost/api/admin/transporters?status=x"))).status).toBe(400);
  });

  it("verifieert en trekt in; dealers en ongeldige bodies worden geweigerd", async () => {
    expect((await VERIFY(post({ verified: true }), p(TRANSPORTER))).status).toBe(200);
    expect(state.db.profiles[1].is_verified).toBe(true);
    await VERIFY(post({ verified: false }), p(TRANSPORTER));
    expect(state.db.profiles[1].is_verified).toBe(false);
    expect((await VERIFY(post({ verified: true }), p(DEALER))).status).toBe(403);
    expect((await VERIFY(post({ verified: "ja" }), p(TRANSPORTER))).status).toBe(400);
    expect((await VERIFY(post({ verified: true }), p("x"))).status).toBe(400);
  });
});

describe("POST /api/shipments/[id]/notify", () => {
  const sentMail = () => JSON.parse(fetchMock.mock.calls[0][1].body);

  it("nieuw bod: één mail naar de dealer, HTML ge-escaped", async () => {
    state.user = { id: TRANSPORTER };
    const body = { event: "offer_created", offer_id: OFFER };
    expect(await (await NOTIFY(post(body), p(SHIPMENT))).json()).toEqual({ status: "sent" });
    expect(await (await NOTIFY(post(body), p(SHIPMENT))).json()).toEqual({ status: "skipped", reason: "already_sent" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(sentMail().to).toEqual(["dealer@example.nl"]);
    expect(sentMail().html).toContain("Trans &lt;b&gt;");
    expect(sentMail().text).toContain("T-001-BB");
    expect(sentMail().text).toContain(`https://app.example.nl/shipments/${SHIPMENT}`);
  });

  it("andermans bod of rit: 403 en geen mail", async () => {
    state.user = { id: "55555555-5555-4555-8555-555555555555" };
    expect((await NOTIFY(post({ event: "offer_created", offer_id: OFFER }), p(SHIPMENT))).status).toBe(403);
    expect((await NOTIFY(post({ event: "matched" }), p(SHIPMENT))).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(state.adminClients).toBe(0);
  });

  it.each([
    ["matched", "bid", "trans@example.nl"],
    ["matched", "fixed", "dealer@example.nl"],
    ["loaded", "bid", "dealer@example.nl"],
    ["delivered", "fixed", "dealer@example.nl"],
  ])("%s (%s) gaat naar %s", async (event, pricing_mode, to) => {
    Object.assign(state.db.shipments[0], { status: event, pricing_mode, transporter_id: TRANSPORTER });
    expect((await NOTIFY(post({ event }), p(SHIPMENT))).status).toBe(200);
    expect(sentMail().to).toEqual([to]);
  });

  it("weigert een event dat niet gebeurd is", async () => {
    expect((await NOTIFY(post({ event: "delivered" }), p(SHIPMENT))).status).toBe(409);
  });

  it("zonder Resend: no-op; bij Resend-fout kan het later opnieuw", async () => {
    Object.assign(state.db.shipments[0], { status: "loaded", transporter_id: TRANSPORTER });
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await (await NOTIFY(post({ event: "loaded" }), p(SHIPMENT))).json()).toEqual({ status: "skipped", reason: "email_not_configured" });
    vi.stubEnv("RESEND_API_KEY", "re_test");
    fetchMock.mockImplementationOnce(async () => Response.json({ message: "kapot" }, { status: 500 }));
    expect(await (await NOTIFY(post({ event: "loaded" }), p(SHIPMENT))).json()).toEqual({ status: "failed" });
    expect(await (await NOTIFY(post({ event: "loaded" }), p(SHIPMENT))).json()).toEqual({ status: "sent" });
  });
});
