import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/api/respond";
import { requireUser } from "@/lib/supabase/auth";
import { parseJsonBody } from "@/lib/validation/http";
import { rememberLocationSchema } from "@/lib/validation/location";

/**
 * POST /api/locations/remember — een gebruikt adres bewaren, of bovenaan zetten als het er al in staat.
 * Body: { name?, address?, postal_code?, city, country_code }
 * 200 → { location_id, created } · 400 · 401 · 409 address_book_full
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request, rememberLocationSchema);
  if (!parsed.ok) return parsed.response;
  const b = parsed.data;

  const { data, error } = await auth.ctx.supabase.rpc("remember_location", {
    p_name: b.name && b.name.length >= 2 ? b.name : null,
    p_address: b.address,
    p_postal_code: b.postal_code ?? null,
    p_city: b.city,
    p_country: b.country_code,
  });
  if (error?.message.includes("address_book_full")) {
    return apiError(409, "address_book_full", "Je adresboek is vol (maximaal 5.000 adressen).");
  }
  if (error || !data?.[0]) return serverError("locations: remember", error);

  return NextResponse.json(data[0]);
}
