"use client";

import { formatLicensePlate } from "@/components/lib/format-plate";
import type {
  DocLang,
  ShipmentRow,
  TransportDocumentRow,
} from "@/components/lib/types";
import { CMR_DISCLAIMER_NL } from "@/lib/validation";

interface DocumentA4PreviewProps {
  document: TransportDocumentRow;
  shipment: ShipmentRow | null;
  previewLang: DocLang;
}

const AUTH_COPY: Record<
  DocLang,
  {
    title: string;
    subtitle: string;
    intro: string;
    vehicleHeading: string;
    carrierHeading: string;
    idCheckHeading: string;
    driverLabel: string;
    truckLabel: string;
    noteLabel: string;
    pickupLabel: string;
    privacyFoot: string;
  }
> = {
  nl: {
    title: "AFHAALMACHTIGING",
    subtitle: "Machtiging voor het afhalen van een motorvoertuig",
    intro:
      "Hierbij machtigt ondergetekende opdrachtgever de hieronder vermelde vervoerder en chauffeur om het onderstaande voertuig in ontvangst te nemen en af te voeren.",
    vehicleHeading: "Voertuiggegevens",
    carrierHeading: "Gegevens vervoerder & chauffeur",
    idCheckHeading: "Identificatie (AVG-conform)",
    driverLabel: "Naam chauffeur",
    truckLabel: "Kenteken oprijwagen",
    noteLabel: "Controle-notitie",
    pickupLabel: "Ophaallocatie",
    privacyFoot:
      "EuroDeck slaat geen kopieën van identiteitsbewijzen of BSN-nummers op. Controle van rijbewijs of identiteitsbewijs geschiedt ter plaatse.",
  },
  de: {
    title: "ABHOLVOLLMACHT",
    subtitle: "Vollmacht zur Fahrzeugübernahme",
    intro:
      "Hiermit bevollmächtigt der Auftraggeber den unten genannten Frachtführer und Fahrer zur Übernahme und Abholung des nachstehend bezeichneten Fahrzeugs.",
    vehicleHeading: "Fahrzeugdaten",
    carrierHeading: "Frachtführer & Fahrer",
    idCheckHeading: "Ausweiskontrolle (DSGVO-konform)",
    driverLabel: "Name des Fahrers",
    truckLabel: "Kennzeichen Transporter",
    noteLabel: "Kontrollvermerk",
    pickupLabel: "Abholadresse",
    privacyFoot:
      "EuroDeck speichert keine Ausweiskopien. Die Prüfung des Ausweisdokuments erfolgt ausschließlich vor Ort.",
  },
  en: {
    title: "PICKUP AUTHORIZATION",
    subtitle: "Vehicle Release & Collection Authorization",
    intro:
      "The undersigned principal hereby authorizes the carrier and driver listed below to collect and transport the vehicle specified in this document.",
    vehicleHeading: "Vehicle Details",
    carrierHeading: "Carrier & Driver",
    idCheckHeading: "Identity Verification (GDPR-safe)",
    driverLabel: "Driver full name",
    truckLabel: "Carrier truck plate",
    noteLabel: "Verification note",
    pickupLabel: "Pickup location",
    privacyFoot:
      "EuroDeck does not store full ID scans or national ID numbers. Driver identity verification takes place on site.",
  },
};

