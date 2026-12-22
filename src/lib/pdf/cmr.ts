/**
 * CMR: immutable payload (24 vakken) + PDF-render met handtekeningen en foto-overzicht.
 *
 * `buildCmrPayload()` is puur en wordt één keer bij aanmaak opgeslagen in
 * `transport_documents.payload_json`. Handtekeningen en foto's komen NIET in de payload
 * (die worden later vastgelegd); `renderCmrPdf()` combineert payload + handtekening-kolommen
 * + foto's bij elke (her)generatie.
 */
import { formatLicensePlate } from "@/components/lib/format-plate";
import type { PDFDocument, PDFImage, PDFPage } from "pdf-lib";
import type { DocLang, PhotoPhase, PhotoSlot, ProfileRow, ShipmentRow } from "@/types/database";
import { REQUIRED_PHOTO_SLOTS } from "@/types/database";
import {
  A4,
  COLORS,
  FOOTER_HEIGHT,
  MARGIN,
  createDoc,
  drawFooters,
  drawImageFit,
  drawLines,
  drawText,
  embedImage,
  joinLines,
  wrapText,
  type Fonts,
} from "./layout";
import { CMR_BOX_LABELS, DICT, DISCLAIMERS, formatDate, formatDateTime } from "./i18n";

export const CMR_BOX_NUMBERS = Array.from({ length: 24 }, (_, i) => i + 1);

export type CmrBox = { no: number; label: string; text: string };

export type CmrPayload = {
  schema: "eurodeck.cmr.v1";
  doc_type: "cmr";
  doc_number: string;
  language: DocLang;
  created_at: string;
  shipment: {
    id: string;
    reference_code: string;
    license_plate: string | null;
    vin: string | null;
    make: string;
    model: string;
    /** Afmetingen (mm) zoals in vak 12; ontbreken bij CMR's van vóór Fase 5. */
    length_mm?: number | null;
    width_mm?: number | null;
    height_mm?: number | null;
  };
  /** Exact 24 vakken, oplopend genummerd 1..24. */
  boxes: CmrBox[];
  disclaimer: string;
};

export type CmrPayloadInput = {
  docNumber: string;
  language: DocLang;
  now: Date;
  shipment: ShipmentRow;
  dealer: ProfileRow | null;
  transporter: ProfileRow | null;
  reservationsBox18?: string;
  specialAgreementsBox19?: string;
  authorizationDocNumber?: string | null;
  truckPlate?: string | null;
};

function partyBlock(p: ProfileRow | null, vatLabel: string): string {
  if (!p) return "—";
  return joinLines([
    p.company_name,
    p.contact_name,
    p.street,
    [p.postal_code, p.city].filter(Boolean).join(" "),
    p.country_code,
    p.vat_number ? `${vatLabel} ${p.vat_number}` : null,
  ]);
}

function addressBlock(company: string | null, address: string, postal: string | null, city: string, country: string): string {
  return joinLines([company, address, [postal, city].filter(Boolean).join(" "), country]);
}

/** Vak 12: "L 4250 × B 1790 × H 1480 mm"; onbekende maten worden weggelaten. */
function dimensionsText(s: ShipmentRow, lang: DocLang): string {
  const [l, w, h] = { nl: ["L", "B", "H"], de: ["L", "B", "H"], en: ["L", "W", "H"] }[lang];
  const parts = [s.length_mm && `${l} ${s.length_mm}`, s.width_mm && `${w} ${s.width_mm}`, s.height_mm && `${h} ${s.height_mm}`].filter(Boolean);
  return parts.length ? `${parts.join(" × ")} mm` : "";
}

