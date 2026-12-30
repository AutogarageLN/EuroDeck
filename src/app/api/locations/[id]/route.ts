import { NextResponse } from "next/server";
import { notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { requireUser } from "@/lib/supabase/auth";
import { uuidSchema } from "@/lib/validation/common";
import { parseJsonBody } from "@/lib/validation/http";
import { locationUpdateSchema } from "@/lib/validation/location";

type Params = { params: Promise<{ id: string }> };

/**
 * PATCH /api/locations/[id] — eigen adres wijzigen.
 * 200 → { location_id } · 400 · 401 · 403 not_found_or_forbidden (ook voor de openbare catalogus)
 */
export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return notFoundOrForbidden("Adres");
  const parsed = await parseJsonBody(request, locationUpdateSchema);
  if (!parsed.ok) return parsed.response;
  const b = parsed.data;

  // Een ander adres maakt het oude kaartpunt ongeldig.
  const moved = b.address !== undefined || b.postal_code !== undefined || b.city !== undefined || b.country_code !== undefined;
  const { data, error } = await supabase
    .from("locations")
    .update(moved ? { ...b, location: null } : b)
    .eq("id", id.data)
    .eq("owner_id", user.id)
    .select("id")
    .maybeSingle();
  if (error) return serverError("locations: update", error);
  if (!data) return notFoundOrForbidden("Adres");

  return NextResponse.json({ location_id: data.id });
}

/**
 * DELETE /api/locations/[id] — eigen adres verwijderen. Ritten houden hun eigen adresvelden.
 * 200 → { location_id } · 401 · 403 not_found_or_forbidden
 */
export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return notFoundOrForbidden("Adres");
  const { data, error } = await supabase
    .from("locations")
    .delete()
    .eq("id", id.data)
    .eq("owner_id", user.id)
    .select("id")
    .maybeSingle();
  if (error) return serverError("locations: delete", error);
  if (!data) return notFoundOrForbidden("Adres");

  return NextResponse.json({ location_id: data.id });
}
