import { describe, expect, it } from "vitest";
import { createCatalog, vehicleCatalog, type RawCatalog } from "@/lib/vehicles/catalog";
import { vehicleCatalogQuerySchema } from "@/lib/validation/vehicle";

const catalog = createCatalog({
  generated_at: "2026-12-30",
  makes: {
    Volkswagen: {
      Golf: [
        ["Hatchback", 2012, 2020, 1300, 4260, 1800, 1450, 2640],
        ["Stationwagen", 2020, 2020, 1400, 4630, 1790, 0, 2690],
      ],
    },
    BMW: { "3-serie": [], "1-serie": [] },
  },
} satisfies RawCatalog);

describe("modellenlijst", () => {
  it("sorteert merken en modellen", () => {
    expect(catalog.makes()).toEqual(["BMW", "Volkswagen"]);
    expect(catalog.models("bmw")).toEqual(["1-serie", "3-serie"]);
  });

  it("geeft uitvoeringen, nieuwste eerst, met null voor onbekende maten", () => {
    const v = catalog.versions(" volkswagen ", "GOLF");
    expect(v.map((x) => x.label)).toEqual(["Stationwagen, 2020, 4,63 m lang", "Hatchback, 2012 t/m 2020, 4,26 m lang"]);
    expect(v[0]).toMatchObject({ weight_kg: 1400, length_mm: 4630, height_mm: null });
  });

  it("geeft lege lijsten bij onbekende namen, ook bij prototype-namen", () => {
    expect(catalog.models("constructor")).toEqual([]);
    expect(catalog.versions("Volkswagen", "__proto__")).toEqual([]);
    expect(catalog.versions("Onbekend", "Golf")).toEqual([]);
  });

  it("weigert een model zonder merk", () => {
    expect(vehicleCatalogQuerySchema.safeParse({ model: "Golf" }).success).toBe(false);
    expect(vehicleCatalogQuerySchema.safeParse({}).success).toBe(true);
  });

  it("bevat alleen waarden die het ritformulier accepteert", () => {
    const ranges = { weight_kg: [400, 15000], length_mm: [1500, 12000], width_mm: [1000, 3000], height_mm: [800, 4000] } as const;
    let count = 0;
    for (const make of vehicleCatalog.makes())
      for (const model of vehicleCatalog.models(make)) {
        const versions = vehicleCatalog.versions(make, model);
        expect(versions.length, `${make} ${model}`).toBeGreaterThan(0);
        for (const v of versions) {
          count++;
          expect(v.year_from).toBeLessThanOrEqual(v.year_to);
          for (const [field, [min, max]] of Object.entries(ranges)) {
            const value = v[field as keyof typeof ranges];
            if (value !== null && (value < min || value > max)) throw new Error(`${make} ${model}: ${field} = ${value}`);
          }
        }
      }
    expect(count).toBeGreaterThan(2500);
  });

  it("klopt voor bekende modellen", () => {
    const golf7 = vehicleCatalog.versions("Volkswagen", "Golf").find((v) => v.body_type === "Hatchback" && v.year_from === 2013);
    expect(golf7).toMatchObject({ length_mm: 4260, width_mm: 1790, height_mm: 1440 });
    expect(vehicleCatalog.versions("Tesla", "Model 3")[0]).toMatchObject({ length_mm: 4690, width_mm: 1850 });
  });
});
