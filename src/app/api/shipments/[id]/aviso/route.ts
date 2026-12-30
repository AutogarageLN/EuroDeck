import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { authorizationVerifyUrl } from "@/lib/app-url";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { buildAvisoEmail } from "@/lib/aviso";
import { loadParties, loadShipmentForParticipant, type ShipmentAccess } from "@/lib/documents/access";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import { evaluateAvisoTiming, type OpeningHours } from "@/lib/locations/opening-hours";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser, type AuthContext } from "@/lib/supabase/auth";
import { avisoRequestSchema } from "@/lib/validation/aviso";
import { uuidSchema } from "@/lib/validation/common";
import { parseJsonBody } from "@/lib/validation/http";
import type { LocationRow, ShipmentRow, TransportDocumentRow } from "@/types/database";

export const runtime = "nodejs";

type AvisoLocation = Pick<
  LocationRow,
  "id" | "name" | "timezone" | "opening_hours" | "aviso_hours" | "aviso_email" | "planning_url" | "pickup_code_required" | "pickup_code_hint"
>;

/**
 * Locatie van het ophaalpunt. Leest met de service role omdat een privé-locatie van de
 * dealer via RLS niet zichtbaar is voor de vervoerder; alleen aangeroepen NA de
 * deelnemerscontrole en alleen aviso-velden (CLAUDE.md regel 2). Een privé-locatie telt
 * alleen als die van de dealer van deze rit is, nooit van een ander autobedrijf.
 */
async function loadPickupLocation(shipment: ShipmentRow): Promise<AvisoLocation | null> {
  if (!shipment.pickup_location_id) return null;
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("locations")
    .select("id, name, timezone, opening_hours, aviso_hours, aviso_email, planning_url, pickup_code_required, pickup_code_hint")
    .eq("id", shipment.pickup_location_id)
    .or(`owner_id.is.null,owner_id.eq.${shipment.dealer_id}`)
    .maybeSingle();
  return data ?? null;
}

