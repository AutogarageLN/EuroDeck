/**
 * Notificatiemails (NL) bij rit-events. `sendShipmentNotification()` gebruikt de service role
 * (e-mailadres tegenpartij + dedup-log) en mag dus pas NA `requireUser()` en een controle
 * dat de gebruiker bij dit event hoort. Gooit nooit: een mislukte mail mag de rit niet blokkeren.
 */
import { escapeHtml, isEmailConfigured, oneLine, sendEmail } from "@/lib/email";
import { formatLicensePlate } from "@/components/lib/format-plate";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { ShipmentOfferRow, ShipmentRow } from "@/types/database";

export type NotificationEvent =
  | { type: "offer_created"; offer: Pick<ShipmentOfferRow, "id" | "price_eur" | "message" | "transporter_id"> }
  | { type: "matched" | "loaded" | "delivered" };

export type NotificationResult =
  | { status: "sent" }
  | { status: "skipped"; reason: "email_not_configured" | "no_recipient" | "already_sent" }
  | { status: "failed" };

/** Alles gaat naar de dealer, behalve een geaccepteerd bod: dat gaat naar de transporteur. */
export function notificationRecipient(event: NotificationEvent["type"], shipment: Pick<ShipmentRow, "pricing_mode">): "dealer" | "transporter" {
  return event === "matched" && shipment.pricing_mode === "bid" ? "transporter" : "dealer";
}

const eur = (v: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(v);

export function buildNotificationEmail(input: {
  event: NotificationEvent;
  shipment: ShipmentRow;
  dealerCompany: string;
  transporterCompany: string;
  appUrl: string;
}): { subject: string; html: string; text: string } {
  const { event, shipment: s, dealerCompany, transporterCompany } = input;
  const bidAccepted = notificationRecipient(event.type, s) === "transporter";
  const [title, intro] = {
    offer_created: ["Nieuw bod", `${transporterCompany} heeft een bod uitgebracht op uw rit.`],
    matched: bidAccepted
      ? ["Uw bod is geaccepteerd", `${dealerCompany} heeft uw bod geaccepteerd. De rit staat nu op uw naam.`]
      : ["Uw rit is geaccepteerd", `${transporterCompany} heeft uw rit geaccepteerd.`],
    loaded: ["Voertuig geladen", `${transporterCompany} heeft het voertuig geladen.`],
    delivered: ["Voertuig afgeleverd", `${transporterCompany} heeft het voertuig afgeleverd.`],
  }[event.type];

  const price = event.type === "offer_created" ? event.offer.price_eur : event.type === "matched" ? s.agreed_price_eur : null;
  const rows: Array<[string, string]> = (
    [
      ["Ritreferentie", s.reference_code],
      ["Voertuig", `${s.make} ${s.model}`],
      ["Kenteken", formatLicensePlate(s.license_plate, s.vehicle_country)],
      ["Route", `${s.pickup_city} (${s.pickup_country}) naar ${s.dropoff_city} (${s.dropoff_country})`],
      [event.type === "offer_created" ? "Bod" : "Afgesproken prijs", price != null ? eur(Number(price)) : ""],
      ["Bericht", event.type === "offer_created" ? (event.offer.message ?? "") : ""],
    ] as Array<[string, string]>
  ).filter(([, v]) => v.trim());

  const url = `${input.appUrl}/shipments/${s.id}`;
  const footer = "U ontvangt deze e-mail omdat u bij deze rit op EuroDeck betrokken bent.";
  const e = escapeHtml;
  return {
    subject: oneLine(`EuroDeck · ${title} · ${s.reference_code} · ${s.make} ${s.model}`).slice(0, 250),
    text: [intro, "", ...rows.map(([k, v]) => `${k}: ${v}`), "", `Bekijk de rit: ${url}`, "", footer].join("\n"),
    html: `<!doctype html><html><body style="margin:0;padding:24px;background:#F8FAFC;font-family:Inter,Arial,sans-serif;color:#0B1220">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;padding:24px">
<div style="font-weight:700;color:#F97316;font-size:14px;margin-bottom:16px">EuroDeck · ${e(title)}</div>
<p style="margin:0 0 12px">${e(intro)}</p>
<table style="font-size:14px;border-collapse:collapse;margin-bottom:16px">
${rows.map(([k, v]) => `<tr><td style="color:#64748B;padding:2px 12px 2px 0;vertical-align:top">${e(k)}</td><td style="font-weight:600">${e(v)}</td></tr>`).join("\n")}
</table>
<p style="margin:0 0 16px"><a href="${e(url)}" style="display:inline-block;padding:10px 14px;border-radius:10px;background:#F97316;color:#FFFFFF;text-decoration:none;font-weight:600">Bekijk de rit</a></p>
<p style="margin:0;color:#64748B;font-size:12px">${e(footer)}</p>
</div></body></html>`,
  };
}

export async function sendShipmentNotification(shipment: ShipmentRow, event: NotificationEvent, appUrl: string): Promise<NotificationResult> {
  if (!isEmailConfigured()) return { status: "skipped", reason: "email_not_configured" };
  const eventKey = `${event.type}:${event.type === "offer_created" ? event.offer.id : shipment.id}`;
  try {
    const admin = createSupabaseAdminClient();
    const transporterId = event.type === "offer_created" ? event.offer.transporter_id : shipment.transporter_id;
    const { data: profiles, error } = await admin
      .from("profiles")
      .select("id, email, company_name")
      .in("id", [shipment.dealer_id, transporterId].filter((v): v is string => Boolean(v)));
    if (error) throw error;
    const dealer = profiles?.find((p) => p.id === shipment.dealer_id);
    const transporter = profiles?.find((p) => p.id === transporterId);
    const to = (notificationRecipient(event.type, shipment) === "dealer" ? dealer : transporter)?.email;
    if (!to) return { status: "skipped", reason: "no_recipient" };

    // Claim vóór het versturen, zodat dubbelklikken of opnieuw aanroepen geen tweede mail geeft.
    const { error: claimError } = await admin.from("shipment_notifications").insert({ event_key: eventKey, shipment_id: shipment.id });
    if (claimError?.code === "23505") return { status: "skipped", reason: "already_sent" };
    if (claimError) throw claimError;

    const mail = buildNotificationEmail({
      event,
      shipment,
      dealerCompany: dealer?.company_name || "De opdrachtgever",
      transporterCompany: transporter?.company_name || "De transporteur",
      appUrl,
    });
    const result = await sendEmail({ to: [to], ...mail, idempotencyKey: `notify-${eventKey}` });
    if (result.ok) return { status: "sent" };

    console.error(`[notify] ${eventKey}: ${result.message}`);
    await admin.from("shipment_notifications").delete().eq("event_key", eventKey);
    return { status: "failed" };
  } catch (err) {
    console.error(`[notify] ${eventKey}:`, err);
    return { status: "failed" };
  }
}
