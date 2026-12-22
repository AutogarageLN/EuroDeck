import type { DocLang } from "@/types/database";

/** Vaste MVP-disclaimer per taal (NL-tekst is leidend, zie CMR_DISCLAIMER_NL). */
export const DISCLAIMERS: Record<DocLang, string> = {
  nl: "Digitaal gegenereerde CMR / overdrachtsregistratie met tijdstempel en foto-audittrail. EuroDeck is in de testfase geen geaccrediteerde e-CMR-dienstverlener; voer bij grenscontroles of niet-e-CMR-landen een geprint exemplaar mee.",
  de: "Digital erstellter CMR / Übergabenachweis mit Zeitstempel und Foto-Audit-Trail. EuroDeck ist in der Testphase kein akkreditierter e-CMR-Anbieter; führen Sie bei Grenzkontrollen oder in Nicht-e-CMR-Ländern ein ausgedrucktes Exemplar mit.",
  en: "Digitally generated CMR / handover record with timestamp and photo audit trail. During the test phase EuroDeck is not an accredited e-CMR provider; carry a printed copy for border checks or in non-e-CMR countries.",
};

export const AUTH_DISCLAIMERS: Record<DocLang, string> = {
  nl: "Digitaal gegenereerde afhaalmachtiging via EuroDeck (MVP/testfase). Er worden geen ID-kopieën, BSN of volledige documentnummers opgeslagen; identiteit wordt ter plaatse gecontroleerd.",
  de: "Digital erstellte Abholvollmacht über EuroDeck (MVP/Testphase). Es werden keine Ausweiskopien oder vollständigen Ausweisnummern gespeichert; die Identität wird vor Ort geprüft.",
  en: "Digitally generated pickup authorization via EuroDeck (MVP/test phase). No ID copies, national ID numbers or full document numbers are stored; identity is verified on site.",
};

export const LOCALE: Record<DocLang, string> = { nl: "nl-NL", de: "de-DE", en: "en-GB" };

/** Labels van de 24 standaard CMR-vakken. */
export const CMR_BOX_LABELS: Record<DocLang, Record<number, string>> = {
  nl: {
    1: "Afzender (naam, adres, land)",
    2: "Geadresseerde (naam, adres, land)",
    3: "Plaats bestemd voor de aflevering",
    4: "Plaats en datum van inontvangstneming",
    5: "Bijgevoegde documenten",
    6: "Merken en nummers",
    7: "Aantal colli",
    8: "Wijze van verpakking",
    9: "Aard der goederen",
    10: "Statistisch nummer",
    11: "Bruto gewicht (kg)",
    12: "Afmetingen / volume",
    13: "Instructies van de afzender",
    14: "Bepalingen omtrent frankering",
    15: "Terugbetaling (rembours)",
    16: "Vervoerder (naam, adres, land)",
    17: "Opvolgende vervoerders",
    18: "Voorbehoud en opmerkingen van de vervoerder",
    19: "Speciale overeenkomsten",
    20: "Te betalen door",
    21: "Opgemaakt te / op",
    22: "Handtekening en stempel afzender",
    23: "Handtekening en stempel vervoerder",
    24: "Goederen ontvangen (geadresseerde)",
  },
  de: {
    1: "Absender (Name, Anschrift, Land)",
    2: "Empfänger (Name, Anschrift, Land)",
    3: "Auslieferungsort des Gutes",
    4: "Ort und Tag der Übernahme des Gutes",
    5: "Beigefügte Dokumente",
    6: "Kennzeichen und Nummern",
    7: "Anzahl der Packstücke",
    8: "Art der Verpackung",
    9: "Bezeichnung des Gutes",
    10: "Statistiknummer",
    11: "Bruttogewicht (kg)",
    12: "Maße / Umfang",
    13: "Anweisungen des Absenders",
    14: "Frachtzahlungsanweisungen",
    15: "Rückerstattung (Nachnahme)",
    16: "Frachtführer (Name, Anschrift, Land)",
    17: "Nachfolgende Frachtführer",
    18: "Vorbehalte und Bemerkungen der Frachtführer",
    19: "Besondere Vereinbarungen",
    20: "Zu zahlen vom",
    21: "Ausgefertigt in / am",
    22: "Unterschrift und Stempel des Absenders",
    23: "Unterschrift und Stempel des Frachtführers",
    24: "Gut empfangen (Empfänger)",
  },
  en: {
    1: "Sender (name, address, country)",
    2: "Consignee (name, address, country)",
    3: "Place of delivery of the goods",
    4: "Place and date of taking over the goods",
    5: "Documents attached",
    6: "Marks and numbers",
    7: "Number of packages",
    8: "Method of packing",
    9: "Nature of the goods",
    10: "Statistical number",
    11: "Gross weight (kg)",
    12: "Dimensions / volume",
    13: "Sender's instructions",
    14: "Directions as to payment for carriage",
    15: "Cash on delivery",
    16: "Carrier (name, address, country)",
    17: "Successive carriers",
    18: "Carrier's reservations and observations",
    19: "Special agreements",
    20: "To be paid by",
    21: "Established in / on",
    22: "Signature and stamp of the sender",
    23: "Signature and stamp of the carrier",
    24: "Goods received (consignee)",
  },
};

