import { NextResponse, type NextRequest } from "next/server";
import { apiError, serverError } from "@/lib/api/respond";
import { requireUser } from "@/lib/supabase/auth";
import { toEwktPoint } from "@/lib/validation/common";
import { parseJsonBody, parseSearchParams } from "@/lib/validation/http";
import { locationCreateSchema, locationSearchQuerySchema } from "@/lib/validation/location";

/**
 * GET /api/locations?q=bremer&country=DE&lat=53.5&lng=8.6&radius_km=100&type=compound&limit=20
 * 200 → { locations: LocationSearchResult[] }  (publieke catalogus + eigen locaties)
 * 400 ongeldige query · 401 geen sessie
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const parsed = parseSearchParams(request.nextUrl.searchParams, locationSearchQuerySchema);
  if (!parsed.ok) return parsed.response;
  const q = parsed.data;

  const { data, error } = await auth.ctx.supabase.rpc("search_locations", {
    p_query: q.q ?? null,
    p_country: q.country ?? null,
    p_lat: q.lat ?? null,
    p_lng: q.lng ?? null,
    p_radius_m: q.radius_km !== undefined ? q.radius_km * 1000 : null,
    p_type: q.type ?? null,
    p_limit: q.limit ?? 20,
  });
  if (error) return serverError("locations: search", error);

  return NextResponse.json({ locations: data ?? [] }, { headers: { "Cache-Control": "private, max-age=60" } });
}

/**
 * POST /api/locations — eigen (privé) ophaal-/afleverlocatie opslaan.
 * Body: LocationCreate (zie src/lib/validation/location.ts)
 * 201 → { location_id }
 * 400 ongeldig · 401 geen sessie · 409 dubbel (zelfde naam + adres)
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const parsed = await parseJsonBody(request, locationCreateSchema);
  if (!parsed.ok) return parsed.response;
  const b = parsed.data;

  const { data: existing } = await supabase
    .from("locations")
    .select("id")
    .eq("owner_id", user.id)
    .ilike("name", b.name)
    .ilike("address", b.address)
    .maybeSingle();
  if (existing) return apiError(409, "duplicate_location", "Je hebt deze locatie al opgeslagen.");

  const { data, error } = await supabase
    .from("locations")
    .insert({
      owner_id: user.id,
      location_type: b.location_type,
      name: b.name,
      operator: b.operator ?? null,
      address: b.address,
      postal_code: b.postal_code ?? null,
      city: b.city,
      country_code: b.country_code,
      location: b.lat !== undefined && b.lng !== undefined ? toEwktPoint(b.lat, b.lng) : null,
      timezone: b.timezone,
      opening_hours: b.opening_hours ?? null,
      aviso_hours: b.aviso_hours ?? null,
      aviso_email: b.aviso_email ?? null,
      planning_url: b.planning_url ?? null,
      pickup_code_required: b.pickup_code_required,
      pickup_code_hint: b.pickup_code_hint ?? null,
      notes: b.notes ?? null,
    })
    .select("id")
    .single();
  if (error || !data) return serverError("locations: insert", error);

  return NextResponse.json({ location_id: data.id }, { status: 201 });
}
