/**
 * Afhaalmachtiging (NL/DE/EN), AVG-veilig: alleen naam chauffeur, kenteken vrachtwagen en
 * een korte ID-notitie (bijv. "ID ter plaatse gecontroleerd" of laatste 4 tekens).
 * Nooit BSN, volledige documentnummers of ID-afbeeldingen (CLAUDE.md regel 4).
 */
import { formatLicensePlate } from "@/components/lib/format-plate";
import type { DocLang, ProfileRow, ShipmentRow } from "@/types/database";
import { A4, COLORS, MARGIN, createDoc, drawFooters, drawImageFit, drawLines, drawText, embedImage, joinLines, wrapText } from "./layout";
import { AUTH_DISCLAIMERS, DICT, formatDateTime } from "./i18n";
import { drawQrCode } from "./qr";

export type AuthorizationPayload = {
  schema: "eurodeck.authorization.v1";
  doc_type: "authorization";
  doc_number: string;
  language: DocLang;
  issued_at: string;
  valid_until: string;
  shipment: { id: string; reference_code: string };
  principal: { company_name: string; contact_name: string; address: string; vat_number: string | null };
  carrier: { company_name: string; country_code: string | null };
  driver: { full_name: string; truck_plate: string; id_note: string | null };
  pickup: { company: string | null; address: string; window_start: string | null; window_end: string | null };
  vehicle: {
    make: string;
    model: string;
    color: string | null;
    license_plate: string | null;
    vin: string | null;
    vehicle_country: string;
  };
  principal_signature_included: boolean;
  /** 0006: publieke verificatiepagina (QR-code op de PDF); ontbreekt bij oudere documenten. */
  verification_url?: string;
  disclaimer: string;
};

export type AuthorizationPayloadInput = {
  docNumber: string;
  language: DocLang;
  now: Date;
  shipment: ShipmentRow;
  dealer: ProfileRow;
  transporter: ProfileRow | null;
  truckPlate: string;
  driverFullName: string;
  idNote?: string;
  hasPrincipalSignature: boolean;
  verificationUrl?: string;
};

/** Standaard geldig tot einde afhaalvenster, anders 14 dagen na uitgifte. */
export function authorizationValidUntil(shipment: ShipmentRow, now: Date): string {
  if (shipment.pickup_window_end) {
    const end = new Date(shipment.pickup_window_end);
    if (!Number.isNaN(end.getTime()) && end > now) return end.toISOString();
  }
  return new Date(now.getTime() + 14 * 24 * 3600 * 1000).toISOString();
}

export function buildAuthorizationPayload(input: AuthorizationPayloadInput): AuthorizationPayload {
  const { shipment: s, dealer: d } = input;
  return {
    schema: "eurodeck.authorization.v1",
    doc_type: "authorization",
    doc_number: input.docNumber,
    language: input.language,
    issued_at: input.now.toISOString(),
    valid_until: authorizationValidUntil(s, input.now),
    shipment: { id: s.id, reference_code: s.reference_code },
    principal: {
      company_name: d.company_name,
      contact_name: d.contact_name,
      address: joinLines([d.street, [d.postal_code, d.city].filter(Boolean).join(" "), d.country_code]).replace(/\n/g, ", "),
      vat_number: d.vat_number,
    },
    carrier: {
      company_name: input.transporter?.company_name ?? "—",
      country_code: input.transporter?.country_code ?? null,
    },
    driver: { full_name: input.driverFullName, truck_plate: input.truckPlate, id_note: input.idNote ?? null },
    pickup: {
      company: s.pickup_company,
      address: joinLines([s.pickup_address, [s.pickup_postal_code, s.pickup_city].filter(Boolean).join(" "), s.pickup_country]).replace(/\n/g, ", "),
      window_start: s.pickup_window_start,
      window_end: s.pickup_window_end,
    },
    vehicle: {
      make: s.make,
      model: s.model,
      color: s.color,
      license_plate: s.license_plate,
      vin: s.vin,
      vehicle_country: s.vehicle_country,
    },
    principal_signature_included: input.hasPrincipalSignature,
    ...(input.verificationUrl ? { verification_url: input.verificationUrl } : {}),
    disclaimer: AUTH_DISCLAIMERS[input.language],
  };
}

export function isAuthorizationPayload(v: unknown): v is AuthorizationPayload {
  return Boolean(v && typeof v === "object" && (v as { schema?: unknown }).schema === "eurodeck.authorization.v1");
}