type Dict = {
  cmrTitle: string;
  cmrSubtitle: string;
  docNumber: string;
  reference: string;
  page: string;
  passengerCar: string;
  runningVehicle: string;
  nonRunningVehicle: string;
  winchRequired: string;
  vehicleUnpacked: string;
  photoAudit: string;
  authorizationRef: string;
  franco: string;
  sender: string;
  none: string;
  signedAt: string;
  notSigned: string;
  gps: string;
  photoOverviewTitle: string;
  photoOverviewIntro: string;
  phase: Record<"pickup" | "dropoff", string>;
  slot: Record<string, string>;
  missing: string;
  capturedAt: string;
  photoNotEmbedded: string;
  continuedOnAnnex: string;
  annexRemarksTitle: string;
  authTitle: string;
  authIntro: (principal: string, carrier: string) => string;
  principal: string;
  carrier: string;
  driver: string;
  driverName: string;
  truckPlate: string;
  idCheck: string;
  idCheckDefault: string;
  pickupLocation: string;
  pickupWindow: string;
  vehicle: string;
  makeModel: string;
  plate: string;
  vin: string;
  color: string;
  vehicleCountry: string;
  validUntil: string;
  issuedAt: string;
  principalSignature: string;
  noDefaultSignature: string;
  contact: string;
  vat: string;
  verifyTitle: string;
  verifyHint: string;
};

