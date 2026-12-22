import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildAuthorizationPayload, renderAuthorizationPdf } from "@/lib/pdf/authorization";
import { buildCmrPayload, cmrStatus, isCmrPayload, renderCmrPdf, type CmrSignature } from "@/lib/pdf/cmr";
import { DISCLAIMERS } from "@/lib/pdf/i18n";
import { sanitizeForFont, wrapText } from "@/lib/pdf/layout";
import { generateDocNumber } from "@/lib/documents/doc-number";
import { CMR_DISCLAIMER_NL } from "@/lib/validation/document";
import { StandardFonts } from "pdf-lib";
import type { ProfileRow, ShipmentRow } from "@/types/database";

const NOW = new Date("2026-12-21T09:00:00Z");

const dealer: ProfileRow = {
  id: "11111111-1111-4111-8111-111111111111",
  role: "dealer",
  company_name: "Autohandel Zuid B.V.",
  contact_name: "Jan de Vries",
  email: "jan@example.nl",
  phone: "+31600000000",
  vat_number: "NL123456789B01",
  kvk_number: "87654321",
  street: "Industrieweg 1",
  postal_code: "5611 AB",
  city: "Eindhoven",
  country_code: "NL",
  default_signature_path: null,
  is_verified: true,
  created_at: NOW.toISOString(),
  updated_at: NOW.toISOString(),
};
const transporter: ProfileRow = {
  ...dealer,
  id: "22222222-2222-4222-8222-222222222222",
  role: "transporter",
  company_name: "Łódź Trans Sp. z o.o.", // Pools "Ł" valt buiten WinAnsi
  contact_name: "Piotr",
  country_code: "PL",
  vat_number: "PL1234567890",
};
const shipment: ShipmentRow = {
  id: "33333333-3333-4333-8333-333333333333",
  reference_code: "ED-ABCD1234",
  dealer_id: dealer.id,
  transporter_id: transporter.id,
  status: "matched",
  vehicle_country: "NL",
  license_plate: "V123AB",
  vin: "WVWZZZ1KZ6W000001",
  make: "Volkswagen",
  model: "Golf",
  color: "Grijs",
  weight_kg: 1320,
  length_mm: 4250,
  is_running: false,
  requires_winch: true,
  rdw_verified: true,
  pickup_company: "Autohandel Zuid",
  pickup_address: "Industrieweg 1",
  pickup_city: "Eindhoven",
  pickup_postal_code: "5611 AB",
  pickup_country: "NL",
  pickup_contact_name: "Jan",
  pickup_contact_phone: null,
  pickup_location: "SRID=4326;POINT(5.47 51.44)",
  pickup_window_start: "2026-12-22T08:00:00Z",
  pickup_window_end: "2026-12-22T16:00:00Z",
  dropoff_company: "Autohaus München GmbH",
  dropoff_address: "Leopoldstraße 10",
  dropoff_city: "München",
  dropoff_postal_code: "80802",
  dropoff_country: "DE",
  dropoff_contact_name: "Herr Müller",
  dropoff_contact_phone: null,
  dropoff_location: "SRID=4326;POINT(11.58 48.16)",
  dropoff_window_end: null,
  pricing_mode: "fixed",
  target_price_eur: 650,
  agreed_price_eur: 650,
  sender_instructions: "Sleutels bij de receptie ophalen.",
  matched_at: NOW.toISOString(),
  loaded_at: null,
  delivered_at: null,
  cancelled_at: null,
  created_at: NOW.toISOString(),
  updated_at: NOW.toISOString(),
};

// 1x1 transparante PNG
const PNG_1PX = Uint8Array.from(
  Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64"),
);

const unsigned: CmrSignature = { name: null, signedAt: null, lat: null, lng: null, png: null };

describe("generateDocNumber", () => {
  it("is veilig als storage-segment en heeft het juiste prefix", () => {
    const n = generateDocNumber("cmr", NOW);
    expect(n).toMatch(/^CMR-20261221-[A-Z2-9]{8}$/);
    expect(generateDocNumber("authorization", NOW)).toMatch(/^AUTH-20261221-/);
    expect(generateDocNumber("cmr", NOW)).not.toBe(n);
  });
});

