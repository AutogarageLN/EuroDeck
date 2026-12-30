import { afterEach, describe, expect, it, vi } from "vitest";
import { geocodeAddress, parseGeographyPoint, roundForMap, searchPlaces } from "@/lib/locations/geocode";
import { ADDRESS_TEMPLATE_CSV, AddressImportError, countryToCode, parseAddressFile, parseCsv, rowsToAddresses } from "@/lib/locations/import-file";
import { availabilityExpiresAt, tripDatesSchema } from "@/lib/validation/availability";
import { addressImportSchema, locationUpdateSchema, rememberLocationSchema } from "@/lib/validation/location";

describe("adreslijst importeren", () => {
  it("het voorbeeldbestand is zelf te importeren", async () => {
    const p = await parseAddressFile(new File([ADDRESS_TEMPLATE_CSV], "adressen.csv"));
    expect(p).toEqual({
      entries: [{ name: "Voorbeeld Autobedrijf", address: "Industrieweg 1", postal_code: "5928 AB", city: "Venlo", country_code: "NL", notes: "Melden bij de balie" }],
      errors: [],
      countryAssumed: 0,
    });
    expect(addressImportSchema.safeParse({ entries: p.entries }).success).toBe(true);
  });

  it("CSV: aanhalingstekens, scheidingstekens en regeleinden in een veld", () => {
    expect(parseCsv('"Naam, bedrijf";Plaats\r\n"A ""B"";C";"Venlo\nZuid"\r\n')).toEqual([["Naam, bedrijf", "Plaats"], ['A "B";C', "Venlo\nZuid"]]);
    expect(parseCsv("naam,plaats\nX,Breda")).toEqual([["naam", "plaats"], ["X", "Breda"]]);
    expect(parseCsv("naam\tplaats\nX\t")).toEqual([["naam", "plaats"], ["X", ""]]);
  });

  it("CSV uit Excel in Windows-1252", async () => {
    const bytes = Uint8Array.from("Ort;Land\nM\xfcnchen;\xd6sterreich", (c) => c.charCodeAt(0));
    const p = await parseAddressFile(new File([bytes], "A.CSV"));
    expect(p.entries[0]).toMatchObject({ city: "München", country_code: "AT", name: "München" });
  });

  it("koppelt kolommen in andere talen, los huisnummer en getallen uit Excel", () => {
    const p = rowsToAddresses(
      [[], ["Firma", "Straße", "Hausnr.", "PLZ", "Ort", "Land"], ["BLG", "Senator-Borttscheller-Str.", 1, 27568, "Bremerhaven", "Deutschland"], [null, null]],
      "NL",
    );
    expect(p.entries).toEqual([
      { name: "BLG", address: "Senator-Borttscheller-Str. 1", postal_code: "27568", city: "Bremerhaven", country_code: "DE", notes: undefined },
    ]);
  });

  it("meldt foute regels met regelnummer en houdt de goede", () => {
    const p = rowsToAddresses([["Naam", "Plaats", "Land"], ["A1", "Venlo", ""], ["B1", "", "NL"], ["C1", "Parijs", "Narnia"]], "BE");
    expect(p.entries).toMatchObject([{ name: "A1", country_code: "BE" }]);
    expect(p.countryAssumed).toBe(1);
    expect(p.errors).toEqual([{ row: 3, message: "Plaats ontbreekt" }, { row: 4, message: "Onbekend land: Narnia" }]);
  });

  it("weigert bestanden zonder kolomnamen, lege, te lange en verkeerde bestanden", async () => {
    expect(() => rowsToAddresses([["Jansen", "Venlo"]], "NL")).toThrow(AddressImportError);
    expect(() => rowsToAddresses([], "NL")).toThrow("leeg");
    expect(() => rowsToAddresses([["Plaats"], ...Array.from({ length: 1001 }, () => ["Venlo"])], "NL")).toThrow("1000");
    await expect(parseAddressFile(new File(["x"], "a.pdf"))).rejects.toThrow(AddressImportError);
    await expect(parseAddressFile(new File(["x"], "a.xls"))).rejects.toThrow(".xlsx");
  });

  it("landnamen", () => {
    expect(["Nederland", "germany", "Belgique", "Polen", "Tsjechië", "nl", "D", "Česko", "x"].map(countryToCode)).toEqual(["NL", "DE", "BE", "PL", "CZ", "NL", "DE", null, null]);
  });
});

describe("adresboek-schemas", () => {
  it("onthouden kan met alleen een plaats, maar niet met onbekende velden", () => {
    expect(rememberLocationSchema.parse({ city: " Venlo ", country_code: "nl" })).toEqual({ city: "Venlo", country_code: "NL", address: "" });
    expect(rememberLocationSchema.safeParse({ city: "Venlo", country_code: "NL", owner_id: "x" }).success).toBe(false);
  });
  it("wijzigen raakt alleen meegestuurde velden", () => {
    expect(locationUpdateSchema.parse({ name: "BCA" })).toEqual({ name: "BCA" });
    expect(locationUpdateSchema.parse({ notes: "" })).toEqual({ notes: null });
    expect(locationUpdateSchema.safeParse({}).success).toBe(false);
  });
});