export function buildCmrPayload(input: CmrPayloadInput): CmrPayload {
  const { shipment: s, language: lang } = input;
  const t = DICT[lang];
  const labels = CMR_BOX_LABELS[lang];
  const nowIso = input.now.toISOString();

  const consignee = addressBlock(s.dropoff_company, s.dropoff_address, s.dropoff_postal_code, s.dropoff_city, s.dropoff_country);
  const marks = joinLines([s.license_plate ? `${t.plate}: ${formatLicensePlate(s.license_plate, s.vehicle_country)} (${s.vehicle_country})` : null, s.vin ? `VIN: ${s.vin}` : null]);
  const senderInstructions = joinLines([s.sender_instructions, !s.is_running || s.requires_winch ? t.winchRequired : null]);
  const docsAttached = joinLines([
    t.photoAudit,
    input.authorizationDocNumber ? `${t.authorizationRef} ${input.authorizationDocNumber}` : null,
  ]);
  const carrier = joinLines([
    partyBlock(input.transporter, t.vat),
    input.truckPlate ? `${t.truckPlate}: ${formatLicensePlate(input.truckPlate, input.transporter?.country_code ?? "XX")}` : null,
  ]);

  const values: Record<number, string> = {
    1: partyBlock(input.dealer, t.vat),
    2: consignee,
    3: joinLines([[s.dropoff_postal_code, s.dropoff_city].filter(Boolean).join(" "), s.dropoff_country]),
    4: joinLines([
      [s.pickup_postal_code, s.pickup_city].filter(Boolean).join(" ") + `, ${s.pickup_country}`,
      formatDate(s.pickup_window_start ?? nowIso, lang),
    ]),
    5: docsAttached,
    6: marks || t.none,
    7: "1",
    8: s.is_running ? t.runningVehicle : t.nonRunningVehicle,
    9: joinLines([`${t.passengerCar}: ${s.make} ${s.model}`, s.color]),
    10: t.none,
    11: s.weight_kg != null ? String(s.weight_kg) : t.none,
    12: dimensionsText(s, lang) || t.none,
    13: senderInstructions || t.none,
    14: t.franco,
    15: t.none,
    16: carrier || t.none,
    17: t.none,
    18: input.reservationsBox18?.trim() || t.none,
    19: input.specialAgreementsBox19?.trim() || t.none,
    20: t.sender,
    21: `${s.pickup_city}, ${formatDate(nowIso, lang)}`,
    22: input.dealer?.company_name ?? t.none,
    23: input.transporter?.company_name ?? t.none,
    24: s.dropoff_company ?? s.dropoff_contact_name ?? t.none,
  };

  return {
    schema: "eurodeck.cmr.v1",
    doc_type: "cmr",
    doc_number: input.docNumber,
    language: lang,
    created_at: nowIso,
    shipment: {
      id: s.id,
      reference_code: s.reference_code,
      license_plate: s.license_plate,
      vin: s.vin,
      make: s.make,
      model: s.model,
      length_mm: s.length_mm,
      width_mm: s.width_mm ?? null,
      height_mm: s.height_mm ?? null,
    },
    boxes: CMR_BOX_NUMBERS.map((no) => ({ no, label: labels[no], text: values[no] })),
    disclaimer: DISCLAIMERS[lang],
  };
}

