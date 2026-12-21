import { NextResponse, type NextRequest } from "next/server";
import { lookupRdw } from "@/lib/rdw";
import { requireUser } from "@/lib/supabase/auth";
import { parseSearchParams } from "@/lib/validation/http";
import { rdwQuerySchema } from "@/lib/validation/rdw";

/**
 * GET /api/rdw?plate=XX123Y[&country=NL]
 * 200 → { found: true, plate, make, model, kerb_weight_kg, mass_ready_kg, max_mass_kg,
 *         length_mm, width_mm, height_mm, wheelbase_mm, vehicle_type, body_type, color,
 *         fuel_type, first_registration }   (onbekende waarden zijn null)
 * 200 → { found: false, plate }   (buitenlands/onbekend kenteken of RDW onbereikbaar; nooit 500)
 * 400 → ongeldige query, 401 → geen sessie
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const parsed = parseSearchParams(request.nextUrl.searchParams, rdwQuerySchema);
  if (!parsed.ok) return parsed.response;
  const { plate, country } = parsed.data;

  const result = country === "NL" ? await lookupRdw(plate) : { found: false as const, plate };

  return NextResponse.json(result, {
    headers: { "Cache-Control": "private, max-age=3600" },
  });
}
