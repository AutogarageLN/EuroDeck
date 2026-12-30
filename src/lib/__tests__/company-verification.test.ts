import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";

const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const DOC = "33333333-3333-4333-8333-333333333333";
type Row = Record<string, unknown>;

const s = vi.hoisted(() => ({
  user: {} as Record<string, unknown>,
  profiles: [] as Record<string, unknown>[],
  docs: [] as Record<string, unknown>[],
  files: [] as string[],
  insertError: null as unknown,
  removeError: null as unknown,
  rpc: { data: true as boolean | null, error: null as { message: string } | null },
  rpcArgs: null as unknown,
  adminClients: 0,
}));

function client() {
  return {
    rpc: async (_: string, args: unknown) => ((s.rpcArgs = args), s.rpc),
    storage: {
      from: () => ({
        upload: async (path: string) => (s.files.push(path), { data: { path }, error: null }),
        remove: async (paths: string[]) => {
          if (!s.removeError) s.files = s.files.filter((f) => !paths.includes(f));
          return { error: s.removeError };
        },
        createSignedUrl: async (path: string, ttl: number) => ({ data: { signedUrl: `https://x/${path}?ttl=${ttl}` }, error: null }),
      }),
    },
    from(table: string) {
      const key = table === "profiles" ? "profiles" : "docs";
      let rows = [...s[key]];
      let op = "select";
      let patch: Row = {};
      const run = () => {
        if (op === "delete") s[key] = s[key].filter((r) => !rows.includes(r));
        if (op === "update") rows.forEach((r) => Object.assign(r, patch));
        return { data: rows, error: null, count: rows.length };
      };
      const q = {
        select: () => q,
        range: () => q,
        limit: () => q,
        order: (k: string, o?: { ascending: boolean }) => {
          rows.sort((a, b) => String(a[k]).localeCompare(String(b[k])) * (o?.ascending === false ? -1 : 1));
          return q;
        },
        eq: (k: string, v: unknown) => ((rows = rows.filter((r) => r[k] === v)), q),
        in: (k: string, v: unknown[]) => ((rows = rows.filter((r) => v.includes(r[k]))), q),
        not: (k: string) => ((rows = rows.filter((r) => r[k] !== null)), q),
        lt: (k: string, v: string) => ((rows = rows.filter((r) => r[k] !== null && String(r[k]) < v)), q),
        delete: () => ((op = "delete"), q),
        update: (p: Row) => ((op = "update"), (patch = p), q),
        insert: async (r: Row) => {
          if (!s.insertError) s.docs.push({ id: DOC, status: "pending", reviewed_at: null, rejection_reason: null, created_at: "2026-12-31", ...r });
          return { error: s.insertError };
        },
        maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
        then: (ok: (v: unknown) => unknown) => Promise.resolve(run()).then(ok),
      };
      return q;
    },
  };
}
vi.mock("@/lib/supabase/auth", () => ({
  requireUser: async () => ({ ok: true, ctx: { user: s.user, supabase: client() } }),
  getOwnProfile: async () => s.profiles.find((p) => p.id === s.user.id) ?? null,
}));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => (s.adminClients++, client()) }));