export async function renderAuthorizationPdf(payload: AuthorizationPayload, principalSignaturePng: Uint8Array | null): Promise<Uint8Array> {
  const lang = payload.language;
  const t = DICT[lang];
  const { pdf, fonts } = await createDoc(`${t.authTitle} ${payload.doc_number}`);
  const page = pdf.addPage([A4.width, A4.height]);
  const full = A4.width - 2 * MARGIN;
  const labelW = 150;

  let y = A4.height - MARGIN;
  page.drawRectangle({ x: MARGIN, y: y - 3, width: 28, height: 3, color: COLORS.accent });
  drawText(page, "EuroDeck", { x: MARGIN + 34, y: y - 6, font: fonts.bold, size: 9, color: COLORS.accent });
  y -= 32;
  drawText(page, t.authTitle, { x: MARGIN, y, font: fonts.bold, size: 20 });
  y -= 16;
  drawText(page, `${t.docNumber} ${payload.doc_number} · ${t.reference} ${payload.shipment.reference_code}`, {
    x: MARGIN, y, font: fonts.regular, size: 9, color: COLORS.muted,
  });
  y -= 14;
  y = drawLines(page, wrapText(t.authIntro(payload.principal.company_name, payload.carrier.company_name), fonts.regular, 10.5, full), {
    x: MARGIN, top: y, font: fonts.regular, size: 10.5, lineHeight: 14,
  }) - 10;

  const section = (title: string, rows: Array<[string, string | null | undefined]>) => {
    page.drawRectangle({ x: MARGIN, y: y - 18, width: full, height: 18, color: COLORS.fill });
    drawText(page, title, { x: MARGIN + 6, y: y - 12.5, font: fonts.bold, size: 10 });
    y -= 22;
    for (const [label, value] of rows) {
      const lines = wrapText(value?.trim() || "—", fonts.regular, 9.5, full - labelW - 6);
      drawText(page, label, { x: MARGIN + 6, y: y - 10, font: fonts.regular, size: 9, color: COLORS.muted });
      y = drawLines(page, lines, { x: MARGIN + labelW, top: y, font: fonts.regular, size: 9.5, lineHeight: 13 });
      y -= 2;
    }
    y -= 8;
  };

  section(t.principal, [
    [t.principal, payload.principal.company_name],
    [t.contact, payload.principal.contact_name],
    ["", payload.principal.address],
    [t.vat, payload.principal.vat_number],
  ]);
  section(t.carrier, [
    [t.carrier, payload.carrier.company_name],
    [t.driverName, payload.driver.full_name],
    [t.truckPlate, formatLicensePlate(payload.driver.truck_plate, payload.carrier.country_code ?? "XX")],
    [t.idCheck, payload.driver.id_note ?? t.idCheckDefault],
  ]);
  section(t.vehicle, [
    [t.makeModel, `${payload.vehicle.make} ${payload.vehicle.model}`],
    [t.plate, formatLicensePlate(payload.vehicle.license_plate, payload.vehicle.vehicle_country)],
    [t.vin, payload.vehicle.vin],
    [t.color, payload.vehicle.color],
    [t.vehicleCountry, payload.vehicle.vehicle_country],
  ]);
  const window =
    payload.pickup.window_start || payload.pickup.window_end
      ? `${formatDateTime(payload.pickup.window_start, lang)} – ${formatDateTime(payload.pickup.window_end, lang)}`
      : null;
  section(t.pickupLocation, [
    [t.pickupLocation, joinLines([payload.pickup.company, payload.pickup.address]).replace(/\n/g, ", ")],
    [t.pickupWindow, window],
    [t.issuedAt, formatDateTime(payload.issued_at, lang)],
    [t.validUntil, formatDateTime(payload.valid_until, lang)],
  ]);

  // Handtekening opdrachtgever
  const sigW = 220;
  const sigH = 80;
  y -= 6;
  page.drawRectangle({ x: MARGIN, y: y - sigH - 16, width: sigW, height: sigH + 16, borderColor: COLORS.border, borderWidth: 0.6 });
  drawText(page, t.principalSignature, { x: MARGIN + 6, y: y - 11, font: fonts.regular, size: 8, color: COLORS.muted });
  const img = principalSignaturePng ? await embedImage(pdf, principalSignaturePng) : null;
  if (img) {
    drawImageFit(page, img, { x: MARGIN + 6, y: y - sigH - 10, width: sigW - 12, height: sigH - 8 });
  } else {
    drawText(page, t.noDefaultSignature, { x: MARGIN + 6, y: y - sigH / 2 - 10, font: fonts.regular, size: 8, color: COLORS.muted });
  }
  drawText(page, `${payload.principal.contact_name} · ${payload.principal.company_name}`, {
    x: MARGIN + sigW + 14, y: y - sigH, font: fonts.regular, size: 9,
  });

  // QR-verificatie (rechts naast de handtekening)
  if (payload.verification_url) {
    const qrSize = 92;
    const qrX = A4.width - MARGIN - qrSize;
    const qrY = y - qrSize - 10;
    drawQrCode(page, payload.verification_url, { x: qrX, y: qrY, size: qrSize });
    const textW = 150;
    const textX = qrX - textW - 8;
    drawText(page, t.verifyTitle, { x: textX, y: y - 14, font: fonts.bold, size: 9 });
    drawLines(page, wrapText(t.verifyHint, fonts.regular, 8, textW), {
      x: textX, top: y - 20, font: fonts.regular, size: 8, lineHeight: 10, color: COLORS.muted,
    });
  }

  drawFooters(pdf, fonts, payload.disclaimer, payload.doc_number, t.page);
  return pdf.save();
}
