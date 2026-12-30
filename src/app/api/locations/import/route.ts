import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/api/respond";
import { requireUser } from "@/lib/supabase/auth";
import { parseJsonBody } from "@/lib/validation/http";
import { addressImportSchema } from "@/lib/validation/location";

/**
 * POST /api/locations/import — adressen in één keer aan het eigen adresboek toevoegen.
 * Body: { entries: AddressImportEntry[] } (max 1000; het bestand lezen doet de browser met `parseAddressFile`)
 * 200 → { inserted, skipped } (skipped = stond er al in)
 * 400 ongeldig (niets opgeslagen) · 401 · 409 address_book_full
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody(request, addressImportSchema);
  if (!parsed.ok) return parsed.response;

  const { data, error } = await auth.ctx.supabase.rpc("import_locations", { p_items: parsed.data.entries });
  if (error?.message.includes("address_book_full")) {
    return apiError(409, "address_book_full", "Je adresboek kan maximaal 5.000 adressen bevatten. Er is niets toegevoegd.");
  }
  if (error || !data?.[0]) return serverError("locations: import", error);

  return NextResponse.json(data[0]);
}
