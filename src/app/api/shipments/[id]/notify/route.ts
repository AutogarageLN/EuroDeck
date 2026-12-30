import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden } from "@/lib/api/respond";
import { getAppUrl } from "@/lib/app-url";
import { loadShipmentForParticipant } from "@/lib/documents/access";
import { sendShipmentNotification, type NotificationEvent } from "@/lib/notifications";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/auth";
import { uuidSchema } from "@/lib/validation/common";
import { parseJsonBody } from "@/lib/validation/http";
import { shipmentNotifySchema } from "@/lib/validation/notification";
import type { ShipmentRow } from "@/types/database";

export const runtime = "nodejs";

/**
 * POST /api/shipments/[id]/notify
 * Body: { event: "offer_created", offer_id } | { event: "matched" | "loaded" | "delivered" }
 * Aanroepen (zonder erop te wachten) nadat het bod of de RPC gelukt is. Ontvanger en inhoud
 * komen uit de database; elk event wordt hooguit één keer gemaild.
 * 200 → { status: "sent" } | { status: "skipped", reason } | { status: "failed" }
 * 400 ongeldig · 401 geen sessie · 403 niet betrokken · 409 invalid_status (event is niet gebeurd)
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth.ctx;

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return apiError(400, "invalid_request", "Ongeldig rit-ID.");
  const parsed = await parseJsonBody(request, shipmentNotifySchema);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  let shipment: ShipmentRow;
  let event: NotificationEvent;
  if (body.event === "offer_created") {
    // De bieder is nog geen deelnemer en mag de rit niet zelf lezen: eerst het eigen bod
    // controleren (RLS + expliciet), pas daarna de rit ophalen met de service role.
    const { data: offer } = await supabase
      .from("shipment_offers")
      .select("*")
      .eq("id", body.offer_id)
      .eq("shipment_id", id.data)
      .eq("transporter_id", user.id)
      .maybeSingle();
    if (!offer) return notFoundOrForbidden("Bod");
    const { data: open } = await createSupabaseAdminClient().from("shipments").select("*").eq("id", id.data).maybeSingle();
    if (!open) return notFoundOrForbidden("Bod");
    if (offer.status !== "pending" || open.status !== "open") {
      return apiError(409, "invalid_status", "Dit bod staat niet meer open.");
    }
    shipment = open;
    event = { type: "offer_created", offer };
  } else {
    const access = await loadShipmentForParticipant(auth.ctx, id.data);
    if (!access) return notFoundOrForbidden("Rit");
    if (access.shipment.status !== body.event) {
      return apiError(409, "invalid_status", "De rit heeft deze status niet.");
    }
    shipment = access.shipment;
    event = { type: body.event };
  }

  return NextResponse.json(await sendShipmentNotification(shipment, event, getAppUrl(new URL(request.url).origin)));
}
