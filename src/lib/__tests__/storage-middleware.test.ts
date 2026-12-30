import { describe, expect, it } from "vitest";
import { defaultSignaturePath, documentPath, photoPath, pngDataUrlToBytes, signaturePath } from "@/lib/storage";
import { isProtectedPage } from "@/lib/supabase/middleware";

const SID = "6f1c2a7e-3b4d-4c5e-9f60-718293a4b5c6";
const FID = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

describe("storage paden (ARCHITECTURE.md §5)", () => {
  it("bouwt de afgesproken paden", () => {
    expect(photoPath({ shipmentId: SID, phase: "pickup", slot: "front_left", fileId: FID })).toBe(`${SID}/pickup/front_left_${FID}.jpg`);
    expect(signaturePath({ shipmentId: SID, phase: "dropoff", docType: "cmr", role: "consignee" })).toBe(`${SID}/dropoff_cmr_consignee.png`);
    expect(defaultSignaturePath(SID)).toBe(`defaults/${SID}.png`);
    expect(documentPath({ shipmentId: SID, docType: "cmr", docNumber: "CMR-2026-0001" })).toBe(`${SID}/cmr_CMR-2026-0001.pdf`);
  });

  it("weigert path traversal", () => {
    expect(() => photoPath({ shipmentId: "../x", phase: "pickup", slot: "front_left" })).toThrow();
    expect(() => documentPath({ shipmentId: SID, docType: "cmr", docNumber: "../../etc" })).toThrow();
  });

  it("PNG data-URL decoderen controleert de signatuur", () => {
    const png = "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]).toString("base64");
    expect(pngDataUrlToBytes(png).length).toBe(9);
    expect(() => pngDataUrlToBytes("data:image/png;base64," + Buffer.from("hello").toString("base64"))).toThrow();
  });
});

describe("middleware", () => {
  it("beschermt app-pagina's, laat /, /login en /brand vrij", () => {
    for (const p of ["/map", "/driver", "/shipments/new", "/documents", "/profile", "/admin", "/reset-password"]) expect(isProtectedPage(p), p).toBe(true);
    for (const p of ["/", "/login", "/brand/eurodeck-logo.svg", "/api/rdw", "/mapping"]) expect(isProtectedPage(p), p).toBe(false);
  });
});
