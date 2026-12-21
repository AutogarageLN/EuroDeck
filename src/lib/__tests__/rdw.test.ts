import { describe, expect, it, vi } from "vitest";
import { lookupRdw, parseRdwDate } from "@/lib/rdw";

function fakeFetch(vehicles: unknown, fuels: unknown = []) {
  return vi.fn(async (url: string | URL | Request) => {
    const body = String(url).includes("m9d7-ebf2") ? vehicles : fuels;
    return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
}

describe("lookupRdw", () => {
  it("mapt een gevonden NL-kenteken", async () => {
    const f = fakeFetch(
      [{ kenteken: "XX123Y", merk: "VOLKSWAGEN", handelsbenaming: "GOLF", massa_ledig_voertuig: "1205", lengte: "426", datum_eerste_toelating: "20150617" }],
      [{ brandstof_volgnummer: "1", brandstof_omschrijving: "Benzine" }],
    );
    const r = await lookupRdw("xx-123-y", { fetchImpl: f });
    expect(r).toEqual({
      found: true,
      plate: "XX123Y",
      make: "Volkswagen",
      model: "GOLF",
      kerb_weight_kg: 1205,
      length_mm: 4260,
      width_mm: null,
      height_mm: null,
      wheelbase_mm: null,
      mass_ready_kg: null,
      max_mass_kg: null,
      vehicle_type: null,
      body_type: null,
      color: null,
      fuel_type: "Benzine",
      first_registration: "2015-06-17",
    });
    expect(String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain("kenteken=XX123Y");
  });

  it("mapt massa, afmetingen, soort, inrichting en kleur", async () => {
    const f = fakeFetch([
      {
        kenteken: "ZB123X",
        merk: "MERCEDES-BENZ",
        handelsbenaming: "SPRINTER",
        massa_ledig_voertuig: "2050",
        massa_rijklaar: "2150",
        toegestane_maximum_massa_voertuig: "3500",
        lengte: "593",
        breedte: "202",
        hoogte_voertuig: "277",
        wielbasis: "366",
        voertuigsoort: "Bedrijfsauto",
        inrichting: "gesloten opbouw",
        eerste_kleur: "WIT",
      },
    ]);
    const r = await lookupRdw("ZB-123-X", { fetchImpl: f });
    expect(r).toMatchObject({
      found: true,
      make: "Mercedes-benz",
      kerb_weight_kg: 2050,
      mass_ready_kg: 2150,
      max_mass_kg: 3500,
      length_mm: 5930,
      width_mm: 2020,
      height_mm: 2770,
      wheelbase_mm: 3660,
      vehicle_type: "Bedrijfsauto",
      body_type: "gesloten opbouw",
      color: "Wit",
    });
  });

  it("0-waarden en 'Niet geregistreerd' worden null", async () => {
    const f = fakeFetch([{ merk: "FIAT", breedte: "0", hoogte_voertuig: "", eerste_kleur: "Niet geregistreerd", inrichting: "N.v.t." }]);
    const r = await lookupRdw("AB123C", { fetchImpl: f });
    expect(r).toMatchObject({ found: true, width_mm: null, height_mm: null, color: null, body_type: null });
  });

  it("onbekend kenteken → found:false", async () => {
    expect(await lookupRdw("ZZ999Z", { fetchImpl: fakeFetch([]) })).toEqual({ found: false, plate: "ZZ999Z" });
  });

  it("buitenlands kenteken → found:false", async () => {
    // FG442KP (FR) heeft 7 tekens: geen NL-formaat, RDW wordt niet aangeroepen.
    const f = fakeFetch([]);
    expect(await lookupRdw("FG-442-KP", { fetchImpl: f })).toEqual({ found: false, plate: "FG442KP" });
    expect(f).not.toHaveBeenCalled();
    // MBE882 (DE) lijkt op NL-formaat: RDW wordt gevraagd en kent hem niet.
    expect(await lookupRdw("M-BE-882", { fetchImpl: f })).toEqual({ found: false, plate: "MBE882" });
  });

  it("netwerkfout of 500 → found:false, nooit throw", async () => {
    const boom = vi.fn(async () => {
      throw new Error("ECONNRESET");
    }) as unknown as typeof fetch;
    await expect(lookupRdw("XX123Y", { fetchImpl: boom })).resolves.toEqual({ found: false, plate: "XX123Y" });
    const err500 = vi.fn(async () => new Response("oops", { status: 500 })) as unknown as typeof fetch;
    await expect(lookupRdw("XX123Y", { fetchImpl: err500 })).resolves.toEqual({ found: false, plate: "XX123Y" });
  });

  it("lege of rare invoer gooit niet", async () => {
    await expect(lookupRdw("", { fetchImpl: fakeFetch([]) })).resolves.toEqual({ found: false, plate: "" });
  });

  it("parseRdwDate", () => {
    expect(parseRdwDate("20150617")).toBe("2015-06-17");
    expect(parseRdwDate("2015")).toBeNull();
  });
});
