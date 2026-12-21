/**
 * Aviso = vooraanmelding bij het ophaalpunt (compound/veiling/terminal) dat een
 * vervoerder een voertuig komt ophalen. Pure mailopbouw, geen I/O.
 */
import type { DocLang } from "@/types/database";
import { escapeHtml, oneLine } from "@/lib/email";

const COPY: Record<
  DocLang,
  {
    subject: string;
    intro: string;
    planned: string;
    vehicle: string;
    plate: string;
    vin: string;
    pickupCode: string;
    carrier: string;
    truck: string;
    driver: string;
    principal: string;
    authorization: string;
    verify: string;
    note: string;
    reference: string;
    footer: string;
  }
> = {
  nl: {
    subject: "Aviso ophalen",
    intro: "Hierbij melden wij de ophaling van onderstaand voertuig aan.",
    planned: "Geplande ophaling",
    vehicle: "Voertuig",
    plate: "Kenteken",
    vin: "VIN",
    pickupCode: "Vrijgave-/ophaalcode",
    carrier: "Vervoerder",
    truck: "Kenteken vrachtwagen",
    driver: "Chauffeur",
    principal: "Opdrachtgever",
    authorization: "Afhaalmachtiging",
    verify: "Machtiging controleren",
    note: "Opmerking",
    reference: "Ritreferentie",
    footer: "Verstuurd via EuroDeck. Antwoorden gaan rechtstreeks naar de afzender van deze aviso.",
  },
  de: {
    subject: "Avis Abholung",
    intro: "Hiermit avisieren wir die Abholung des folgenden Fahrzeugs.",
    planned: "Geplante Abholung",
    vehicle: "Fahrzeug",
    plate: "Kennzeichen",
    vin: "FIN",
    pickupCode: "Freigabe-/Abholcode",
    carrier: "Frachtführer",
    truck: "Kennzeichen LKW",
    driver: "Fahrer",
    principal: "Auftraggeber",
    authorization: "Abholvollmacht",
    verify: "Vollmacht prüfen",
    note: "Bemerkung",
    reference: "Fahrtreferenz",
    footer: "Versendet über EuroDeck. Antworten gehen direkt an den Absender dieses Avis.",
  },
  en: {
    subject: "Pickup pre-advice",
    intro: "We hereby pre-advise the collection of the vehicle below.",
    planned: "Planned pickup",
    vehicle: "Vehicle",
    plate: "Plate",
    vin: "VIN",
    pickupCode: "Release / pickup code",
    carrier: "Carrier",
    truck: "Truck plate",
    driver: "Driver",
    principal: "Principal",
    authorization: "Pickup authorization",
    verify: "Verify authorization",
    note: "Note",
    reference: "Shipment reference",
    footer: "Sent via EuroDeck. Replies go directly to the sender of this pre-advice.",
  },
};

const LOCALES: Record<DocLang, string> = { nl: "nl-NL", de: "de-DE", en: "en-GB" };

export function formatPlanned(iso: string, lang: DocLang, timeZone: string): string {
  const d = new Date(iso);
  const fmt = (tz: string) =>
    new Intl.DateTimeFormat(LOCALES[lang], {
      timeZone: tz,
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
    }).format(d);
  try {
    return fmt(timeZone);
  } catch {
    return fmt("UTC");
  }
}

export type AvisoEmailInput = {
  language: DocLang;
  referenceCode: string;
  plannedPickupAt: string;
  timeZone: string;
  locationName: string | null;
  vehicle: { make: string; model: string; licensePlate: string | null; vin: string | null };
  pickupReference: string | null;
  carrierCompany: string;
  principalCompany: string;
  truckPlate: string | null;
  driverFullName: string | null;
  authorization: { docNumber: string; verifyUrl: string | null } | null;
  note: string | null;
};

export function buildAvisoEmail(input: AvisoEmailInput): { subject: string; html: string; text: string } {
  const c = COPY[input.language];
  const planned = formatPlanned(input.plannedPickupAt, input.language, input.timeZone);
  const vehicle = `${input.vehicle.make} ${input.vehicle.model}`.trim();
  const ident = input.vehicle.licensePlate ?? input.vehicle.vin ?? "";
  const subject = oneLine(
    `${c.subject} · ${ident ? `${ident} · ` : ""}${vehicle} · ${planned}${input.locationName ? ` · ${input.locationName}` : ""}`,
  ).slice(0, 250);

  const rows: Array<[string, string | null]> = [
    [c.planned, planned],
    [c.vehicle, vehicle],
    [c.plate, input.vehicle.licensePlate],
    [c.vin, input.vehicle.vin],
    [c.pickupCode, input.pickupReference],
    [c.carrier, input.carrierCompany],
    [c.truck, input.truckPlate],
    [c.driver, input.driverFullName],
    [c.principal, input.principalCompany],
    [c.authorization, input.authorization?.docNumber ?? null],
    [c.reference, input.referenceCode],
    [c.note, input.note],
  ];
  const filled = rows.filter((r): r is [string, string] => Boolean(r[1]));

  const verifyUrl = input.authorization?.verifyUrl ?? null;
  const text = [
    c.intro,
    "",
    ...filled.map(([k, v]) => `${k}: ${v}`),
    ...(verifyUrl ? ["", `${c.verify}: ${verifyUrl}`] : []),
    "",
    c.footer,
  ].join("\n");

  const e = escapeHtml;
  const safeVerify = verifyUrl && /^https?:\/\//.test(verifyUrl) ? verifyUrl : null;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#F8FAFC;font-family:Inter,Arial,sans-serif;color:#0B1220">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:24px">
<div style="font-weight:700;color:#F97316;font-size:14px;margin-bottom:16px">EuroDeck · ${e(c.subject)}</div>
<p style="margin:0 0 12px">${e(c.intro)}</p>
<table style="font-size:14px;border-collapse:collapse;margin-bottom:16px">
${filled.map(([k, v]) => `<tr><td style="color:#64748B;padding:2px 12px 2px 0;vertical-align:top">${e(k)}</td><td style="font-weight:600">${e(v)}</td></tr>`).join("\n")}
</table>
${safeVerify ? `<p style="margin:0 0 16px"><a href="${e(safeVerify)}" style="display:inline-block;padding:10px 14px;border-radius:10px;background:#F97316;color:#FFFFFF;text-decoration:none;font-weight:600">${e(c.verify)}</a></p>` : ""}
<p style="margin:0;color:#64748B;font-size:12px">${e(c.footer)}</p>
</div></body></html>`;
  return { subject, html, text };
}