import { GET as STATUS, POST as UPLOAD } from "@/app/api/company/verification/route";
import { GET as LIST } from "@/app/api/admin/companies/route";
import { GET as OPEN } from "@/app/api/admin/companies/[id]/document/route";
import { POST as REVIEW } from "@/app/api/admin/companies/[id]/verify/route";
import { GET as CRON } from "@/app/api/cron/company-documents/route";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
async function upload(bytes: number[] | Uint8Array<ArrayBuffer> = PNG, fields: Record<string, string> = { no_id_copy: "true" }) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  f.set("file", new File([new Uint8Array(bytes)], "uittreksel.exe", { type: "text/html" }));
  const res = await UPLOAD(new Request("http://localhost/x", { method: "POST", body: f }));
  return { status: res.status, body: await res.json() };
}
const p = (id: string) => ({ params: Promise.resolve({ id }) });
const review = (body: unknown) => REVIEW(new Request("http://localhost/x", { method: "POST", body: JSON.stringify(body) }), p(USER));
const cron = (auth?: string) => CRON(new Request("http://localhost/x", { headers: auth ? { authorization: auth } : {} }));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.stubEnv("ADMIN_EMAILS", "admin@example.nl");
  vi.stubEnv("CRON_SECRET", "geheim");
  Object.assign(s, {
    user: { id: USER, email: "a@example.nl", email_confirmed_at: "x" },
    profiles: [
      { id: USER, role: "dealer", company_name: "A", kvk_number: "1", vat_number: "2", is_verified: false, created_at: "1" },
      { id: OTHER, role: "transporter", company_name: "B", kvk_number: "3", vat_number: "4", is_verified: true, created_at: "2" },
    ],
    docs: [], files: [], insertError: null, removeError: null, rpc: { data: true, error: null }, rpcArgs: null, adminClients: 0,
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
const asAdmin = () => (s.user = { id: OTHER, email: "admin@example.nl", email_confirmed_at: "x" });

describe("bewijsstuk uploaden", () => {
  it("bepaalt het type uit de inhoud en slaat op in de map van de gebruiker", async () => {
    expect((await upload()).status).toBe(201);
    expect(s.docs[0]).toMatchObject({ user_id: USER, content_type: "image/png", original_filename: "uittreksel.exe" });
    expect(s.files).toEqual([s.docs[0].storage_path]);
    expect(s.files[0]).toMatch(new RegExp(`^${USER}/[0-9a-f-]{36}\\.png$`));
    const pdf = await PDFDocument.create();
    pdf.addPage();
    expect((await upload(new Uint8Array(await pdf.save()))).status).toBe(201);
    expect(s.docs[0].content_type).toBe("application/pdf");
  });

  it("vervangt een openstaand stuk en ruimt het oude bestand op, maar laat beoordeelde stukken staan", async () => {
    s.docs = [{ id: "oud", user_id: USER, status: "rejected", storage_path: "a/afgewezen.pdf", created_at: "1" }];
    s.files = ["a/afgewezen.pdf"];
    await upload();
    const first = s.files[1];
    await upload();
    expect(s.files).not.toContain(first);
    expect(s.files).toHaveLength(2);
    expect(s.docs.map((d) => d.status)).toEqual(["rejected", "pending"]);
  });

  it("weigert verkeerde bestanden, onbekende velden, een ontbrekend vinkje, onvolledig profiel en goedgekeurde bedrijven", async () => {
    expect((await upload([1, 2, 3])).body.code).toBe("invalid_file");
    expect((await upload([...new TextEncoder().encode("%PDF-1.7 kapot")])).body.code).toBe("invalid_file");
    expect((await upload(new Uint8Array(4 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await upload(PNG, {})).status).toBe(400);
    expect((await upload(PNG, { no_id_copy: "true", bsn: "1" })).status).toBe(400);
    s.profiles[0].vat_number = " ";
    expect((await upload()).body.code).toBe("profile_incomplete");
    s.profiles[0].is_verified = true;
    expect((await upload()).body.code).toBe("already_verified");
    expect(s.files).toEqual([]);
  });

  it("laat geen bestand achter als opslaan van de rij mislukt", async () => {
    s.insertError = { message: "kapot" };
    expect((await upload()).status).toBe(500);
    expect(s.files).toEqual([]);
  });
});

describe("status van het eigen bedrijf", () => {
  const status = async () => (await STATUS()).json();
  it("loopt van required naar pending, rejected en approved", async () => {
    expect(await status()).toMatchObject({ status: "required", document: null, missing_fields: [] });
    s.docs = [{ user_id: USER, status: "pending", original_filename: "a.pdf", created_at: "1" }];
    expect((await status()).status).toBe("pending");
    Object.assign(s.docs[0], { status: "rejected", rejection_reason: "Onleesbaar" });
    expect(await status()).toMatchObject({ status: "rejected", rejection_reason: "Onleesbaar" });
    // Goedgekeurd stuk, maar daarna bedrijfsgegevens gewijzigd: opnieuw nodig.
    s.docs[0].status = "approved";
    expect((await status()).status).toBe("required");
    s.profiles[0].is_verified = true;
    expect((await status()).status).toBe("approved");
  });
});

describe("beheer", () => {
  it("is dicht voor niet-beheerders, zonder dat de service role wordt gebruikt", async () => {
    expect((await LIST(new NextRequest("http://localhost/x"))).status).toBe(403);
    expect((await OPEN(new Request("http://localhost/x"), p(USER))).status).toBe(403);
    expect((await review({ verified: true, document_id: DOC })).status).toBe(403);
    expect(s.adminClients).toBe(0);
  });

  it("toont beide rollen met het nieuwste bewijsstuk, zonder opslagpad", async () => {
    asAdmin();
    s.docs = [
      { id: "nieuw", user_id: USER, status: "pending", storage_path: "geheim/pad", created_at: "2" },
      { id: "oud", user_id: USER, status: "rejected", storage_path: null, created_at: "1" },
    ];
    const body = await (await LIST(new NextRequest("http://localhost/x"))).json();
    expect(body.total).toBe(2);
    const own = body.companies.find((c: Row) => c.id === USER);
    expect(own.document).toMatchObject({ id: "nieuw", file_available: true });
    expect(JSON.stringify(body)).not.toContain("geheim/pad");
    const dealers = await (await LIST(new NextRequest("http://localhost/x?role=dealer&status=pending"))).json();
    expect(dealers.companies.map((c: Row) => c.id)).toEqual([USER]);
  });

  it("opent het bewijsstuk met een korte link, of geeft 404", async () => {
    asAdmin();
    expect((await OPEN(new Request("http://localhost/x"), p(USER))).status).toBe(404);
    s.docs = [{ id: DOC, user_id: USER, storage_path: "a/b.pdf", created_at: "1" }];
    const res = await OPEN(new Request("http://localhost/x"), p(USER));
    expect([res.status, res.headers.get("location")]).toEqual([302, "https://x/a/b.pdf?ttl=60"]);
  });

  it("eist een bekeken document of een bewuste uitzondering, en een reden bij afwijzen", async () => {
    asAdmin();
    for (const body of [{ verified: true }, { verified: true, document_id: DOC, without_document: true }, { verified: false }, { verified: false, reason: " " }]) {
      expect((await review(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(s.rpcArgs).toBeNull();
    expect((await review({ verified: true, document_id: DOC })).status).toBe(200);
    expect(s.rpcArgs).toMatchObject({ p_user_id: USER, p_verified: true, p_reviewer: OTHER, p_document_id: DOC, p_reason: null });
    expect((await review({ verified: false, reason: "Onleesbaar" })).status).toBe(200);
    s.rpc = { data: null, error: { message: "document_changed" } };
    expect((await (await review({ verified: true, document_id: DOC })).json()).code).toBe("document_changed");
    s.rpc = { data: false, error: null };
    expect((await review({ verified: true, without_document: true })).status).toBe(403);
  });

  it("bewaart de reden ook bij intrekken, en niet dubbel bij het afwijzen van een openstaand stuk", async () => {
    asAdmin();
    s.docs = [{ id: DOC, user_id: USER, status: "approved", rejection_reason: null, created_at: "1" }];
    expect((await review({ verified: false, reason: "Uitgeschreven" })).status).toBe(200);
    expect(s.docs).toHaveLength(2);
    expect(s.docs[1]).toMatchObject({ user_id: USER, status: "rejected", rejection_reason: "Uitgeschreven", reviewed_by: OTHER });
    s.docs = [{ id: DOC, user_id: USER, status: "rejected", rejection_reason: "Onleesbaar", created_at: "1" }]; // zoals review_company hem achterlaat
    await review({ verified: false, document_id: DOC, reason: "Onleesbaar" });
    expect(s.docs).toHaveLength(1);
  });
});

describe("opruimen na de bewaartermijn", () => {
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  beforeEach(() => {
    s.files = ["oud", "recent", "open"];
    s.docs = [
      { id: "1", status: "approved", storage_path: "oud", original_filename: "x", created_at: ago(200), reviewed_at: ago(29) },
      { id: "2", status: "rejected", storage_path: "recent", original_filename: "y", created_at: ago(200), reviewed_at: ago(27) },
      { id: "3", status: "pending", storage_path: "open", original_filename: "z", created_at: ago(87), reviewed_at: null },
    ];
  });

  it("vereist het geheim en is dicht als dat niet is ingesteld", async () => {
    expect((await cron()).status).toBe(401);
    expect((await cron("Bearer fout!!")).status).toBe(401);
    vi.stubEnv("CRON_SECRET", "");
    expect((await cron("Bearer ")).status).toBe(401);
    expect(s.files).toHaveLength(3);
  });

  it("verwijdert alleen oude beoordeelde bestanden en bewaart uitkomst en datum", async () => {
    expect(await (await cron("Bearer geheim")).json()).toEqual({ deleted: 1 });
    expect(s.files).toEqual(["recent", "open"]);
    expect(s.docs[0]).toMatchObject({ status: "approved", storage_path: null, original_filename: null });
    expect(s.docs[0].reviewed_at).not.toBeNull();
  });

  it("verwijdert een nooit beoordeeld stuk vóór 90 dagen, met rij en al", async () => {
    s.docs[2].created_at = ago(89);
    expect(await (await cron("Bearer geheim")).json()).toEqual({ deleted: 2 });
    expect(s.files).toEqual(["recent"]);
    expect(s.docs.map((d) => d.id)).toEqual(["1", "2"]);
  });

  it("houdt het pad vast als verwijderen mislukt, zodat de volgende run het opnieuw probeert", async () => {
    s.removeError = { message: "storage weg" };
    expect((await cron("Bearer geheim")).status).toBe(500);
    expect(s.docs[0].storage_path).toBe("oud");
  });
});
