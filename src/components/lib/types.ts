import type { ProfileRow, TrailerType, ShipmentStatus } from "@/types/database";

export type {
  DocLang,
  DocType,
  DriverAvailabilityRow,
  LiveDriver,
  OfferStatus,
  OpenDealer,
  OpenShipment,
  PhotoPhase,
  PhotoSlot,
  PricingMode,
  ProfileRow,
  RouteShipment,
  ShipmentOfferRow,
  ShipmentPhotoRow,
  ShipmentRow,
  ShipmentStatus,
  TrailerType,
  TransportDocumentRow,
  UserRole,
} from "@/types/database";

export { REQUIRED_PHOTO_SLOTS } from "@/types/database";

export type Profile = ProfileRow;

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

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  open: "Open",
  matched: "Gematched",
  loaded: "Geladen",
  delivered: "Afgeleverd",
  cancelled: "Geannuleerd",
};
