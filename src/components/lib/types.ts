export type UserRole = "dealer" | "transporter";

export type TrailerType =
  | "single_deck"
  | "double_deck"
  | "open_multi"
  | "enclosed";

export type ShipmentStatus =
  | "open"
  | "matched"
  | "loaded"
  | "delivered"
  | "cancelled";

export type PricingMode = "fixed" | "bid";

export interface Profile {
  id: string;
  role: UserRole;
  company_name: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  vat_number: string | null;
  kvk_number: string | null;
  street: string | null;
  postal_code: string | null;
  city: string | null;
  country_code: string;
  default_signature_path: string | null;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface LiveDriver {
  id: string;
  driver_id: string | null;
  is_demo: boolean;
  company_name: string;
  driver_name: string;
  current_label: string;
  current_lat: number;
  current_lng: number;
  destination_label: string | null;
  destination_lat: number | null;
  destination_lng: number | null;
  free_spots: number;
  max_weight_kg: number;
  trailer_type: TrailerType;
  has_winch: boolean;
  truck_plate: string | null;
  note: string | null;
  expires_at: string;
  updated_at: string;
}

export interface RouteShipment {
  id: string;
  reference_code: string;
  make: string;
  model: string;
  weight_kg: number | null;
  is_running: boolean;
  requires_winch: boolean;
  pickup_city: string;
  pickup_country: string;
  pickup_lat: number;
  pickup_lng: number;
  dropoff_city: string;
  dropoff_country: string;
  pricing_mode: PricingMode;
  target_price_eur: number | null;
  distance_m: number;
}

export interface EuropeCity {
  label: string;
  city: string;
  country: string;
  lat: number;
  lng: number;
}

export const TRAILER_TYPE_LABELS: Record<TrailerType, string> = {
  single_deck: "Enkeldek oprijwagen",
  double_deck: "Dubbeldek (2–3 auto's)",
  open_multi: "Open multi-lader (4–8+)",
  enclosed: "Gesloten trailer",
};
