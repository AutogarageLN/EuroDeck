import { NextResponse, type NextRequest } from "next/server";
import { requireUser } from "@/lib/supabase/auth";
import { vehicleCatalog } from "@/lib/vehicles/catalog";
import { parseSearchParams } from "@/lib/validation/http";
import { vehicleCatalogQuerySchema } from "@/lib/validation/vehicle";

/**
 * GET /api/vehicles/catalog                        → { makes: string[] }
 * GET /api/vehicles/catalog?make=Volkswagen        → { models: string[] }
 * GET /api/vehicles/catalog?make=...&model=Golf    → { versions: CatalogVersion[] }
 * Onbekend merk of model → 200 met lege lijst. 400 → ongeldige query, 401 → geen sessie.
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const parsed = parseSearchParams(request.nextUrl.searchParams, vehicleCatalogQuerySchema);
  if (!parsed.ok) return parsed.response;
  const { make, model } = parsed.data;

  const body = !make
    ? { makes: vehicleCatalog.makes() }
    : !model
      ? { models: vehicleCatalog.models(make) }
      : { versions: vehicleCatalog.versions(make, model) };

  return NextResponse.json(body, { headers: { "Cache-Control": "private, max-age=86400" } });
}
