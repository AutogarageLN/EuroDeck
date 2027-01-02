import { z } from "zod";
import { ADDRESS_IMPORT_MAX_ROWS, addressImportEntrySchema, type AddressImportEntry } from "@/lib/validation/location";

/**
 * Leest een adreslijst (Excel .xlsx of CSV) in de browser en geeft een voorbeeld terug.
 * Er wordt niets geüpload; stuur `entries` daarna naar POST /api/locations/import.
 */
export type AddressImportPreview = {
  entries: AddressImportEntry[];
  /** Overgeslagen regels, met het regelnummer uit het bestand. */
  errors: { row: number; message: string }[];
  /** Aantal adressen zonder land in het bestand; die kregen `defaultCountry`. */
  countryAssumed: number;
};

/** Fout met een melding die de UI direct kan tonen. */
export class AddressImportError extends Error {}

export const ADDRESS_IMPORT_ACCEPT = ".xlsx,.csv";
export const ADDRESS_IMPORT_MAX_BYTES = 2 * 1024 * 1024;

/** Voorbeeldbestand om te downloaden (`;` en BOM zodat Nederlandse Excel het goed opent). */
export const ADDRESS_TEMPLATE_CSV =
  "\uFEFFNaam;Adres;Postcode;Plaats;Land;Notitie\r\nVoorbeeld Autobedrijf;Industrieweg 1;5928 AB;Venlo;NL;Melden bij de balie\r\n";

type Field = "name" | "address" | "house_number" | "postal_code" | "city" | "country_code" | "notes" | "lat" | "lng";

const HEADERS: Record<Field, string[]> = {
  name: ["naam", "bedrijf", "bedrijfsnaam", "locatie", "locatienaam", "relatie", "klant", "klantnaam", "name", "company", "companyname", "location", "firma", "firmenname", "kunde", "nom", "societe", "entreprise"],
  address: ["adres", "straat", "straatnaam", "straatenhuisnummer", "adresregel1", "address", "address1", "street", "streetaddress", "adresse", "strasse", "anschrift", "rue"],
  house_number: ["huisnummer", "huisnr", "nr", "nummer", "housenumber", "hausnummer", "hausnr"],
  postal_code: ["postcode", "pc", "zip", "zipcode", "postalcode", "plz", "postleitzahl", "codepostal"],
  city: ["plaats", "plaatsnaam", "stad", "woonplaats", "vestigingsplaats", "city", "town", "ort", "stadt", "ville"],
  country_code: ["land", "landcode", "country", "countrycode", "pays"],
  notes: ["notitie", "notities", "opmerking", "opmerkingen", "notes", "note", "remarks", "bemerkung", "notiz"],
  lat: ["lat", "latitude", "breedtegraad"],
  lng: ["lng", "lon", "long", "longitude", "lengtegraad"],
};

/** Kleine letters, zonder accenten, spaties en leestekens. */
const slug = (s: string) =>
  s.toLowerCase().replace(/ß/g, "ss").replace(/ł/g, "l").normalize("NFD").replace(/[^a-z0-9]/g, "");

const FIELD_BY_HEADER = new Map(
  (Object.entries(HEADERS) as [Field, string[]][]).flatMap(([field, names]) => names.map((n) => [n, field] as const)),
);

export const ADDRESS_COUNTRY_CODES =
  "AL AD AT BE BA BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM TR UA XK".split(" ");

/** Landnamen in NL/DE/EN/FR en in de eigen taal → landcode. */
const COUNTRY_BY_NAME = (() => {
  const map = new Map<string, string>();
  for (const locale of ["nl", "de", "en", "fr"]) {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    for (const code of ADDRESS_COUNTRY_CODES) map.set(slug(names.of(code) ?? code), code);
  }
  for (const code of ADDRESS_COUNTRY_CODES) map.set(code.toLowerCase(), code);
  const extra: Record<string, string> = {
    d: "DE", b: "BE", f: "FR", a: "AT", i: "IT", l: "LU", e: "ES",
    nld: "NL", deu: "DE", bel: "BE", fra: "FR", pol: "PL", aut: "AT", ita: "IT", esp: "ES", lux: "LU", che: "CH",
    holland: "NL", thenetherlands: "NL", tsjechie: "CZ", czechrepublic: "CZ", uk: "GB", engeland: "GB", england: "GB",
    greatbritain: "GB", grootbrittannie: "GB", polska: "PL", italia: "IT", espana: "ES", osterreich: "AT",
    danmark: "DK", sverige: "SE",
  };
  for (const [name, code] of Object.entries(extra)) map.set(name, code);
  return map;
})();

export function countryToCode(input: string): string | null {
  return COUNTRY_BY_NAME.get(slug(input)) ?? null;
}

