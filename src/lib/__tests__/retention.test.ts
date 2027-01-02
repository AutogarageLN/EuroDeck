import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const s = vi.hoisted(() => ({
  calls: [] as string[],
  expired: [] as { shipment_id: string }[],
  files: [] as { bucket_id: string; name: string }[],
  removeError: null as unknown,
  rpcError: null as unknown,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: async (fn: string) => {
      s.calls.push(fn);
      if (s.rpcError) return { data: null, error: s.rpcError };
      const data = { expired_shipment_ids: s.expired, expired_shipment_files: s.files, delete_expired_shipments: s.expired.length, purge_expired_availability: 2 }[fn];
      return { data, error: null };
    },
    storage: {
      from: (bucket: string) => ({
        remove: async (names: string[]) => (s.calls.push(`remove ${bucket} ${names.length}`), { error: s.removeError }),
      }),
    },
  }),
}));

import { GET } from "@/app/api/cron/retention/route";

const run = (auth = "Bearer geheim") => GET(new Request("http://localhost/x", { headers: { authorization: auth } }));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("CRON_SECRET", "geheim");
  Object.assign(s, { calls: [], expired: [], files: [], removeError: null, rpcError: null });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("opruimen na de bewaartermijn", () => {
  it("doet niets zonder geldig geheim", async () => {
    expect((await run("Bearer fout")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await run("Bearer ")).status).toBe(401);
    expect(s.calls).toEqual([]);
  });

  it("verwijdert eerst alle bestanden in porties en daarna de ritten", async () => {
    s.expired = [{ shipment_id: "a" }, { shipment_id: "b" }];
    s.files = [
      ...Array.from({ length: 501 }, (_, i) => ({ bucket_id: "shipment-photos", name: `a/${i}` })),
      { bucket_id: "signatures", name: "b/1" },
    ];
    const res = await run();
    expect(await res.json()).toEqual({ availability: 2, shipments: 2 });
    expect(s.calls).toEqual([
      "purge_expired_availability",
      "expired_shipment_ids",
      "expired_shipment_files",
      "remove shipment-photos 500",
      "remove shipment-photos 1",
      "remove signatures 1",
      "delete_expired_shipments",
    ]);
  });

  it("laat de ritten staan als een bestand niet weg kan, of als de migratie ontbreekt", async () => {
    s.expired = [{ shipment_id: "a" }];
    s.files = [{ bucket_id: "signatures", name: "a/1" }];
    s.removeError = { message: "storage stuk" };
    expect((await run()).status).toBe(500);
    expect(s.calls).not.toContain("delete_expired_shipments");
    s.calls = [];
    s.rpcError = { message: "function does not exist" };
    expect((await run()).status).toBe(500);
    expect(s.calls).toEqual(["purge_expired_availability"]);
  });
});
