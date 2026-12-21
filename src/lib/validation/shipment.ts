import { z } from "zod";
import {
  countryCodeSchema,
  isoDateTimeSchema,
  latitudeSchema,
  licensePlateSchema,
  longitudeSchema,
  optionalText,
  pricingModeSchema,
  requiredText,
  shipmentStatusSchema,
  uuidSchema,
  vinSchema,
} from "./common";

const addressSchema = z.object({
  company: optionalText(200),
  address: requiredText(300),
  city: requiredText(120),
  postal_code: optionalText(20),
  country: countryCodeSchema.default("NL"),
  contact_name: optionalText(200),
  contact_phone: optionalText(40),
  /** Alleen gebruikt voor pickup (aviso-ontvanger); zakelijk adres van het ophaalpunt. */
  contact_email: z.email().max(254).optional(),
  lat: latitudeSchema,
  lng: longitudeSchema,
});
export type ShipmentAddress = z.infer<typeof addressSchema>;

/**
 * 30-seconden ritformulier (/shipments/new).
 * NL-kenteken → RDW auto-fill (`rdw_verified`); land ≠ NL of RDW `{found:false}` → handmatig.
 */
export const shipmentCreateSchema = z
  .object({
    vehicle_country: countryCodeSchema.default("NL"),
    license_plate: licensePlateSchema.optional(),
    vin: vinSchema.optional(),
    make: requiredText(80),
    model: requiredText(120),
    color: optionalText(40),
    weight_kg: z.number().int().min(400).max(15000).optional(),
    length_mm: z.number().int().min(1500).max(12000).optional(),
    width_mm: z.number().int().min(1000).max(3000).optional(),
    height_mm: z.number().int().min(800).max(4000).optional(),
    /** Vrijgave-/ophaalcode van veiling of compound (0004). */
    pickup_reference: optionalText(80),
    is_running: z.boolean().default(true),
    requires_winch: z.boolean().default(false),
    rdw_verified: z.boolean().default(false),
    pickup: addressSchema,
    pickup_window_start: isoDateTimeSchema.optional(),
    pickup_window_end: isoDateTimeSchema.optional(),
    dropoff: addressSchema,
    dropoff_window_end: isoDateTimeSchema.optional(),
    pricing_mode: pricingModeSchema.default("fixed"),
    target_price_eur: z.number().min(0).max(100000).optional(),
    sender_instructions: optionalText(1000),
  })
  .superRefine((v, ctx) => {
    if (v.pricing_mode === "fixed" && v.target_price_eur === undefined) {
      ctx.addIssue({ code: "custom", path: ["target_price_eur"], message: "Vaste prijs is verplicht bij pricing_mode 'fixed'" });
    }
    if (v.rdw_verified && v.vehicle_country !== "NL") {
      ctx.addIssue({ code: "custom", path: ["rdw_verified"], message: "RDW-verificatie kan alleen voor NL-kentekens" });
    }
    if (!v.license_plate && !v.vin) {
      ctx.addIssue({ code: "custom", path: ["license_plate"], message: "Vul een kenteken of VIN in" });
    }
    if (v.pickup_window_start && v.pickup_window_end && v.pickup_window_start > v.pickup_window_end) {
      ctx.addIssue({ code: "custom", path: ["pickup_window_end"], message: "Einde tijdvak ligt vóór het begin" });
    }
  });
export type ShipmentCreate = z.infer<typeof shipmentCreateSchema>;

export const shipmentIdParamsSchema = z.object({ id: uuidSchema });

export const statusTransitionSchema = z.object({
  shipment_id: uuidSchema,
  new_status: shipmentStatusSchema.exclude(["open", "matched"]),
});
export type StatusTransition = z.infer<typeof statusTransitionSchema>;

/** Route-zoekactie op /driver: GeoJSON LineString + straal. */
export const routeSearchSchema = z.object({
  route_geojson: z.string().min(10).max(200_000),
  radius_meters: z.number().min(1000).max(200_000).default(30000),
});