export const DICT: Record<DocLang, Dict> = {
  nl: {
    cmrTitle: "CMR — Internationale vrachtbrief",
    cmrSubtitle: "Overeenkomstig het CMR-verdrag (Genève, 1956)",
    docNumber: "Documentnr.",
    reference: "Ritreferentie",
    page: "Pagina",
    passengerCar: "Personenauto",
    runningVehicle: "Rijdend voertuig, onverpakt",
    nonRunningVehicle: "Niet-rijdend voertuig, onverpakt",
    winchRequired: "Niet-rijdend: lier vereist bij laden/lossen.",
    vehicleUnpacked: "onverpakt",
    photoAudit: "Foto-audittrail (zie bijlage)",
    authorizationRef: "Afhaalmachtiging",
    franco: "Franco (vrachtkosten voor rekening van afzender)",
    sender: "Afzender",
    none: "—",
    signedAt: "Getekend",
    notSigned: "Nog niet getekend",
    gps: "GPS",
    photoOverviewTitle: "Bijlage — Foto-overzicht",
    photoOverviewIntro: "Verplichte foto's (6 per fase) en extra schadefoto's zoals vastgelegd in EuroDeck.",
    phase: { pickup: "Laden (afhalen)", dropoff: "Lossen (afleveren)" },
    slot: {
      front_left: "Linksvoor",
      front_right: "Rechtsvoor",
      rear_left: "Linksachter",
      rear_right: "Rechtsachter",
      dashboard_odometer: "Dashboard / km-stand",
      existing_damage: "Schade / details",
      extra_damage: "Extra schade",
    },
    missing: "ontbreekt",
    capturedAt: "Vastgelegd",
    photoNotEmbedded: "(foto niet ingesloten — bekijk in EuroDeck)",
    continuedOnAnnex: "… vervolg in bijlage",
    annexRemarksTitle: "Bijlage — Volledige tekst vak 13/18/19",
    authTitle: "Afhaalmachtiging",
    authIntro: (p, c) =>
      `Hierbij machtigt ${p} de hieronder genoemde chauffeur van ${c} om het onderstaande voertuig op te halen.`,
    principal: "Opdrachtgever",
    carrier: "Vervoerder",
    driver: "Chauffeur",
    driverName: "Naam chauffeur",
    truckPlate: "Kenteken vrachtwagen",
    idCheck: "Identiteitscontrole",
    idCheckDefault: "ID ter plaatse controleren (geen kopie maken)",
    pickupLocation: "Afhaaladres",
    pickupWindow: "Afhaalvenster",
    vehicle: "Voertuig",
    makeModel: "Merk / model",
    plate: "Kenteken",
    vin: "VIN / chassisnummer",
    color: "Kleur",
    vehicleCountry: "Registratieland",
    validUntil: "Geldig tot",
    issuedAt: "Uitgegeven op",
    principalSignature: "Handtekening opdrachtgever",
    noDefaultSignature: "Geen standaard handtekening ingesteld",
    contact: "Contact",
    vat: "Btw-nr.",
    verifyTitle: "Echtheid controleren",
    verifyHint: "Scan de QR-code om te controleren of deze machtiging geldig is en niet is ingetrokken.",
  },
  de: {
    cmrTitle: "CMR — Internationaler Frachtbrief",
    cmrSubtitle: "Gemäß CMR-Übereinkommen (Genf, 1956)",
    docNumber: "Dokument-Nr.",
    reference: "Fahrtreferenz",
    page: "Seite",
    passengerCar: "Pkw",
    runningVehicle: "Fahrbereites Fahrzeug, unverpackt",
    nonRunningVehicle: "Nicht fahrbereites Fahrzeug, unverpackt",
    winchRequired: "Nicht fahrbereit: Seilwinde beim Be-/Entladen erforderlich.",
    vehicleUnpacked: "unverpackt",
    photoAudit: "Foto-Audit-Trail (siehe Anlage)",
    authorizationRef: "Abholvollmacht",
    franco: "Frei (Frachtkosten zu Lasten des Absenders)",
    sender: "Absender",
    none: "—",
    signedAt: "Unterschrieben",
    notSigned: "Noch nicht unterschrieben",
    gps: "GPS",
    photoOverviewTitle: "Anlage — Fotoübersicht",
    photoOverviewIntro: "Pflichtfotos (6 je Phase) und zusätzliche Schadensfotos, erfasst in EuroDeck.",
    phase: { pickup: "Beladen (Abholung)", dropoff: "Entladen (Zustellung)" },
    slot: {
      front_left: "Vorne links",
      front_right: "Vorne rechts",
      rear_left: "Hinten links",
      rear_right: "Hinten rechts",
      dashboard_odometer: "Armaturenbrett / km-Stand",
      existing_damage: "Schäden / Details",
      extra_damage: "Zusätzlicher Schaden",
    },
    missing: "fehlt",
    capturedAt: "Erfasst",
    photoNotEmbedded: "(Foto nicht eingebettet — in EuroDeck ansehen)",
    continuedOnAnnex: "… Fortsetzung in der Anlage",
    annexRemarksTitle: "Anlage — Volltext Feld 13/18/19",
    authTitle: "Abholvollmacht",
    authIntro: (p, c) =>
      `Hiermit bevollmächtigt ${p} den unten genannten Fahrer von ${c}, das unten beschriebene Fahrzeug abzuholen.`,
    principal: "Auftraggeber",
    carrier: "Frachtführer",
    driver: "Fahrer",
    driverName: "Name des Fahrers",
    truckPlate: "Kennzeichen Lkw",
    idCheck: "Identitätsprüfung",
    idCheckDefault: "Ausweis vor Ort prüfen (keine Kopie anfertigen)",
    pickupLocation: "Abholadresse",
    pickupWindow: "Abholzeitfenster",
    vehicle: "Fahrzeug",
    makeModel: "Marke / Modell",
    plate: "Kennzeichen",
    vin: "FIN / Fahrgestellnummer",
    color: "Farbe",
    vehicleCountry: "Zulassungsland",
    validUntil: "Gültig bis",
    issuedAt: "Ausgestellt am",
    principalSignature: "Unterschrift Auftraggeber",
    noDefaultSignature: "Keine Standardunterschrift hinterlegt",
    contact: "Kontakt",
    vat: "USt-IdNr.",
    verifyTitle: "Echtheit prüfen",
    verifyHint: "QR-Code scannen, um zu prüfen, ob diese Vollmacht gültig ist und nicht widerrufen wurde.",
  },
  en: {
    cmrTitle: "CMR — International consignment note",
    cmrSubtitle: "In accordance with the CMR Convention (Geneva, 1956)",
    docNumber: "Document no.",
    reference: "Shipment reference",
    page: "Page",
    passengerCar: "Passenger car",
    runningVehicle: "Running vehicle, unpacked",
    nonRunningVehicle: "Non-running vehicle, unpacked",
    winchRequired: "Non-running: winch required for loading/unloading.",
    vehicleUnpacked: "unpacked",
    photoAudit: "Photo audit trail (see annex)",
    authorizationRef: "Pickup authorization",
    franco: "Carriage paid (freight charged to sender)",
    sender: "Sender",
    none: "—",
    signedAt: "Signed",
    notSigned: "Not signed yet",
    gps: "GPS",
    photoOverviewTitle: "Annex — Photo overview",
    photoOverviewIntro: "Required photos (6 per phase) and additional damage photos as recorded in EuroDeck.",
    phase: { pickup: "Loading (pickup)", dropoff: "Unloading (delivery)" },
    slot: {
      front_left: "Front left",
      front_right: "Front right",
      rear_left: "Rear left",
      rear_right: "Rear right",
      dashboard_odometer: "Dashboard / odometer",
      existing_damage: "Damage / details",
      extra_damage: "Additional damage",
    },
    missing: "missing",
    capturedAt: "Captured",
    photoNotEmbedded: "(photo not embedded — view in EuroDeck)",
    continuedOnAnnex: "… continued in annex",
    annexRemarksTitle: "Annex — Full text of boxes 13/18/19",
    authTitle: "Pickup authorization",
    authIntro: (p, c) =>
      `${p} hereby authorizes the driver of ${c} named below to collect the vehicle described below.`,
    principal: "Principal",
    carrier: "Carrier",
    driver: "Driver",
    driverName: "Driver name",
    truckPlate: "Truck licence plate",
    idCheck: "Identity check",
    idCheckDefault: "Check ID on site (do not make a copy)",
    pickupLocation: "Pickup address",
    pickupWindow: "Pickup window",
    vehicle: "Vehicle",
    makeModel: "Make / model",
    plate: "Licence plate",
    vin: "VIN / chassis number",
    color: "Colour",
    vehicleCountry: "Country of registration",
    validUntil: "Valid until",
    issuedAt: "Issued on",
    principalSignature: "Principal's signature",
    noDefaultSignature: "No default signature on file",
    contact: "Contact",
    vat: "VAT no.",
    verifyTitle: "Verify authenticity",
    verifyHint: "Scan the QR code to check that this authorization is valid and has not been revoked.",
  },
};

/** Datum/tijd in Europe/Amsterdam, bijv. "21-12-2026 09:51". */
export function formatDateTime(iso: string | null | undefined, lang: DocLang): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(d);
}

export function formatDate(iso: string | null | undefined, lang: DocLang): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(LOCALE[lang], {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}
