import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { requireUser } = vi.hoisted(() => ({ requireUser: vi.fn() }));
vi.mock("@/lib/supabase/auth", () => ({ requireUser }));

import { GET } from "@/app/api/vehicles/catalog/route";

const get = (query = "") => GET(new NextRequest(`http://localhost/api/vehicles/catalog${query}`));

describe("GET /api/vehicles/catalog", () => {
  beforeEach(() => requireUser.mockResolvedValue({ ok: true, ctx: {} }));

  it("geeft merken, modellen en uitvoeringen", async () => {
    expect((await (await get()).json()).makes).toContain("Škoda");
    expect((await (await get("?make=BMW")).json()).models).toContain("3-serie");
    const { versions } = await (await get("?make=Citro%C3%ABn&model=C3")).json();
    expect(versions[0]).toMatchObject({ weight_kg: expect.any(Number), length_mm: expect.any(Number) });
  });

  it("geeft een lege lijst bij een onbekend model en 400 zonder merk", async () => {
    expect(await (await get("?make=BMW&model=Onbekend")).json()).toEqual({ versions: [] });
    expect((await get("?model=C3")).status).toBe(400);
  });

  it("vereist een sessie", async () => {
    requireUser.mockResolvedValue({ ok: false, response: new Response(null, { status: 401 }) });
    expect((await get()).status).toBe(401);
  });
});