/** CSV met `;`, `,` of tab, aanhalingstekens en regeleinden binnen een veld. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, "");
  // Alleen buiten aanhalingstekens tellen: `"Naam, bedrijf";Plaats` is een puntkommabestand.
  const firstLine = (src.split(/\r?\n/).find((l) => l.trim()) ?? "").replace(/"[^"]*"/g, "");
  const count = (d: string) => firstLine.split(d).length;
  const delimiter = [";", "\t", ","].reduce((best, d) => (count(d) > count(best) ? d : best));

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell === "") quoted = true;
    else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Excel in Nederland bewaart CSV vaak als Windows-1252 in plaats van UTF-8. */
function decodeText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

const toCoordinate = (s: string) => (s === "" ? undefined : Number(s.replace(",", ".")));

/** Rijen (eerste gevulde rij = kolomnamen) omzetten naar adressen. */
export function rowsToAddresses(rows: unknown[][], defaultCountry: string): AddressImportPreview {
  const cells = rows.map((r) => r.map((c) => (c === null || c === undefined ? "" : String(c).trim())));
  const headerIndex = cells.findIndex((r) => r.some(Boolean));
  if (headerIndex < 0) throw new AddressImportError("Dit bestand is leeg.");

  const columns = new Map<Field, number>();
  cells[headerIndex].forEach((header, i) => {
    const field = FIELD_BY_HEADER.get(slug(header));
    if (field && !columns.has(field)) columns.set(field, i);
  });
  if (!columns.has("city")) {
    throw new AddressImportError(
      'Zet op de eerste regel de kolomnamen, met in elk geval "Plaats". Herkend worden: Naam, Adres, Huisnummer, Postcode, Plaats, Land en Notitie.',
    );
  }

  const preview: AddressImportPreview = { entries: [], errors: [], countryAssumed: 0 };
  let filled = 0;
  cells.slice(headerIndex + 1).forEach((row, i) => {
    if (!row.some(Boolean)) return;
    if (++filled > ADDRESS_IMPORT_MAX_ROWS) {
      throw new AddressImportError(`Dit bestand heeft meer dan ${ADDRESS_IMPORT_MAX_ROWS} adressen. Splits het in delen.`);
    }
    const line = headerIndex + i + 2;
    const get = (f: Field) => row[columns.get(f) ?? -1] ?? "";
    const countryText = get("country_code");
    const country = countryText === "" ? defaultCountry : countryToCode(countryText);
    if (!country) {
      preview.errors.push({ row: line, message: `Onbekend land: ${countryText}` });
      return;
    }
    const result = addressImportEntrySchema.safeParse({
      name: get("name"),
      address: [get("address"), get("house_number")].filter(Boolean).join(" "),
      postal_code: get("postal_code"),
      city: get("city"),
      country_code: country,
      notes: get("notes"),
      lat: toCoordinate(get("lat")),
      lng: toCoordinate(get("lng")),
    });
    if (!result.success) {
      preview.errors.push({ row: line, message: describeIssue(result.error) });
      return;
    }
    preview.entries.push(result.data);
    if (countryText === "") preview.countryAssumed++;
  });
  if (filled === 0) throw new AddressImportError("Er staan geen adressen onder de kolomnamen.");
  return preview;
}

const FIELD_LABELS: Record<string, string> = {
  name: "Naam", address: "Adres", postal_code: "Postcode", city: "Plaats", country_code: "Land", notes: "Notitie", lat: "Coördinaten", lng: "Coördinaten",
};

function describeIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  const field = FIELD_LABELS[String(issue?.path[0])] ?? "Regel";
  if (issue?.path[0] === "city" && issue.code === "too_small") return "Plaats ontbreekt";
  return issue?.code === "too_big" && field !== "Coördinaten" ? `${field} is te lang` : `${field} klopt niet`;
}

export async function parseAddressFile(file: File, defaultCountry = "NL"): Promise<AddressImportPreview> {
  if (file.size > ADDRESS_IMPORT_MAX_BYTES) throw new AddressImportError("Dit bestand is te groot (maximaal 2 MB).");
  const name = file.name.toLowerCase();
  if (name.endsWith(".xls")) throw new AddressImportError("Sla dit oude Excel-bestand eerst op als .xlsx of .csv.");
  if (name.endsWith(".csv")) return rowsToAddresses(parseCsv(decodeText(await file.arrayBuffer())), defaultCountry);
  if (!name.endsWith(".xlsx")) throw new AddressImportError("Kies een Excel-bestand (.xlsx) of een CSV-bestand.");

  // Pas laden als iemand echt een Excel-bestand kiest.
  const { readSheet } = await import("read-excel-file/browser");
  let rows: unknown[][];
  try {
    rows = await readSheet(file);
  } catch {
    throw new AddressImportError("Dit Excel-bestand kan niet worden gelezen. Sla het opnieuw op als .xlsx of .csv.");
  }
  return rowsToAddresses(rows, defaultCountry);
}