describe("vrij intypen", () => {
  afterEach(() => vi.unstubAllGlobals());
  const nl = { id: "country.1", text: "Nederland", short_code: "nl" };
  const stub = (features: unknown[]) => {
    const f = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ features })));
    vi.stubGlobal("fetch", f);
    return f;
  };

  it("adres en dorp geven allebei een kort label voor de kaart", async () => {
    stub([
      { id: "address.1", text: "Industrieweg", address: "1", place_name: "Industrieweg 1, 5928 AB Venlo, Nederland", center: [6.1, 51.4], context: [{ id: "postcode.1", text: "5928 AB" }, { id: "place.1", text: "Venlo" }, nl] },
      { id: "locality.1", text: "Tegelen", place_name: "Tegelen, Venlo, Nederland", center: [6.14, 51.34], context: [{ id: "place.1", text: "Venlo" }, nl] },
      { id: "place.9", text: "Zonder land", place_name: "?", center: [0, 0] },
    ]);
    const r = await searchPlaces("Industrieweg", "tok");
    expect(r).toHaveLength(2);
    expect(r[0]).toMatchObject({ mapLabel: "Venlo, NL", address: "Industrieweg 1", postal_code: "5928 AB", lat: 51.4, lng: 6.1 });
    expect(r[1]).toMatchObject({ mapLabel: "Tegelen, NL", address: "", city: "Tegelen" });
  });

  it("adresboekregel: zoekt binnen het land en houdt de eigen plaatsnaam", async () => {
    const f = stub([{ id: "place.1", text: "Cologne", place_name: "Cologne", center: [6.9, 50.9], context: [{ id: "country.2", short_code: "de" }] }]);
    expect(await geocodeAddress({ address: "Weg 1; hal 2", city: "Keulen", country_code: "DE" }, "tok")).toMatchObject({ mapLabel: "Keulen, DE", lat: 50.9 });
    expect(String(f.mock.calls[0][0])).toContain("country=de");
    expect(String(f.mock.calls[0][0])).not.toContain("%3B");
  });

  it("te kort = geen aanvraag, fout bij Mapbox = fout", async () => {
    const f = stub([]);
    expect(await searchPlaces("V", "tok")).toEqual([]);
    expect(f).not.toHaveBeenCalled();
    expect(await geocodeAddress("bestaat niet", "tok")).toBeNull();
    vi.stubGlobal("fetch", async () => new Response("", { status: 429 }));
    await expect(searchPlaces("Venlo", "tok")).rejects.toThrow("429");
  });

  it("leest het opgeslagen kaartpunt terug", () => {
    // ST_AsHEXEWKB van POINT(6.1724 51.3704), SRID 4326
    expect(parseGeographyPoint("0101000020E6100000545227A089B018401D38674469AF4940")).toEqual({ lng: 6.1724, lat: 51.3704 });
    expect(parseGeographyPoint(null)).toBeNull();
    expect(parseGeographyPoint("zz")).toBeNull();
    expect(roundForMap({ lat: 51.37041, lng: 6.17249 })).toEqual({ lat: 51.37, lng: 6.17 });
  });
});

describe("vertrek- en aankomstdatum", () => {
  const now = new Date("2026-12-30T12:00:00Z");
  const exp = (d: object) => availabilityExpiresAt({ hours: 24, ...d }, now);

  it("datums zijn los in te vullen, aankomst niet vóór vertrek", () => {
    expect(tripDatesSchema.parse({ departure_date: "", arrival_date: "2027-01-05" })).toEqual({ arrival_date: "2027-01-05" });
    expect(tripDatesSchema.safeParse({ departure_date: "2027-01-05", arrival_date: "2027-01-05" }).success).toBe(true);
    expect(tripDatesSchema.safeParse({ departure_date: "2027-01-05", arrival_date: "2027-01-04" }).success).toBe(false);
    expect(tripDatesSchema.safeParse({ departure_date: "05-01-2027" }).success).toBe(false);
  });

  it("pin blijft staan tot en met de vertrekdag, minimaal de gekozen uren", () => {
    expect(exp({})).toBe("2026-12-31T12:00:00.000Z");
    expect(exp({ departure_date: "2027-01-06", arrival_date: "2027-01-08" })).toBe("2027-01-06T22:59:59.000Z");
    expect(exp({ departure_date: "2026-12-30" })).toBe("2026-12-31T12:00:00.000Z");
    expect(exp({ departure_date: "2026-12-29", arrival_date: "2027-01-02" })).toBe("2027-01-02T22:59:59.000Z");
    expect(exp({ arrival_date: "2027-01-02" })).toBe("2027-01-02T22:59:59.000Z");
    expect(exp({ departure_date: "2029-01-01" })).toBe("2027-02-28T12:00:00.000Z");
  });
});