/** Runtime-check bij het inlezen van een opgeslagen payload (payload_json is `Json`). */
export function isCmrPayload(v: unknown): v is CmrPayload {
  if (!v || typeof v !== "object") return false;
  const p = v as Partial<CmrPayload>;
  return (
    p.schema === "eurodeck.cmr.v1" &&
    Array.isArray(p.boxes) &&
    p.boxes.length === 24 &&
    p.boxes.every((b, i) => b && b.no === i + 1 && typeof b.text === "string")
  );
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
export type CmrSignature = {
  name: string | null;
  signedAt: string | null;
  lat: number | null;
  lng: number | null;
  png: Uint8Array | null;
};

export type CmrPhoto = {
  phase: PhotoPhase;
  slot: PhotoSlot;
  capturedAt: string;
  lat: number | null;
  lng: number | null;
  note: string | null;
  /** JPEG/PNG bytes, of null als de foto niet ingesloten wordt (formaat of groottebudget). */
  bytes: Uint8Array | null;
};

export type CmrRenderInput = {
  payload: CmrPayload;
  signatures: { sender: CmrSignature; carrier: CmrSignature; consignee: CmrSignature };
  photos: CmrPhoto[];
};

const BOX_PAD = 4;
const LABEL_SIZE = 6.5;
const TEXT_SIZE = 8;
const LINE_H = 10;
const MAX_LINES_PER_BOX = 7;

type Ctx = { pdf: PDFDocument; fonts: Fonts; lang: DocLang };

function boxLines(ctx: Ctx, box: CmrBox, width: number, annex: Set<number>): string[] {
  const lines = wrapText(box.text, ctx.fonts.regular, TEXT_SIZE, width - 2 * BOX_PAD);
  if (lines.length <= MAX_LINES_PER_BOX) return lines;
  annex.add(box.no);
  return [...lines.slice(0, MAX_LINES_PER_BOX - 1), DICT[ctx.lang].continuedOnAnnex];
}

const LABEL_LH = LABEL_SIZE + 1.5;

function labelLines(ctx: Ctx, box: CmrBox, w: number): string[] {
  return wrapText(box.label, ctx.fonts.regular, LABEL_SIZE, w - 2 * BOX_PAD - 12).slice(0, 2);
}

/** Hoogte van de labelzone (1 of 2 regels). */
function labelHeight(n: number): number {
  return BOX_PAD + Math.max(1, n) * LABEL_LH + 2;
}

function boxHeight(lineCount: number, labelCount = 1): number {
  return labelHeight(labelCount) + Math.max(1, lineCount) * LINE_H + BOX_PAD;
}

function drawBoxFrame(page: PDFPage, ctx: Ctx, box: CmrBox, x: number, top: number, w: number, h: number): void {
  page.drawRectangle({ x, y: top - h, width: w, height: h, borderColor: COLORS.border, borderWidth: 0.6 });
  drawText(page, String(box.no), { x: x + BOX_PAD, y: top - BOX_PAD - LABEL_SIZE, font: ctx.fonts.bold, size: LABEL_SIZE, color: COLORS.boxNo });
  labelLines(ctx, box, w).forEach((line, i) => {
    drawText(page, line, {
      x: x + BOX_PAD + 12,
      y: top - BOX_PAD - LABEL_SIZE - i * LABEL_LH,
      font: ctx.fonts.regular,
      size: LABEL_SIZE,
      color: COLORS.muted,
    });
  });
}

/** Rij met N vakken naast elkaar, gelijke hoogte. Retourneert onderkant. */
function drawRow(page: PDFPage, ctx: Ctx, boxes: CmrBox[], top: number, annex: Set<number>, widths?: number[]): number {
  const total = A4.width - 2 * MARGIN;
  const ws = widths ?? boxes.map(() => total / boxes.length);
  const lineSets = boxes.map((b, i) => boxLines(ctx, b, ws[i], annex));
  const labelCount = Math.max(...boxes.map((b, i) => labelLines(ctx, b, ws[i]).length));
  const h = Math.max(...lineSets.map((l) => boxHeight(l.length, labelCount)));
  let x = MARGIN;
  boxes.forEach((b, i) => {
    drawBoxFrame(page, ctx, b, x, top, ws[i], h);
    drawLines(page, lineSets[i], {
      x: x + BOX_PAD,
      top: top - labelHeight(labelCount),
      font: ctx.fonts.regular,
      size: TEXT_SIZE,
      lineHeight: LINE_H,
    });
    x += ws[i];
  });
  return top - h;
}

function drawSignatureRow(
  page: PDFPage,
  ctx: Ctx,
  boxes: CmrBox[],
  sigs: CmrSignature[],
  images: Array<PDFImage | null>,
  top: number,
): number {
  const t = DICT[ctx.lang];
  const w = (A4.width - 2 * MARGIN) / boxes.length;
  const h = 118;
  boxes.forEach((b, i) => {
    const x = MARGIN + i * w;
    drawBoxFrame(page, ctx, b, x, top, w, h);
    let y = top - labelHeight(labelLines(ctx, b, w).length);
    y = drawLines(page, wrapText(b.text, ctx.fonts.bold, TEXT_SIZE, w - 2 * BOX_PAD).slice(0, 2), {
      x: x + BOX_PAD,
      top: y,
      font: ctx.fonts.bold,
      size: TEXT_SIZE,
      lineHeight: LINE_H,
    });
    const sig = sigs[i];
    const img = images[i];
    const imgBox = { x: x + BOX_PAD, y: top - h + 34, width: w - 2 * BOX_PAD, height: y - (top - h + 34) - 2 };
    if (img && imgBox.height > 10) drawImageFit(page, img, imgBox);
    const meta = sig.signedAt
      ? [
          sig.name ?? "",
          `${t.signedAt}: ${formatDateTime(sig.signedAt, ctx.lang)}`,
          sig.lat != null && sig.lng != null ? `${t.gps}: ${sig.lat.toFixed(5)}, ${sig.lng.toFixed(5)}` : "",
        ]
      : [t.notSigned];
    drawLines(page, meta.flatMap((m) => wrapText(m, ctx.fonts.regular, 6.5, w - 2 * BOX_PAD).slice(0, 1)), {
      x: x + BOX_PAD,
      top: top - h + 32,
      font: ctx.fonts.regular,
      size: 6.5,
      lineHeight: 8.5,
      color: sig.signedAt ? COLORS.text : COLORS.muted,
    });
  });
  return top - h;
}

function header(page: PDFPage, ctx: Ctx, payload: CmrPayload, title: string): number {
  const t = DICT[ctx.lang];
  let y = A4.height - MARGIN;
  page.drawRectangle({ x: MARGIN, y: y - 3, width: 28, height: 3, color: COLORS.accent });
  drawText(page, "EuroDeck", { x: MARGIN + 34, y: y - 6, font: ctx.fonts.bold, size: 9, color: COLORS.accent });
  y -= 24;
  drawText(page, title, { x: MARGIN, y, font: ctx.fonts.bold, size: 15 });
  const right = `${t.docNumber} ${payload.doc_number}`;
  const rw = ctx.fonts.bold.widthOfTextAtSize(right, 9);
  drawText(page, right, { x: A4.width - MARGIN - rw, y: y + 4, font: ctx.fonts.bold, size: 9 });
  const ref = `${t.reference} ${payload.shipment.reference_code}`;
  const refW = ctx.fonts.regular.widthOfTextAtSize(ref, 8);
  drawText(page, ref, { x: A4.width - MARGIN - refW, y: y - 8, font: ctx.fonts.regular, size: 8, color: COLORS.muted });
  y -= 12;
  drawText(page, t.cmrSubtitle, { x: MARGIN, y, font: ctx.fonts.regular, size: 7.5, color: COLORS.muted });
  return y - 10;
}

function newPage(ctx: Ctx): PDFPage {
  return ctx.pdf.addPage([A4.width, A4.height]);
}

export async function renderCmrPdf(input: CmrRenderInput): Promise<Uint8Array> {
  const { payload } = input;
  const lang = payload.language;
  const t = DICT[lang];
  const { pdf, fonts } = await createDoc(`CMR ${payload.doc_number}`);
  const ctx: Ctx = { pdf, fonts, lang };
  const b = (no: number) => payload.boxes[no - 1];
  const annex = new Set<number>();

  // ---- Pagina 1: het CMR-raster ----
  const page = newPage(ctx);
  let y = header(page, ctx, payload, t.cmrTitle);
  const full = A4.width - 2 * MARGIN;
  y = drawRow(page, ctx, [b(1), b(16)], y, annex);
  y = drawRow(page, ctx, [b(2), b(17)], y, annex);
  y = drawRow(page, ctx, [b(3), b(4)], y, annex);
  y = drawRow(page, ctx, [b(5), b(13)], y, annex);
  y = drawRow(page, ctx, [b(6), b(7), b(8), b(9), b(10), b(11), b(12)], y, annex, [
    full * 0.2, full * 0.08, full * 0.17, full * 0.25, full * 0.1, full * 0.1, full * 0.1,
  ]);
  y = drawRow(page, ctx, [b(18), b(19)], y, annex);
  y = drawRow(page, ctx, [b(14), b(15), b(20), b(21)], y, annex);

  const { sender, carrier, consignee } = input.signatures;
  const sigImages = await Promise.all(
    [sender, carrier, consignee].map((s) => (s.png ? embedImage(pdf, s.png) : Promise.resolve(null))),
  );
  if (y - 118 < FOOTER_HEIGHT + 6) {
    // Zou met de regelbegrenzing niet moeten gebeuren, maar nooit over de footer tekenen.
    const p2 = newPage(ctx);
    drawSignatureRow(p2, ctx, [b(22), b(23), b(24)], [sender, carrier, consignee], sigImages, header(p2, ctx, payload, t.cmrTitle));
  } else {
    drawSignatureRow(page, ctx, [b(22), b(23), b(24)], [sender, carrier, consignee], sigImages, y);
  }

  // ---- Bijlage: volledige tekst van afgekapte vakken ----
  if (annex.size > 0) {
    let p = newPage(ctx);
    let ay = header(p, ctx, payload, t.annexRemarksTitle);
    for (const no of [...annex].sort((a, c) => a - c)) {
      const box = b(no);
      const lines = [`${no}. ${box.label}`, ...wrapText(box.text, fonts.regular, 9, full)];
      for (const [i, line] of lines.entries()) {
        if (ay - 12 < FOOTER_HEIGHT + 6) {
          p = newPage(ctx);
          ay = header(p, ctx, payload, t.annexRemarksTitle);
        }
        ay = drawLines(p, [line], { x: MARGIN, top: ay, font: i === 0 ? fonts.bold : fonts.regular, size: 9, lineHeight: 12 });
      }
      ay -= 8;
    }
  }

  await drawPhotoOverview(ctx, payload, input.photos);
  drawFooters(pdf, fonts, payload.disclaimer, payload.doc_number, t.page);
  return pdf.save();
}

async function drawPhotoOverview(ctx: Ctx, payload: CmrPayload, photos: CmrPhoto[]): Promise<void> {
  const t = DICT[ctx.lang];
  const full = A4.width - 2 * MARGIN;
  const cols = 3;
  const gap = 8;
  const cellW = (full - gap * (cols - 1)) / cols;
  const imgH = 110;
  const cellH = imgH + 34;

  let page = newPage(ctx);
  let y = header(page, ctx, payload, t.photoOverviewTitle);
  y = drawLines(page, wrapText(t.photoOverviewIntro, ctx.fonts.regular, 8, full), {
    x: MARGIN, top: y, font: ctx.fonts.regular, size: 8, lineHeight: 10, color: COLORS.muted,
  }) - 6;

  for (const phase of ["pickup", "dropoff"] as const) {
    const phasePhotos = photos.filter((p) => p.phase === phase);
    const present = new Set(phasePhotos.map((p) => p.slot));
    const missing = REQUIRED_PHOTO_SLOTS.filter((s) => !present.has(s));
    // Volgorde: verplichte slots, dan extra schade (chronologisch)
    const order = (s: PhotoSlot) => {
      const i = (REQUIRED_PHOTO_SLOTS as readonly string[]).indexOf(s);
      return i === -1 ? 99 : i;
    };
    const sorted = [...phasePhotos].sort((a, c) => order(a.slot) - order(c.slot) || a.capturedAt.localeCompare(c.capturedAt));

    if (y - 40 < FOOTER_HEIGHT + 6) {
      page = newPage(ctx);
      y = header(page, ctx, payload, t.photoOverviewTitle);
    }
    const count = `${REQUIRED_PHOTO_SLOTS.length - missing.length}/${REQUIRED_PHOTO_SLOTS.length}`;
    drawText(page, `${t.phase[phase]} — ${count}`, { x: MARGIN, y: y - 12, font: ctx.fonts.bold, size: 10 });
    y -= 16;
    if (missing.length > 0) {
      const txt = `${missing.map((s) => t.slot[s]).join(", ")}: ${t.missing}`;
      y = drawLines(page, wrapText(txt, ctx.fonts.regular, 8, full), { x: MARGIN, top: y, font: ctx.fonts.regular, size: 8, lineHeight: 10, color: COLORS.boxNo });
    }
    y -= 4;

    for (let i = 0; i < sorted.length; i += cols) {
      if (y - cellH < FOOTER_HEIGHT + 6) {
        page = newPage(ctx);
        y = header(page, ctx, payload, t.photoOverviewTitle);
      }
      const row = sorted.slice(i, i + cols);
      for (const [j, photo] of row.entries()) {
        const x = MARGIN + j * (cellW + gap);
        page.drawRectangle({ x, y: y - imgH, width: cellW, height: imgH, color: COLORS.fill, borderColor: COLORS.border, borderWidth: 0.5 });
        const img = photo.bytes ? await embedImage(ctx.pdf, photo.bytes) : null;
        if (img) {
          drawImageFit(page, img, { x: x + 2, y: y - imgH + 2, width: cellW - 4, height: imgH - 4 });
        } else {
          drawLines(page, wrapText(t.photoNotEmbedded, ctx.fonts.regular, 7, cellW - 10), {
            x: x + 5, top: y - imgH / 2 + 8, font: ctx.fonts.regular, size: 7, lineHeight: 9, color: COLORS.muted,
          });
        }
        const meta = [
          t.slot[photo.slot] ?? photo.slot,
          `${t.capturedAt}: ${formatDateTime(photo.capturedAt, ctx.lang)}`,
          photo.lat != null && photo.lng != null ? `${t.gps}: ${photo.lat.toFixed(5)}, ${photo.lng.toFixed(5)}` : photo.note ?? "",
        ];
        drawLines(page, meta.map((m, k) => wrapText(m, k === 0 ? ctx.fonts.bold : ctx.fonts.regular, 7, cellW)[0] ?? ""), {
          x, top: y - imgH - 1, font: ctx.fonts.regular, size: 7, lineHeight: 9,
        });
      }
      y -= cellH;
    }
    y -= 6;
  }
}

/** Status van een CMR op basis van de handtekening-kolommen. */
export type CmrStatus = "draft" | "pickup_partially_signed" | "pickup_signed" | "completed";

export function cmrStatus(doc: {
  pickup_sender_signature_path: string | null;
  pickup_carrier_signature_path: string | null;
  dropoff_consignee_signature_path: string | null;
}): CmrStatus {
  if (doc.dropoff_consignee_signature_path) return "completed";
  const s = Boolean(doc.pickup_sender_signature_path);
  const c = Boolean(doc.pickup_carrier_signature_path);
  if (s && c) return "pickup_signed";
  if (s || c) return "pickup_partially_signed";
  return "draft";
}
