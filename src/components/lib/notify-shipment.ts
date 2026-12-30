export type ShipmentNotifyPayload =
  | { event: "offer_created"; offer_id: string }
  | { event: "matched" | "loaded" | "delivered" };

/**
 * Fire-and-forget shipment event notification (POST /api/shipments/[id]/notify).
 * Never blocks the UI and never surfaces errors to the user.
 */
export function notifyShipmentEvent(
  shipmentId: string,
  payload: ShipmentNotifyPayload
): void {
  try {
    void fetch(`/api/shipments/${encodeURIComponent(shipmentId)}/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {
      // Intentionally ignored — notifications are best-effort
    });
  } catch {
    // Intentionally ignored
  }
}