function formatUtc(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())} UTC`;
}

function getPayloadBoxText(
  doc: TransportDocumentRow,
  boxNumber: number
): string | null {
  if (
    !doc.payload_json ||
    typeof doc.payload_json !== "object" ||
    Array.isArray(doc.payload_json)
  ) {
    return null;
  }
  const obj = doc.payload_json as Record<string, unknown>;
  if (!Array.isArray(obj.boxes)) return null;
  const found = (obj.boxes as Array<Record<string, unknown>>).find(
    (b) => b.no === boxNumber
  );
  return typeof found?.text === "string" ? found.text : null;
}

export function DocumentA4Preview({
  document: doc,
  shipment,
  previewLang,
}: DocumentA4PreviewProps) {
  const meta =
    doc.payload_json &&
    typeof doc.payload_json === "object" &&
    !Array.isArray(doc.payload_json)
      ? (doc.payload_json as Record<string, unknown>)
      : {};

  const vehicleName = shipment
    ? `${shipment.make} ${shipment.model}`
    : typeof meta.vehicle === "string"
    ? meta.vehicle
    : "Motorvoertuig";
  const rawPlate =
    shipment?.license_plate ??
    (typeof meta.plate === "string" ? meta.plate : "");
  const plate = rawPlate
    ? formatLicensePlate(rawPlate, shipment?.vehicle_country)
    : "—";
  const vin = shipment?.vin ?? "—";
  const refCode =
    shipment?.reference_code ??
    (typeof meta.reference_code === "string" ? meta.reference_code : "—");

  if (doc.doc_type === "authorization") {
    const copy = AUTH_COPY[previewLang];
    return (
      <div className="eurodeck-a4-print mx-auto w-full max-w-[760px] rounded-[8px] border border-[#D4D4D8] bg-[var(--pdf-paper)] p-7 sm:p-10 text-[#18181B]">
        {doc.revoked_at && (
          <div className="mb-4 border-2 border-[#DC2626] bg-[#FEF2F2] px-3 py-2 text-center text-[12px] font-bold uppercase tracking-wider text-[#DC2626]">
            INGETROKKEN / REVOKED — {formatUtc(doc.revoked_at)}
          </div>
        )}
        {/* Header */}
        <div className="flex items-start justify-between border-b-2 border-[#18181B] pb-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#71717A]">
              EuroDeck · {previewLang.toUpperCase()}
            </div>
            <h2 className="mt-1 text-[20px] font-bold tracking-tight text-[#18181B]">
              {copy.title}
            </h2>
            <p className="text-[12px] text-[#52525B]">{copy.subtitle}</p>
          </div>
          <div className="text-right text-[11px] tabular-nums">
            <div className="font-bold text-[#18181B]">{doc.doc_number}</div>
            <div className="text-[#52525B]">Ref: {refCode}</div>
            <div className="text-[#52525B]">{formatUtc(doc.created_at)}</div>
          </div>
        </div>

        <p className="mt-5 text-[12px] leading-relaxed text-[#27272A]">
          {copy.intro}
        </p>

        {/* Vehicle Block */}
        <div className="mt-5 border border-[#18181B]">
          <div className="border-b border-[#18181B] bg-[#F4F4F5] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider">
            {copy.vehicleHeading}
          </div>
          <div className="grid grid-cols-2 divide-x divide-[#D4D4D8] text-[12px]">
            <div className="p-3 space-y-1">
              <div className="text-[10px] uppercase text-[#71717A]">
                Merk / Model
              </div>
              <div className="font-semibold">{vehicleName}</div>
            </div>
            <div className="p-3 space-y-1">
              <div className="text-[10px] uppercase text-[#71717A]">
                Kenteken / VIN
              </div>
              <div className="font-semibold tabular-nums">
                {plate} · {vin}
              </div>
            </div>
          </div>
        </div>

        {/* Pickup Address */}
        <div className="mt-4 border border-[#18181B]">
          <div className="border-b border-[#18181B] bg-[#F4F4F5] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider">
            {copy.pickupLabel}
          </div>
          <div className="p-3 text-[12px]">
            {shipment ? (
              <>
                <div className="font-semibold">
                  {shipment.pickup_company || shipment.pickup_city}
                </div>
                <div>
                  {shipment.pickup_address}, {shipment.pickup_postal_code ?? ""}{" "}
                  {shipment.pickup_city} ({shipment.pickup_country})
                </div>
              </>
            ) : (
              <div>Volgens ritdossier {refCode}</div>
            )}
          </div>
        </div>

        {/* Carrier & Driver Block */}
        <div className="mt-4 border border-[#18181B]">
          <div className="border-b border-[#18181B] bg-[#F4F4F5] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider">
            {copy.carrierHeading}
          </div>
          <div className="grid grid-cols-2 divide-x divide-[#D4D4D8] text-[12px]">
            <div className="p-3 space-y-1">
              <div className="text-[10px] uppercase text-[#71717A]">
                {copy.driverLabel}
              </div>
              <div className="font-semibold">
                {doc.auth_driver_full_name || "—"}
              </div>
            </div>
            <div className="p-3 space-y-1">
              <div className="text-[10px] uppercase text-[#71717A]">
                {copy.truckLabel}
              </div>
              <div className="font-semibold tabular-nums">
                {doc.auth_truck_plate
                  ? formatLicensePlate(doc.auth_truck_plate)
                  : "—"}
              </div>
            </div>
          </div>
        </div>

        {/* AVG-safe ID note */}
        <div className="mt-4 border border-[#18181B]">
          <div className="border-b border-[#18181B] bg-[#F4F4F5] px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider">
            {copy.idCheckHeading}
          </div>
          <div className="p-3 text-[12px]">
            <span className="text-[#71717A]">{copy.noteLabel}: </span>
            <span className="font-medium">
              {doc.auth_id_note || "ID ter plaatse gecontroleerd"}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 border-t border-[#D4D4D8] pt-3 text-[10px] leading-relaxed text-[#52525B]">
          {copy.privacyFoot}
        </div>
      </div>
    );
  }

  // CMR 24-Box Print-Ready A4 Sheet
  const b = (no: number, fallback: string) => {
    const val = getPayloadBoxText(doc, no);
    if (!val || val === "—" || val === "-") return fallback;
    return val;
  };

  const shipmentDimensions =
    shipment && (shipment.length_mm || shipment.width_mm || shipment.height_mm)
      ? `${[
          shipment.length_mm ? `L ${shipment.length_mm}` : null,
          shipment.width_mm ? `B ${shipment.width_mm}` : null,
          shipment.height_mm ? `H ${shipment.height_mm}` : null,
        ]
          .filter(Boolean)
          .join(" × ")} mm`
      : "—";

  return (
    <div className="eurodeck-a4-print mx-auto w-full max-w-[780px] rounded-[8px] border border-[#D4D4D8] bg-[var(--pdf-paper)] p-5 sm:p-7 text-[#18181B]">
      {/* Top CMR Title Bar */}
      <div className="flex items-start justify-between border-b-2 border-[#18181B] pb-2.5">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-widest text-[#52525B]">
            INTERNATIONALE VRACHTBRIEF · CMR ({doc.language.toUpperCase()})
          </div>
          <h2 className="text-[16px] font-bold text-[#18181B]">
            CMR-Vrachtbrief — Overdrachtsregistratie
          </h2>
        </div>
        <div className="text-right text-[11px] tabular-nums">
          <div className="font-bold">{doc.doc_number}</div>
          <div className="text-[#52525B]">Ref: {refCode}</div>
        </div>
      </div>

      {/* Authentic 24-Box CMR Grid */}
      <div className="mt-3 border border-[#18181B] text-[11px] leading-snug">
        {/* Row 1: Box 1 + Box 16 */}
        <div className="grid grid-cols-12 border-b border-[#18181B]">
          <div className="col-span-6 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              1. Afzender (naam, adres, land)
            </div>
            <div className="mt-1 whitespace-pre-line">
              {b(
                1,
                shipment
                  ? `${shipment.pickup_company || "Afzender"}\n${shipment.pickup_address}, ${
                      shipment.pickup_postal_code ?? ""
                    } ${shipment.pickup_city} (${shipment.pickup_country})`
                  : "Zie ritdossier"
              )}
            </div>
          </div>
          <div className="col-span-6 p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              16. Vervoerder (naam, adres, land)
            </div>
            <div className="mt-1 whitespace-pre-line">
              {b(16, doc.pickup_carrier_name || "Toegewezen vervoerder")}
            </div>
          </div>
        </div>

        {/* Row 2: Box 2 + Box 17 */}
        <div className="grid grid-cols-12 border-b border-[#18181B]">
          <div className="col-span-6 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              2. Geadresseerde (naam, adres, land)
            </div>
            <div className="mt-1 whitespace-pre-line">
              {b(
                2,
                shipment
                  ? `${shipment.dropoff_company || "Ontvanger"}\n${shipment.dropoff_address}, ${
                      shipment.dropoff_postal_code ?? ""
                    } ${shipment.dropoff_city} (${shipment.dropoff_country})`
                  : "Zie ritdossier"
              )}
            </div>
          </div>
          <div className="col-span-6 p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              17. Opvolgende vervoerders
            </div>
            <div className="mt-1 text-[#52525B]">{b(17, "Geen")}</div>
          </div>
        </div>

        {/* Row 3: Box 3 & 4 + Box 18 (Voorbehoud / Schade) */}
        <div className="grid grid-cols-12 border-b border-[#18181B]">
          <div className="col-span-6 border-r border-[#18181B] divide-y divide-[#18181B]">
            <div className="p-2">
              <div className="text-[9px] font-bold uppercase text-[#52525B]">
                3. Plaats bestemd voor aflevering
              </div>
              <div className="mt-0.5">
                {b(
                  3,
                  shipment
                    ? `${shipment.dropoff_city}, ${shipment.dropoff_country}`
                    : "—"
                )}
              </div>
            </div>
            <div className="p-2">
              <div className="text-[9px] font-bold uppercase text-[#52525B]">
                4. Plaats en datum van inontvangstneming
              </div>
              <div className="mt-0.5 tabular-nums">
                {b(
                  4,
                  shipment
                    ? `${shipment.pickup_city}, ${shipment.pickup_country} · ${formatUtc(
                        doc.pickup_signed_at ?? doc.created_at
                      )}`
                    : formatUtc(doc.created_at)
                )}
              </div>
            </div>
            <div className="p-2">
              <div className="text-[9px] font-bold uppercase text-[#52525B]">
                5. Bijgevoegde documenten
              </div>
              <div className="mt-0.5">
                {b(5, "Afhaalmachtiging & 6-foto audittrail")}
              </div>
            </div>
          </div>

          <div className="col-span-6 p-2 bg-[#FFFBEB]">
            <div className="text-[9px] font-bold uppercase text-[#92400E]">
              18. Voorbehoud en opmerkingen van de vervoerder (schade)
            </div>
            <div className="mt-1 whitespace-pre-line font-medium text-[#18181B]">
              {doc.reservations_box18 ||
                b(18, "Geen voorbehoud / geen zichtbare schade gemeld.")}
            </div>
          </div>
        </div>

        {/* Row 4: Boxes 6-12 (Goods / Vehicle Specs) */}
        <div className="grid grid-cols-12 border-b border-[#18181B]">
          <div className="col-span-6 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              6–9. Merken, aantal, verpakking &amp; aard der goederen (Voertuig)
            </div>
            <div className="mt-1 font-semibold">{vehicleName}</div>
            <div className="mt-0.5 tabular-nums text-[#3F3F46]">
              Kenteken: {plate} · VIN: {vin}
              {shipment
                ? ` · ${shipment.is_running ? "Rijdend" : "Niet-rijdend"}`
                : ""}
            </div>
          </div>
          <div className="col-span-2 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              10. Stat. nr.
            </div>
            <div className="mt-1 tabular-nums">{b(10, "8703")}</div>
          </div>
          <div className="col-span-2 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              11. Bruto kg
            </div>
            <div className="mt-1 font-semibold tabular-nums">
              {b(11, shipment?.weight_kg ? `${shipment.weight_kg} kg` : "—")}
            </div>
          </div>
          <div className="col-span-2 p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              12. Afmeting
            </div>
            <div className="mt-1 tabular-nums">
              {b(12, shipmentDimensions)}
            </div>
          </div>
        </div>

        {/* Row 5: Box 13 + Box 19 */}
        <div className="grid grid-cols-12 border-b border-[#18181B]">
          <div className="col-span-6 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              13. Instructies afzender
            </div>
            <div className="mt-1">
              {b(13, shipment?.sender_instructions || "—")}
            </div>
          </div>
          <div className="col-span-6 p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              19. Bijzondere overeenkomsten
            </div>
            <div className="mt-1">
              {doc.special_agreements_box19 || b(19, "—")}
            </div>
          </div>
        </div>

        {/* Row 6: Box 14, 15, 20, 21 */}
        <div className="grid grid-cols-12 border-b border-[#18181B]">
          <div className="col-span-3 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              14. Frankering
            </div>
            <div className="mt-0.5">{b(14, "Franco")}</div>
          </div>
          <div className="col-span-3 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              15. Remboursement
            </div>
            <div className="mt-0.5">{b(15, "N.v.t.")}</div>
          </div>
          <div className="col-span-3 border-r border-[#18181B] p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              20. Te betalen door
            </div>
            <div className="mt-0.5">{b(20, "Opdrachtgever")}</div>
          </div>
          <div className="col-span-3 p-2">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              21. Opgemaakt te / op
            </div>
            <div className="mt-0.5 tabular-nums">
              {b(21, formatUtc(doc.created_at))}
            </div>
          </div>
        </div>

        {/* Row 7: Signature Boxes 22, 23, 24 */}
        <div className="grid grid-cols-12">
          <div className="col-span-4 border-r border-[#18181B] p-2.5 min-h-[92px] flex flex-col justify-between">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              22. Handtekening afzender
            </div>
            <div className="mt-2 space-y-0.5">
              <div className="font-semibold">
                {doc.pickup_sender_name || "Niet ondertekend"}
              </div>
              {doc.pickup_sender_signature_path && (
                <div className="text-[9px] tabular-nums text-[#059669]">
                  Digitaal getekend · {formatUtc(doc.pickup_signed_at)}
                </div>
              )}
              {doc.pickup_lat != null && doc.pickup_lng != null && (
                <div className="text-[9px] tabular-nums text-[#71717A]">
                  GPS {doc.pickup_lat.toFixed(4)}, {doc.pickup_lng.toFixed(4)}
                </div>
              )}
            </div>
          </div>

          <div className="col-span-4 border-r border-[#18181B] p-2.5 min-h-[92px] flex flex-col justify-between">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              23. Handtekening vervoerder
            </div>
            <div className="mt-2 space-y-0.5">
              <div className="font-semibold">
                {doc.pickup_carrier_name || "Niet ondertekend"}
              </div>
              {doc.pickup_carrier_signature_path && (
                <div className="text-[9px] tabular-nums text-[#059669]">
                  Digitaal getekend · {formatUtc(doc.pickup_signed_at)}
                </div>
              )}
            </div>
          </div>

          <div className="col-span-4 p-2.5 min-h-[92px] flex flex-col justify-between">
            <div className="text-[9px] font-bold uppercase text-[#52525B]">
              24. Goederen ontvangen (ontvanger)
            </div>
            <div className="mt-2 space-y-0.5">
              <div className="font-semibold">
                {doc.dropoff_consignee_name || "Nog niet afgeleverd"}
              </div>
              {doc.dropoff_consignee_signature_path && (
                <div className="text-[9px] tabular-nums text-[#059669]">
                  Digitaal getekend · {formatUtc(doc.dropoff_signed_at)}
                </div>
              )}
              {doc.dropoff_lat != null && doc.dropoff_lng != null && (
                <div className="text-[9px] tabular-nums text-[#71717A]">
                  GPS {doc.dropoff_lat.toFixed(4)}, {doc.dropoff_lng.toFixed(4)}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mandatory MVP CMR Disclaimer */}
      <div className="mt-3 border-t border-[#D4D4D8] pt-2.5 text-[10px] leading-relaxed text-[#52525B]">
        {CMR_DISCLAIMER_NL}
      </div>
    </div>
  );
}