describe("buildCmrPayload", () => {
  const payload = buildCmrPayload({
    docNumber: "CMR-20261221-TESTTEST",
    language: "nl",
    now: NOW,
    shipment,
    dealer,
    transporter,
    reservationsBox18: "Kras op achterbumper",
    authorizationDocNumber: "AUTH-20261221-AAAAAAAA",
    truckPlate: "WX1234A",
  });

  it("bevat precies 24 genummerde vakken met labels en tekst", () => {
    expect(payload.boxes).toHaveLength(24);
    payload.boxes.forEach((b, i) => {
      expect(b.no).toBe(i + 1);
      expect(b.label.length).toBeGreaterThan(0);
      expect(b.text.length).toBeGreaterThan(0);
    });
    expect(isCmrPayload(payload)).toBe(true);
    expect(isCmrPayload(JSON.parse(JSON.stringify(payload)))).toBe(true);
  });

  it("mapt rit- en partijgegevens naar de juiste vakken", () => {
    const box = (n: number) => payload.boxes[n - 1].text;
    expect(box(1)).toContain("Autohandel Zuid B.V.");
    expect(box(2)).toContain("Autohaus München GmbH");
    expect(box(3)).toContain("München");
    expect(box(4)).toContain("Eindhoven");
    expect(box(5)).toContain("AUTH-20261221-AAAAAAAA");
    expect(box(6)).toContain("V-123-AB");
    expect(box(6)).toContain("WVWZZZ1KZ6W000001");
    expect(box(8)).toMatch(/Niet-rijdend/);
    expect(box(9)).toContain("Volkswagen Golf");
    expect(box(11)).toBe("1320");
    expect(box(12)).toBe("L 4250 mm"); // breedte/hoogte onbekend
    expect(box(13)).toContain("lier");
    expect(box(16)).toContain("WX1234A");
    expect(box(18)).toBe("Kras op achterbumper");
    expect(box(19)).toBe("—");
  });

  it("zet alle afmetingen in vak 12 en in de snapshot", () => {
    const p = buildCmrPayload({ docNumber: "X", language: "en", now: NOW, shipment: { ...shipment, width_mm: 1790, height_mm: 1480 }, dealer, transporter });
    expect(p.boxes[11].text).toBe("L 4250 × W 1790 × H 1480 mm");
    expect(p.shipment).toMatchObject({ length_mm: 4250, width_mm: 1790, height_mm: 1480 });
    const none = buildCmrPayload({ docNumber: "X", language: "nl", now: NOW, shipment: { ...shipment, length_mm: null }, dealer, transporter });
    expect(none.boxes[11].text).toBe("—");
  });

  it("formatteert alleen NL-kentekens van de vrachtwagen", () => {
    const text = (country: string) =>
      buildCmrPayload({ docNumber: "X", language: "nl", now: NOW, shipment, dealer, transporter: { ...transporter, country_code: country }, truckPlate: "12ABC3" }).boxes[15].text;
    expect(text("NL")).toContain("12-ABC-3");
    expect(text("PL")).toContain("12ABC3");
  });

  it("lekt geen telefoonnummers, KvK of prijzen", () => {
    const json = JSON.stringify(payload);
    expect(json).not.toContain(dealer.phone!);
    expect(json).not.toContain(dealer.kvk_number!);
    expect(json).not.toContain("650");
  });

  it("gebruikt de vaste MVP-disclaimer", () => {
    expect(payload.disclaimer).toBe(CMR_DISCLAIMER_NL);
    expect(DISCLAIMERS.nl).toBe(CMR_DISCLAIMER_NL);
  });

  it("vertaalt de labels naar DE en EN", () => {
    const de = buildCmrPayload({ docNumber: "X", language: "de", now: NOW, shipment, dealer, transporter });
    const en = buildCmrPayload({ docNumber: "X", language: "en", now: NOW, shipment, dealer, transporter });
    expect(de.boxes[0].label).toMatch(/^Absender/);
    expect(en.boxes[23].label).toMatch(/^Goods received/);
  });
});

