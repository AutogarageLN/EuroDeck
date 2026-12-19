import { describe, expect, it } from "vitest";
import {
  authorizationRequestSchema,
  availabilityUpsertSchema,
  cmrSignSchema,
  licensePlateSchema,
  looksLikeFullIdNumber,
  missingRequiredSlots,
  rdwQuerySchema,
  safeNextPath,
  shipmentCreateSchema,
  shipmentEmailSchema,
  toEwktPoint,
} from "@/lib/validation";

const SID = "6f1c2a7e-3b4d-4c5e-9f60-718293a4b5c6";

describe("kenteken & basis", () => {
  it("normaliseert kentekens", () => {
    expect(licensePlateSchema.parse("v-123-ab")).toBe("V123AB");
    expect(licensePlateSchema.parse(" hh ec 712 ")).toBe("HHEC712");
    expect(licensePlateSchema.safeParse("!!").success).toBe(false);
  });

  it("rdw query: default NL, buitenlandse landcode toegestaan", () => {
    expect(rdwQuerySchema.parse({ plate: "xx-123-y" })).toEqual({ plate: "XX123Y", country: "NL" });
    expect(rdwQuerySchema.parse({ plate: "M BE 882", country: "de" }).country).toBe("DE");
    expect(rdwQuerySchema.safeParse({ plate: "" }).success).toBe(false);
  });

  it("EWKT zet lengtegraad eerst", () => {
    expect(toEwktPoint(52.09, 5.12)).toBe("SRID=4326;POINT(5.12 52.09)");
  });

  it("safeNextPath blokkeert open redirects", () => {
    expect(safeNextPath("/driver")).toBe("/driver");
    expect(safeNextPath("//evil.com")).toBe("/map");
    expect(safeNextPath("https://evil.com")).toBe("/map");
    expect(safeNextPath("/\\evil.com")).toBe("/map");
    expect(safeNextPath(null)).toBe("/map");
  });
});

describe("AVG: afhaalmachtiging", () => {
  const base = { shipment_id: SID, truck_plate: "V-123-AB", driver_full_name: "Mark van Dijk" };

  it("accepteert toegestane notities", () => {
    for (const id_note of ["ID ter plaatse gecontroleerd", "laatste 4: 1234", "rijbewijs eindigt op AB12"]) {
      expect(authorizationRequestSchema.safeParse({ ...base, id_note }).success, id_note).toBe(true);
    }
  });

  it("weigert BSN en volledige documentnummers", () => {
    for (const id_note of ["BSN 123456782", "123 456 782", "paspoort NXC12AB34", "bsn: 1234"]) {
      expect(looksLikeFullIdNumber(id_note), id_note).toBe(true);
      expect(authorizationRequestSchema.safeParse({ ...base, id_note }).success, id_note).toBe(false);
    }
  });

  it("weigert onbekende velden zoals bsn of id_scan", () => {
    expect(authorizationRequestSchema.safeParse({ ...base, bsn: "123456782" }).success).toBe(false);
    expect(authorizationRequestSchema.safeParse({ ...base, id_scan: "data:..." }).success).toBe(false);
  });
});

describe("rit aanmaken", () => {
  const addr = { address: "Straat 1", city: "Utrecht", lat: 52.09, lng: 5.12 };
  const base = { make: "Volkswagen", model: "Golf", license_plate: "XX-123-Y", pickup: addr, dropoff: addr, target_price_eur: 350 };

  it("geldige NL-rit met defaults", () => {
    const r = shipmentCreateSchema.parse(base);
    expect(r.pricing_mode).toBe("fixed");
    expect(r.vehicle_country).toBe("NL");
    expect(r.pickup.country).toBe("NL");
    expect(r.license_plate).toBe("XX123Y");
  });

  it("vaste prijs verplicht bij fixed, niet bij bid", () => {
    const { target_price_eur: _omit, ...noPrice } = base;
    void _omit;
    expect(shipmentCreateSchema.safeParse(noPrice).success).toBe(false);
    expect(shipmentCreateSchema.safeParse({ ...noPrice, pricing_mode: "bid" }).success).toBe(true);
  });

  it("import zonder kenteken maar met VIN mag; zonder beide niet", () => {
    const { license_plate: _omit, ...noPlate } = base;
    void _omit;
    expect(shipmentCreateSchema.safeParse({ ...noPlate, vehicle_country: "DE", vin: "WVWZZZ1KZAW000001" }).success).toBe(true);
    expect(shipmentCreateSchema.safeParse(noPlate).success).toBe(false);
  });

  it("rdw_verified alleen voor NL", () => {
    expect(shipmentCreateSchema.safeParse({ ...base, vehicle_country: "DE", rdw_verified: true }).success).toBe(false);
  });

  it("gewicht buiten DB-grenzen wordt geweigerd", () => {
    expect(shipmentCreateSchema.safeParse({ ...base, weight_kg: 50 }).success).toBe(false);
  });
});

describe("beschikbaarheid", () => {
  const base = { current_label: "Utrecht, NL", current_lat: 52.09, current_lng: 5.12, free_spots: 2, max_weight_kg: 2500 };
  it("default 24 uur, alleen 12/24/48", () => {
    expect(availabilityUpsertSchema.parse(base).valid_hours).toBe(24);
    expect(availabilityUpsertSchema.safeParse({ ...base, valid_hours: 36 }).success).toBe(false);
  });
  it("bestemming: lat en lng samen", () => {
    expect(availabilityUpsertSchema.safeParse({ ...base, destination_lat: 51 }).success).toBe(false);
  });
});

describe("CMR ondertekenen & mail", () => {
  const png = "data:image/png;base64,iVBORw0KGgo=";
  const base = { document_id: SID, signer_name: "Jan", signature_data_url: png };

  it("rol moet bij fase passen", () => {
    expect(cmrSignSchema.safeParse({ ...base, phase: "pickup", signer_role: "carrier" }).success).toBe(true);
    expect(cmrSignSchema.safeParse({ ...base, phase: "pickup", signer_role: "consignee" }).success).toBe(false);
    expect(cmrSignSchema.safeParse({ ...base, phase: "dropoff", signer_role: "consignee" }).success).toBe(true);
  });

  it("alleen PNG data-URL", () => {
    expect(cmrSignSchema.safeParse({ ...base, phase: "pickup", signer_role: "sender", signature_data_url: "data:image/svg+xml;base64,AAA" }).success).toBe(false);
  });

  it("max 5 geldige ontvangers", () => {
    expect(shipmentEmailSchema.safeParse({ document_id: SID, recipients: ["a@b.nl"] }).success).toBe(true);
    expect(shipmentEmailSchema.safeParse({ document_id: SID, recipients: ["geen-mail"] }).success).toBe(false);
    expect(shipmentEmailSchema.safeParse({ document_id: SID, recipients: Array(6).fill("a@b.nl") }).success).toBe(false);
  });
});

describe("6-foto gate", () => {
  it("meldt ontbrekende verplichte slots, negeert extra_damage", () => {
    expect(missingRequiredSlots(["front_left", "extra_damage"])).toEqual([
      "front_right",
      "rear_left",
      "rear_right",
      "dashboard_odometer",
      "existing_damage",
    ]);
  });
});
