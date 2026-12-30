import { NextResponse, type NextRequest } from "next/server";
import { serverError } from "@/lib/api/respond";
import { requireUser } from "@/lib/supabase/auth";
import { parseSearchParams } from "@/lib/validation/http";
import { addressBookQuerySchema } from "@/lib/validation/location";

/**
 * GET /api/locations/own?limit=1000&offset=0 — het eigen adresboek, laatst gebruikt eerst.
 * 200 → { entries: AddressBookEntry[], total } · 400 · 401
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const parsed = parseSearchParams(request.nextUrl.searchParams, addressBookQuerySchema);
  if (!parsed.ok) return parsed.response;
  const { limit, offset } = parsed.data;

  const { data, error, count } = await supabase
    .from("locations")
    .select("id, name, address, postal_code, city, country_code, notes, last_used_at, created_at", { count: "exact" })
    .eq("owner_id", user.id)
    .order("last_used_at", { ascending: false, nullsFirst: false })
    .order("name")
    .order("id")
    .range(offset, offset + limit - 1);
  if (error) return serverError("locations: own", error);

  return NextResponse.json({ entries: data ?? [], total: count ?? 0 }, { headers: { "Cache-Control": "private, no-store" } });
}