describe("renderCmrPdf", () => {
  it("genereert een geldige PDF met handtekeningen, foto-overzicht en bijlage bij lange tekst", async () => {
    const payload = buildCmrPayload({
      docNumber: "CMR-20261221-TESTTEST",
      language: "de",
      now: NOW,
      shipment,
      dealer,
      transporter,
      reservationsBox18: "Lange Bemerkung ".repeat(120), // forceert bijlage
      specialAgreementsBox19: "Emoji 🚚 en Pools ł",
    });
    const signed: CmrSignature = { name: "Jan de Vries", signedAt: NOW.toISOString(), lat: 51.44, lng: 5.47, png: PNG_1PX };
    const bytes = await renderCmrPdf({
      payload,
      signatures: { sender: signed, carrier: signed, consignee: unsigned },
      photos: [
        { phase: "pickup", slot: "front_left", capturedAt: NOW.toISOString(), lat: 51.4, lng: 5.4, note: null, bytes: PNG_1PX },
        { phase: "pickup", slot: "extra_damage", capturedAt: NOW.toISOString(), lat: null, lng: null, note: "Deuk", bytes: null },
      ],
    });
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    // raster + bijlage tekst + foto-overzicht
    expect(doc.getPageCount()).toBeGreaterThanOrEqual(3);
    expect(doc.getTitle()).toBe("CMR CMR-20261221-TESTTEST");
  });
});

describe("cmrStatus", () => {
  it("volgt de handtekeningen", () => {
    const base = { pickup_sender_signature_path: null, pickup_carrier_signature_path: null, dropoff_consignee_signature_path: null };
    expect(cmrStatus(base)).toBe("draft");
    expect(cmrStatus({ ...base, pickup_sender_signature_path: "x" })).toBe("pickup_partially_signed");
    expect(cmrStatus({ ...base, pickup_sender_signature_path: "x", pickup_carrier_signature_path: "y" })).toBe("pickup_signed");
    expect(cmrStatus({ ...base, dropoff_consignee_signature_path: "z" })).toBe("completed");
  });
});

describe("authorization", () => {
  it("bouwt een AVG-veilige payload en een geldige PDF", async () => {
    const payload = buildAuthorizationPayload({
      docNumber: "AUTH-20261221-TESTTEST",
      language: "en",
      now: NOW,
      shipment,
      dealer,
      transporter,
      truckPlate: "WX1234A",
      driverFullName: "Piotr Kowalski",
      idNote: "ID checked on site",
      hasPrincipalSignature: true,
    });
    expect(payload.valid_until).toBe("2026-12-22T16:00:00.000Z");
    const json = JSON.stringify(payload);
    for (const forbidden of [dealer.phone!, dealer.kvk_number!, dealer.email!, "bsn"]) {
      expect(json.toLowerCase()).not.toContain(forbidden.toLowerCase());
    }
    const bytes = await renderAuthorizationPdf(payload, PNG_1PX);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
  });

  it("zet de verificatie-URL in de payload en tekent een QR-code", async () => {
    const url = "https://eurodeck.example/verify/" + "a".repeat(64);
    const payload = buildAuthorizationPayload({
      docNumber: "AUTH-20261221-QRQRQRQR", language: "de", now: NOW, shipment, dealer, transporter,
      truckPlate: "WX1234A", driverFullName: "Piotr Kowalski", hasPrincipalSignature: false, verificationUrl: url,
    });
    expect(payload.verification_url).toBe(url);
    const withQr = await renderAuthorizationPdf(payload, null);
    const { verification_url: _omit, ...legacy } = payload;
    void _omit;
    const withoutQr = await renderAuthorizationPdf(legacy, null);
    expect((await PDFDocument.load(withQr)).getPageCount()).toBe(1);
    // QR = honderden extra vectorvlakjes → duidelijk groter bestand
    expect(withQr.byteLength).toBeGreaterThan(withoutQr.byteLength + 1000);
  });

  it("valt terug op 14 dagen geldigheid zonder afhaalvenster", () => {
    const p = buildAuthorizationPayload({
      docNumber: "A", language: "nl", now: NOW, shipment: { ...shipment, pickup_window_end: null }, dealer, transporter: null,
      truckPlate: "X", driverFullName: "Y", hasPrincipalSignature: false,
    });
    expect(p.valid_until).toBe("2027-01-04T09:00:00.000Z");
    expect(p.carrier.company_name).toBe("—");
  });
});

describe("layout helpers", () => {
  it("vervangt niet-WinAnsi tekens en breekt tekst af", async () => {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    expect(sanitizeForFont("Łódź ł 🚚 München", font)).toBe("Lódz l ? München");
    const lines = wrapText("a ".repeat(200) + "Supercalifragilisticexpialidocious".repeat(4), font, 8, 100);
    for (const l of lines) expect(font.widthOfTextAtSize(l, 8)).toBeLessThanOrEqual(100);
  });
});
