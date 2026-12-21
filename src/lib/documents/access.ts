import type { AuthContext } from "@/lib/supabase/auth";
import type { ProfileRow, ShipmentRow, TransportDocumentRow } from "@/types/database";

export type ParticipantRole = "dealer" | "transporter";

export type ShipmentAccess = {
  shipment: ShipmentRow;
  role: ParticipantRole;
};

/**
 * Laadt een rit met de gebruikersclient (RLS actief) en controleert dat de ingelogde
 * gebruiker de dealer of de toegewezen transporteur is. Open ritten zijn via RLS ook
 * zichtbaar voor andere transporteurs; die zijn hier géén deelnemer → null.
 */
export async function loadShipmentForParticipant(
  ctx: AuthContext,
  shipmentId: string,
): Promise<ShipmentAccess | null> {
  const { data: shipment, error } = await ctx.supabase.from("shipments").select("*").eq("id", shipmentId).maybeSingle();
  if (error || !shipment) return null;
  if (shipment.dealer_id === ctx.user.id) return { shipment, role: "dealer" };
  if (shipment.transporter_id && shipment.transporter_id === ctx.user.id) return { shipment, role: "transporter" };
  return null;
}

/** Document + bijbehorende rit, alleen voor deelnemers (RLS + expliciete check). */
export async function loadDocumentForParticipant(
  ctx: AuthContext,
  documentId: string,
): Promise<(ShipmentAccess & { document: TransportDocumentRow }) | null> {
  const { data: document, error } = await ctx.supabase
    .from("transport_documents")
    .select("*")
    .eq("id", documentId)
    .maybeSingle();
  if (error || !document) return null;
  const access = await loadShipmentForParticipant(ctx, document.shipment_id);
  return access ? { ...access, document } : null;
}

/** Profielen van dealer + transporteur (RLS: eigen profiel en tegenpartij zijn leesbaar). */
export async function loadParties(
  ctx: AuthContext,
  shipment: ShipmentRow,
): Promise<{ dealer: ProfileRow | null; transporter: ProfileRow | null }> {
  const ids = [shipment.dealer_id, shipment.transporter_id].filter((v): v is string => Boolean(v));
  const { data } = await ctx.supabase.from("profiles").select("*").in("id", ids);
  const byId = new Map((data ?? []).map((p) => [p.id, p]));
  return {
    dealer: byId.get(shipment.dealer_id) ?? null,
    transporter: shipment.transporter_id ? (byId.get(shipment.transporter_id) ?? null) : null,
  };
}