/** Laatste niet-ingetrokken afhaalmachtiging van de rit (RLS: deelnemers). */
async function loadLatestAuthorization(ctx: AuthContext, shipmentId: string): Promise<TransportDocumentRow | null> {
  const { data } = await ctx.supabase
    .from("transport_documents")
    .select("*")
    .eq("shipment_id", shipmentId)
    .eq("doc_type", "authorization")
    .is("revoked_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

function suggestedRecipients(shipment: ShipmentRow, location: AvisoLocation | null): string[] {
  const r = location?.aviso_email ?? shipment.pickup_contact_email ?? null;
  return r ? [r.toLowerCase()] : [];
}

async function loadContext(request: Request, params: Promise<{ id: string }>) {
  const auth = await requireUser();
  if (!auth.ok) return { ok: false as const, response: auth.response };
  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return { ok: false as const, response: apiError(400, "invalid_request", "Ongeldig rit-ID.") };
  const access = await loadShipmentForParticipant(auth.ctx, id.data);
  if (!access) return { ok: false as const, response: notFoundOrForbidden("Rit") };
  return { ok: true as const, ctx: auth.ctx, access };
}

/**
 * GET /api/shipments/[id]/aviso
 * Voor het aviso-venster direct na acceptatie: voorinvulling + historie.
 * 200 → { suggested_recipients, location, authorization, avisos }
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const loaded = await loadContext(request, params);
  if (!loaded.ok) return loaded.response;
  const { ctx, access } = loaded;
  const { shipment } = access;

  try {
    const [location, auth, avisos] = await Promise.all([
      loadPickupLocation(shipment),
      loadLatestAuthorization(ctx, shipment.id),
      ctx.supabase.from("shipment_avisos").select("*").eq("shipment_id", shipment.id).order("created_at", { ascending: false }),
    ]);
    return NextResponse.json({
      suggested_recipients: suggestedRecipients(shipment, location),
      location,
      authorization: auth
        ? {
            document_id: auth.id,
            doc_number: auth.doc_number,
            truck_plate: auth.auth_truck_plate,
            driver_full_name: auth.auth_driver_full_name,
          }
        : null,
      avisos: avisos.data ?? [],
    });
  } catch (err) {
    return serverError("aviso: GET", err);
  }
}

/**
 * POST /api/shipments/[id]/aviso
 * Body: { planned_pickup_at, language?, recipients?, truck_plate?, driver_full_name?, note?, force? }
 * Bedoeld om direct na `accept_fixed_shipment` / `accept_offer` aan te roepen (rit = matched).
 * 201 → { aviso_id, status: "sent", recipients, timing, planning_url }
 * 400 ongeldig of tijdstip in het verleden · 401 · 403 geen deelnemer
 * 409 invalid_status | aviso_too_late | location_closed (met `timing`; opnieuw met force:true)
 * 422 no_recipient · 502 Resend-fout (wel gelogd) · 503 e-mail niet geconfigureerd
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const loaded = await loadContext(request, params);
  if (!loaded.ok) return loaded.response;
  const { ctx, access } = loaded;
  return sendAviso(request, ctx, access);
}

async function sendAviso(request: Request, ctx: AuthContext, access: ShipmentAccess): Promise<NextResponse> {
  const parsed = await parseJsonBody(request, avisoRequestSchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;
  const { shipment } = access;

  if (shipment.status !== "matched" || !shipment.transporter_id) {
    return apiError(409, "invalid_status", "Een aviso kan alleen voor een geaccepteerde rit die nog niet geladen is.");
  }
  const now = new Date();
  const planned = new Date(body.planned_pickup_at);
  if (planned.getTime() <= now.getTime()) {
    return apiError(400, "invalid_request", "De geplande ophaaltijd moet in de toekomst liggen.");
  }
  if (!isEmailConfigured()) {
    return apiError(503, "email_not_configured", "E-mail is nog niet geconfigureerd (RESEND_API_KEY / RESEND_FROM_EMAIL).");
  }

  try {
    const location = await loadPickupLocation(shipment);
    const timeZone = location?.timezone ?? "Europe/Amsterdam";
    const timing = evaluateAvisoTiming({
      now,
      plannedPickupAt: planned,
      avisoHours: location?.aviso_hours,
      openingHours: (location?.opening_hours as OpeningHours | null) ?? null,
      timeZone,
    });
    if (!body.force && timing.too_late) {
      return NextResponse.json(
        {
          error: `Deze locatie vraagt ${timing.required_hours} uur aanmeldtermijn; de geplande ophaling is over ${timing.lead_hours} uur.`,
          code: "aviso_too_late",
          timing,
        },
        { status: 409 },
      );
    }
    if (!body.force && timing.open_state === "closed") {
      return NextResponse.json(
        { error: "De locatie is op het geplande tijdstip gesloten volgens de openingstijden.", code: "location_closed", timing },
        { status: 409 },
      );
    }

    const recipients = [...new Set((body.recipients ?? suggestedRecipients(shipment, location)).map((r) => r.trim().toLowerCase()))];
    if (recipients.length === 0) {
      return apiError(422, "no_recipient", "Geen aviso-adres bekend voor deze locatie. Vul een ontvanger in.");
    }

    const [{ dealer, transporter }, authorization] = await Promise.all([
      loadParties(ctx, shipment),
      loadLatestAuthorization(ctx, shipment.id),
    ]);
    const me = access.role === "dealer" ? dealer : transporter;
    const origin = new URL(request.url).origin;
    const truckPlate = body.truck_plate ?? authorization?.auth_truck_plate ?? null;
    const driverFullName = body.driver_full_name ?? authorization?.auth_driver_full_name ?? null;

    const mail = buildAvisoEmail({
      language: body.language,
      referenceCode: shipment.reference_code,
      plannedPickupAt: planned.toISOString(),
      timeZone,
      locationName: location?.name ?? shipment.pickup_company,
      vehicle: { make: shipment.make, model: shipment.model, licensePlate: shipment.license_plate, vin: shipment.vin },
      pickupReference: shipment.pickup_reference ?? null,
      carrierCompany: transporter?.company_name ?? "—",
      principalCompany: dealer?.company_name ?? "—",
      truckPlate,
      driverFullName,
      authorization: authorization
        ? {
            docNumber: authorization.doc_number,
            verifyUrl: authorization.verification_token && authorization.source !== "uploaded" ? authorizationVerifyUrl(authorization.verification_token, origin) : null,
          }
        : null,
      note: body.note ?? null,
    });

    const idempotencyKey =
      "aviso-" +
      createHash("sha256")
        .update([shipment.id, planned.toISOString(), recipients.join(","), truckPlate ?? "", driverFullName ?? ""].join("|"))
        .digest("hex")
        .slice(0, 40);

    const result = await sendEmail({ to: recipients, ...mail, replyTo: me?.email ?? null, idempotencyKey });

    const { data: row, error: insErr } = await ctx.supabase
      .from("shipment_avisos")
      .insert({
        shipment_id: shipment.id,
        location_id: location?.id ?? null,
        authorization_document_id: authorization?.id ?? null,
        sent_by: ctx.user.id,
        language: body.language,
        recipients,
        planned_pickup_at: planned.toISOString(),
        truck_plate: truckPlate,
        driver_full_name: driverFullName,
        note: body.note ?? null,
        status: result.ok ? "sent" : "failed",
        provider_message_id: result.ok ? result.id : null,
        error_message: result.ok ? null : result.message.slice(0, 500),
      })
      .select("id")
      .single();
    if (insErr) console.error("[api] aviso: log insert mislukt", insErr);

    if (!result.ok) {
      return apiError(502, "email_failed", `Versturen van de aviso is mislukt: ${result.message}`);
    }
    return NextResponse.json(
      { aviso_id: row?.id ?? null, status: "sent", recipients, timing, planning_url: location?.planning_url ?? null },
      { status: 201 },
    );
  } catch (err) {
    return serverError("aviso: POST", err);
  }
}
