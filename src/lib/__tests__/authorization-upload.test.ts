import { beforeEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";

const DEALER = "11111111-1111-4111-8111-111111111111";
const TRANSPORTER = "22222222-2222-4222-8222-222222222222";
const SHIPMENT = "33333333-3333-4333-8333-333333333333";

const s = vi.hoisted(() => ({
  userId: "",
  shipment: {} as Record<string, unknown>,
  inserted: [] as Record<string, unknown>[],
  files: [] as string[],
  insertError: null as unknown,
  cmrFlag: { data: false as boolean | null, error: null as unknown },
}));

const storage = {
  from: () => ({
    upload: async (path: string) => (s.files.push(path), { data: { path }, error: null }),
    remove: async (paths: string[]) => ((s.files = s.files.filter((f) => !paths.includes(f))), { error: null }),
    createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://x/${path}` }, error: null }),
  }),
};
vi.mock("@/lib/supabase/auth", () => ({
  requireUser: async () => ({
    ok: true,
    ctx: {
      user: { id: s.userId },
      supabase: {
        storage,
        rpc: async () => s.cmrFlag,
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: s.shipment, error: null }) }) }) }),
      },
    },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    storage,
    from: () => ({
      insert: (row: Record<string, unknown>) => {
        if (!s.insertError) s.inserted.push(row);
        return { select: () => ({ single: async () => ({ data: s.insertError ? null : { id: "doc", doc_number: row.doc_number }, error: s.insertError }) }) };
      },
    }),
  }),
}));

import { POST } from "@/app/api/documents/authorization/upload/route";
import { POST as CMR } from "@/app/api/documents/cmr/route";
import { POST as CMR_SIGN } from "@/app/api/documents/cmr/sign/route";

async function pdf(): Promise<Uint8Array<ArrayBuffer>> {
  const d = await PDFDocument.create();
  d.addPage();
  return new Uint8Array(await d.save());
}
async function upload(fields: Record<string, string> = {}, bytes?: Uint8Array<ArrayBuffer>) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ shipment_id: SHIPMENT, no_id_copy: "true", ...fields })) f.set(k, v);
  f.set("file", new File([bytes ?? (await pdf())], "volmacht.pdf", { type: "application/pdf" }));
  const res = await POST(new Request("http://localhost/api/x", { method: "POST", body: f }));
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  Object.assign(s, {
    userId: DEALER, inserted: [], files: [], insertError: null, cmrFlag: { data: false, error: null },
    shipment: { id: SHIPMENT, dealer_id: DEALER, transporter_id: TRANSPORTER, status: "matched" },
  });
});

describe("POST /api/documents/authorization/upload", () => {
  it("slaat de PDF van de dealer op", async () => {
    expect((await upload({ truck_plate: "", driver_full_name: "Jan" })).status).toBe(201);
    expect(s.inserted[0]).toMatchObject({ source: "uploaded", doc_type: "authorization", original_filename: "volmacht.pdf", auth_driver_full_name: "Jan", auth_truck_plate: null });
    expect(s.files).toEqual([s.inserted[0].pdf_storage_path]);
  });

  it("weigert de transporteur, buitenstaanders en een rit die niet gematcht is", async () => {
    s.userId = TRANSPORTER;
    expect((await upload()).body.code).toBe("dealer_only");
    s.userId = "55555555-5555-4555-8555-555555555555";
    expect((await upload()).body.code).toBe("not_found_or_forbidden");
    s.userId = DEALER;
    for (const status of ["open", "loaded", "cancelled"]) {
      s.shipment.status = status;
      expect((await upload()).body.code, status).toBe("invalid_status");
    }
    expect(s.files).toEqual([]);
  });

  it("weigert een foto, kapotte PDF, te groot bestand, ID-velden en een ontbrekende bevestiging", async () => {
    expect((await upload({}, new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).body.code).toBe("invalid_pdf");
    expect((await upload({}, new TextEncoder().encode("%PDF-1.7 kapot"))).body.code).toBe("invalid_pdf");
    expect((await upload({}, new Uint8Array(4 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await upload({ id_scan: "x" })).status).toBe(400);
    expect((await upload({ no_id_copy: "" })).status).toBe(400);
    expect(s.files).toEqual([]);
  });

  it("ruimt het bestand op als het opslaan van de rij mislukt", async () => {
    s.insertError = { message: "kapot" };
    expect((await upload()).status).toBe(500);
    expect(s.files).toEqual([]);
  });
});

describe("digitale CMR uitgeschakeld", () => {
  const post = () => new Request("http://localhost/api/x", { method: "POST", body: "{}" });
  it("geeft cmr_coming_soon als de schakelaar uit staat of ontbreekt, en gaat door als hij aan staat", async () => {
    for (const flag of [{ data: false, error: null }, { data: null, error: { message: "bestaat niet" } }]) {
      s.cmrFlag = flag;
      for (const route of [CMR, CMR_SIGN]) {
        const res = await route(post());
        expect([res.status, (await res.json()).code]).toEqual([409, "cmr_coming_soon"]);
      }
    }
    s.cmrFlag = { data: true, error: null };
    expect((await CMR(post())).status).toBe(400);
  });
});
