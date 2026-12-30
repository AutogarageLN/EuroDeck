/**
 * Modellenlijst: merk → model → hoofduitvoering met standaardgewicht en -maten.
 *
 * De gegevens staan als vast bestand in de repo (`catalog-data.json`), gemaakt met
 * `scripts/build-vehicle-catalog.mjs` uit openbare CC0-gegevens. Opzoeken hangt dus
 * niet af van een externe dienst. Waarden zijn typische waarden per uitvoering, geen
 * gegevens van één specifieke auto: de gebruiker moet ze altijd kunnen aanpassen.
 */
import rawCatalog from "./catalog-data.json";

/** Compacte rij, zie `scripts/build-vehicle-catalog.mjs`. 0 = onbekend. */
type RawVersion = [
  body: string,
  yearFrom: number,
  yearTo: number,
  weightKg: number,
  lengthMm: number,
  widthMm: number,
  heightMm: number,
  wheelbaseMm: number,
];
export type RawCatalog = {
  generated_at: string;
  makes: Record<string, Record<string, RawVersion[]>>;
};

export type CatalogVersion = {
  /** Stabiel binnen één versie van de lijst; niet opslaan bij een rit. */
  id: string;
  /** Klaar om te tonen, bijv. "Stationwagen, 2013 t/m 2020, 4,57 m lang" */
  label: string;
  body_type: string | null;
  year_from: number;
  year_to: number;
  /** Rijklaar gewicht, past op `weight_kg` van een rit. */
  weight_kg: number | null;
  length_mm: number | null;
  width_mm: number | null;
  height_mm: number | null;
  wheelbase_mm: number | null;
};

const byName = (a: string, b: string) => a.localeCompare(b, "nl", { numeric: true, sensitivity: "base" });
const key = (v: string) => v.trim().toLocaleLowerCase("nl");
const known = (n: number) => (n > 0 ? n : null);

/** Hoofdletterongevoelig; `Object.keys` voorkomt treffers op prototype-namen. */
function findKey(record: Record<string, unknown>, name: string): string | undefined {
  const wanted = key(name);
  return Object.keys(record).find((k) => key(k) === wanted);
}

export function createCatalog(raw: RawCatalog) {
  const modelsOf = (make: string) => {
    const k = findKey(raw.makes, make);
    return k === undefined ? undefined : raw.makes[k];
  };

  return {
    makes: (): string[] => Object.keys(raw.makes).sort(byName),

    /** Onbekend merk → lege lijst; de gebruiker typt dan zelf. */
    models: (make: string): string[] => Object.keys(modelsOf(make) ?? {}).sort(byName),

    /** Nieuwste uitvoering eerst. */
    versions: (make: string, model: string): CatalogVersion[] => {
      const models = modelsOf(make);
      const k = models && findKey(models, model);
      if (!models || k === undefined) return [];
      return models[k]
        .map((v, i) => toVersion(v, i))
        .sort((a, b) => b.year_to - a.year_to || b.year_from - a.year_from || byName(a.label, b.label));
    },
  };
}

function toVersion(v: RawVersion, index: number): CatalogVersion {
  const [body, from, to, weight, length, width, height, wheelbase] = v;
  const parts = [body, from === to ? String(from) : `${from} t/m ${to}`];
  // Lengte onderscheidt uitvoeringen met dezelfde carrosserie (korte en lange bestelwagen).
  if (length > 0) parts.push(`${(length / 1000).toFixed(2).replace(".", ",")} m lang`);
  return {
    id: String(index),
    label: parts.filter(Boolean).join(", "),
    body_type: body || null,
    year_from: from,
    year_to: to,
    weight_kg: known(weight),
    length_mm: known(length),
    width_mm: known(width),
    height_mm: known(height),
    wheelbase_mm: known(wheelbase),
  };
}

export const vehicleCatalog = createCatalog(rawCatalog as unknown as RawCatalog);
