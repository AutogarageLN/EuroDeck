/**
 * EuroDeck — database types, handmatig synchroon gehouden met
 * supabase/migrations/0001_init.sql t/m 0014_feed.sql.
 *
 * Vorm volgt `supabase gen types typescript`, zodat je dit bestand later 1-op-1
 * kunt vervangen door gegenereerde types zonder de clients aan te passen.
 *
 * GEOGRAPHY-kolommen: PostgREST levert deze als hex-EWKB string terug; schrijf ze
 * als EWKT, bijv. `SRID=4326;POINT(5.12 52.09)` (lng eerst). Gebruik `toEwktPoint()`
 * uit `@/lib/validation/common`.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------
export type UserRole = "dealer" | "transporter";
export type TrailerType = "single_deck" | "double_deck" | "open_multi" | "enclosed";
export type ShipmentStatus = "open" | "matched" | "loaded" | "delivered" | "cancelled";
export type PricingMode = "fixed" | "bid";
export type OfferStatus = "pending" | "accepted" | "rejected" | "withdrawn";
export type PhotoPhase = "pickup" | "dropoff";
export type PhotoSlot =
  | "front_left"
  | "front_right"
  | "rear_left"
  | "rear_right"
  | "dashboard_odometer"
  | "existing_damage"
  | "extra_damage";
export type DocType = "authorization" | "cmr";
export type DocLang = "nl" | "de" | "en";
/** 0005 */
export type LocationType = "compound" | "auction" | "port_terminal" | "dealer" | "workshop" | "other";

/** De 6 verplichte foto-slots per fase (extra_damage is optioneel/onbeperkt). */
export const REQUIRED_PHOTO_SLOTS = [
  "front_left",
  "front_right",
  "rear_left",
  "rear_right",
  "dashboard_odometer",
  "existing_damage",
] as const satisfies readonly PhotoSlot[];

/** Hex-EWKB (lezen) of EWKT (schrijven) representatie van GEOGRAPHY(POINT, 4326). */
export type GeographyPoint = string;

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------
export type ProfileRow = {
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
};

export type DriverAvailabilityRow = {
  id: string;
  driver_id: string | null;
  is_demo: boolean;
  demo_company_name: string | null;
  demo_driver_name: string | null;
  current_label: string;
  current_location: GeographyPoint;
  destination_label: string | null;
  destination_location: GeographyPoint | null;
  free_spots: number;
  max_weight_kg: number;
  trailer_type: TrailerType;
  has_winch: boolean;
  truck_plate: string | null;
  note: string | null;
  is_active: boolean;
  /** 0013: "YYYY-MM-DD", los in te vullen. */
  departure_date?: string | null;
  arrival_date?: string | null;
  expires_at: string;
  created_at: string;
  updated_at: string;
};

/**
 * Kolommen uit migratie 0004+ zijn in het type optioneel (`?:`) zodat bestaande
 * object-literals in de UI (demo-data, optimistic updates) blijven compileren.
 * De database levert ze altijd mee (NULL als leeg).
 */
export type ShipmentRow = {
  id: string;
  reference_code: string;
  dealer_id: string;
  transporter_id: string | null;
  status: ShipmentStatus;
  vehicle_country: string;
  license_plate: string | null;
  vin: string | null;
  make: string;
  model: string;
  color: string | null;
  weight_kg: number | null;
  length_mm: number | null;
  /** 0004 */
  width_mm?: number | null;
  /** 0004 */
  height_mm?: number | null;
  is_running: boolean;
  requires_winch: boolean;
  rdw_verified: boolean;
  pickup_company: string | null;
  pickup_address: string;
  pickup_city: string;
  pickup_postal_code: string | null;
  pickup_country: string;
  pickup_contact_name: string | null;
  pickup_contact_phone: string | null;
  /** 0004: zakelijk e-mailadres ophaalpunt (aviso-ontvanger) */
  pickup_contact_email?: string | null;
  /** 0004: vrijgave-/ophaalcode van de veiling of compound */
  pickup_reference?: string | null;
  pickup_location: GeographyPoint;
  /** 0005: gekozen catalogus-/eigen locatie */
  pickup_location_id?: string | null;
  pickup_window_start: string | null;
  pickup_window_end: string | null;
  dropoff_company: string | null;
  dropoff_address: string;
  dropoff_city: string;
  dropoff_postal_code: string | null;
  dropoff_country: string;
  dropoff_contact_name: string | null;
  dropoff_contact_phone: string | null;
  dropoff_location: GeographyPoint;
  /** 0005 */
  dropoff_location_id?: string | null;
  dropoff_window_end: string | null;
  pricing_mode: PricingMode;
  target_price_eur: number | null;
  agreed_price_eur: number | null;
  sender_instructions: string | null;
  matched_at: string | null;
  loaded_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ShipmentOfferRow = {
  id: string;
  shipment_id: string;
  transporter_id: string;
  price_eur: number;
  proposed_pickup_at: string | null;
  message: string | null;
  status: OfferStatus;
  created_at: string;
};

export type ShipmentPhotoRow = {
  id: string;
  shipment_id: string;
  uploaded_by: string;
  phase: PhotoPhase;
  slot: PhotoSlot;
  storage_path: string;
  note: string | null;
  lat: number | null;
  lng: number | null;
  captured_at: string;
};

/** Kolommen uit 0006 zijn optioneel in het type (zie opmerking bij ShipmentRow). */
export type TransportDocumentRow = {
  id: string;
  shipment_id: string;
  created_by: string;
  doc_type: DocType;
  doc_number: string;
  language: DocLang;
  payload_json: Json;
  pdf_storage_path: string | null;
  reservations_box18: string | null;
  special_agreements_box19: string | null;
  pickup_sender_name: string | null;
  pickup_sender_signature_path: string | null;
  pickup_carrier_name: string | null;
  pickup_carrier_signature_path: string | null;
  pickup_signed_at: string | null;
  pickup_lat: number | null;
  pickup_lng: number | null;
  dropoff_consignee_name: string | null;
  dropoff_consignee_signature_path: string | null;
  dropoff_signed_at: string | null;
  dropoff_lat: number | null;
  dropoff_lng: number | null;
  auth_truck_plate: string | null;
  auth_driver_full_name: string | null;
  auth_id_note: string | null;
  emailed_to: string[];
  /** 0006: geheim token voor QR-verificatie (64 hex). */
  verification_token?: string;
  /** 0006 */
  revoked_at?: string | null;
  /** 0006 */
  verified_count?: number;
  /** 0006 */
  last_verified_at?: string | null;
  /** 0008: `uploaded` = eigen volmacht van de dealer (geen QR, geen vaste payload). */
  source?: "generated" | "uploaded";
  /** 0008: oorspronkelijke bestandsnaam bij `uploaded`. */
  original_filename?: string | null;
  created_at: string;
  updated_at: string;
};

/** 0006: log van verstuurde aviso's (append-only). */
export type AvisoStatus = "sent" | "failed";
export type ShipmentAvisoRow = {
  id: string;
  shipment_id: string;
  location_id: string | null;
  authorization_document_id: string | null;
  sent_by: string;
  language: DocLang;
  recipients: string[];
  planned_pickup_at: string;
  truck_plate: string | null;
  driver_full_name: string | null;
  note: string | null;
  status: AvisoStatus;
  provider_message_id: string | null;
  error_message: string | null;
  created_at: string;
};

/** 0011: bewijs van inschrijving. Alleen via de service role te lezen of te schrijven. */
export type CompanyDocumentStatus = "pending" | "approved" | "rejected";
export type CompanyDocumentRow = {
  id: string;
  user_id: string;
  /** NULL zodra het bestand na de bewaartermijn is verwijderd. */
  storage_path: string | null;
  original_filename: string | null;
  content_type: string;
  status: CompanyDocumentStatus;
  rejection_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
};

/** Antwoord van GET /api/company/verification. */
export type CompanyVerification = {
  /** `required` = nog geen bewijs, of opnieuw nodig na een wijziging van de bedrijfsgegevens. */
  status: "approved" | "pending" | "rejected" | "required";
  rejection_reason: string | null;
  document: { original_filename: string | null; created_at: string } | null;
  /** Eerst invullen op /profile; uploaden geeft anders 409 profile_incomplete. */
  missing_fields: ("company_name" | "kvk_number" | "vat_number")[];
};

/** Rij uit GET /api/admin/companies. `document` = het nieuwste bewijsstuk. */
export type AdminCompany = Pick<
  ProfileRow,
  "id" | "role" | "company_name" | "contact_name" | "email" | "phone" | "kvk_number" | "vat_number" | "city" | "country_code" | "is_verified" | "created_at"
> & {
  document:
    | (Pick<CompanyDocumentRow, "id" | "original_filename" | "content_type" | "status" | "rejection_reason" | "reviewed_at" | "created_at"> & {
        /** false = bestand is na de bewaartermijn verwijderd. */
        file_available: boolean;
      })
    | null;
};

/** 0007: verstuurde rit-notificaties (alleen service role), voorkomt dubbele mails. */
export type ShipmentNotificationRow = {
  event_key: string;
  shipment_id: string;
  created_at: string;
};

/** 0005: compound / veiling / terminal of eigen opgeslagen locatie. */
export type LocationRow = {
  id: string;
  /** NULL = publieke EuroDeck-catalogus, anders privé van deze gebruiker. */
  owner_id: string | null;
  location_type: LocationType;
  name: string;
  operator: string | null;
  address: string;
  postal_code: string | null;
  city: string;
  country_code: string;
  location: GeographyPoint | null;
  timezone: string;
  /** Zie `OpeningHours` in `@/lib/locations/opening-hours`. */
  opening_hours: Json | null;
  aviso_hours: number | null;
  aviso_email: string | null;
  planning_url: string | null;
  pickup_code_required: boolean;
  pickup_code_hint: string | null;
  notes: string | null;
  source_url: string | null;
  verified_at: string | null;
  is_active: boolean;
  slug: string | null;
  /** 0012: laatst gekozen als vertrekpunt/bestemming (adresboek). */
  last_used_at?: string | null;
  created_at: string;
  updated_at: string;
};

// ---------------------------------------------------------------------------
// Insert / Update helpers
// ---------------------------------------------------------------------------
type Simplify<T> = { [K in keyof T]: T[K] } & {};
/** Velden in `Req` verplicht, de rest optioneel (kolommen met default of NULL). */
type InsertOf<Row, Req extends keyof Row> = Simplify<Pick<Row, Req> & Partial<Omit<Row, Req>>>;

export type ProfileInsert = InsertOf<ProfileRow, "id" | "role">;
export type DriverAvailabilityInsert = InsertOf<
  DriverAvailabilityRow,
  "current_label" | "current_location" | "free_spots" | "max_weight_kg"
>;
export type ShipmentInsert = InsertOf<
  ShipmentRow,
  | "dealer_id"
  | "make"
  | "model"
  | "pickup_address"
  | "pickup_city"
  | "pickup_location"
  | "dropoff_address"
  | "dropoff_city"
  | "dropoff_location"
>;
export type ShipmentOfferInsert = InsertOf<ShipmentOfferRow, "shipment_id" | "transporter_id" | "price_eur">;
export type ShipmentPhotoInsert = InsertOf<
  ShipmentPhotoRow,
  "shipment_id" | "uploaded_by" | "phase" | "slot" | "storage_path"
>;
export type ShipmentAvisoInsert = InsertOf<
  ShipmentAvisoRow,
  "shipment_id" | "sent_by" | "recipients" | "planned_pickup_at" | "status"
>;
export type LocationInsert = InsertOf<LocationRow, "name" | "address" | "city" | "country_code">;
export type TransportDocumentInsert = InsertOf<
  TransportDocumentRow,
  "shipment_id" | "created_by" | "doc_type" | "doc_number"
>;

type Table<Row, Insert> = {
  Row: Row;
  Insert: Insert;
  Update: Partial<Row>;
  Relationships: [];
};

// ---------------------------------------------------------------------------
// RPC return types
// ---------------------------------------------------------------------------
export type LiveDriver = {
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
  /** 0013: "YYYY-MM-DD", los in te vullen. */
  departure_date?: string | null;
  arrival_date?: string | null;
};

/**
 * Rij uit de RPC get_open_shipments(): open rit zoals een transporteur die vóór de match ziet.
 * Bewust zonder adres, contact, VIN, kenteken, vrijgavecode, instructies en dealer.
 */
export type OpenShipment = Pick<
  ShipmentRow,
  | "id" | "reference_code" | "status" | "vehicle_country" | "make" | "model" | "color"
  | "weight_kg" | "length_mm" | "width_mm" | "height_mm" | "is_running" | "requires_winch"
  | "pickup_city" | "pickup_country" | "pickup_window_start" | "pickup_window_end"
  | "dropoff_city" | "dropoff_country" | "dropoff_window_end"
  | "pricing_mode" | "target_price_eur" | "created_at"
>;

/**
 * Rij uit de RPC get_open_dealers() (0010): autobedrijf met open ritten in één ophaalplaats.
 * Alleen gevuld voor geverifieerde transporteurs. `company_name` is null als het profiel
 * geen bedrijfsnaam heeft. lat/lng zijn afgerond op 0,1 graad (ongeveer 10 km).
 */
export type OpenDealer = {
  pin_id: string;
  company_name: string | null;
  pickup_city: string;
  pickup_country: string;
  pickup_lat: number;
  pickup_lng: number;
  open_count: number;
  /** Zelfde ID's als in get_open_shipments(), nieuwste eerst. */
  shipment_ids: string[];
  latest_created_at: string;
};

export type RouteShipment = {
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
};

/** 0006: resultaat van `verify_authorization` (publiek, zonder contactgegevens). */
export type AuthorizationVerificationStatus =
  | "valid"
  | "expired"
  | "revoked"
  | "cancelled"
  | "already_collected"
  | "invalid"
  | "not_found";
export type AuthorizationVerification = {
  status: AuthorizationVerificationStatus;
  doc_number: string | null;
  reference_code: string | null;
  issued_at: string | null;
  valid_until: string | null;
  revoked_at: string | null;
  principal_company: string | null;
  carrier_company: string | null;
  driver_full_name: string | null;
  truck_plate: string | null;
  vehicle_make: string | null;
  vehicle_model: string | null;
  vehicle_plate: string | null;
  vehicle_vin_last6: string | null;
  pickup_company: string | null;
  pickup_city: string | null;
  pickup_country: string | null;
  verified_count: number | null;
  /** 0007: korte ID-notitie zoals op de PDF; ontbreekt zolang 0007 niet gedraaid is. */
  auth_id_note?: string | null;
};

/** 0005: rij uit `search_locations`. */
export type LocationSearchResult = {
  id: string;
  is_own: boolean;
  location_type: LocationType;
  name: string;
  operator: string | null;
  address: string;
  postal_code: string | null;
  city: string;
  country_code: string;
  lat: number | null;
  lng: number | null;
  timezone: string;
  opening_hours: Json | null;
  aviso_hours: number | null;
  aviso_email: string | null;
  planning_url: string | null;
  pickup_code_required: boolean;
  pickup_code_hint: string | null;
  notes: string | null;
  source_url: string | null;
  verified_at: string | null;
  distance_m: number | null;
};

/** 0012: regel in het adresboek (`GET /api/locations/own`). */
export type AddressBookEntry = Pick<
  LocationRow,
  "id" | "name" | "address" | "postal_code" | "city" | "country_code" | "notes" | "created_at"
> & { last_used_at: string | null };

/** 0014: velden van een feedbericht; welke gevuld zijn hangt af van `type`. */
export type FeedData = {
  reference_code?: string;
  make?: string;
  model?: string;
  pickup_city?: string;
  pickup_country?: string;
  dropoff_city?: string;
  dropoff_country?: string;
  /** De andere partij: voor een autobedrijf de transporteur en andersom. */
  company_name?: string | null;
  price_eur?: number | null;
  pricing_mode?: PricingMode;
  doc_number?: string;
  planned_pickup_at?: string;
  from_label?: string;
  to_label?: string | null;
  free_spots?: number;
  departure_date?: string | null;
  arrival_date?: string | null;
  count?: number;
  aviso_hours?: number;
};
export type FeedUpdateType =
  | "shipment_accepted"
  | "shipment_loaded"
  | "shipment_delivered"
  | "offer_received"
  | "driver_available"
  | "offer_accepted"
  | "offer_rejected"
  | "shipment_cancelled"
  | "authorization_ready"
  | "authorization_revoked"
  | "shipment_new"
  | "aviso_sent"
  | "company_approved"
  | "company_rejected";
export type FeedReminderType =
  | "offers_waiting"
  | "no_transporter"
  | "authorization_missing"
  | "aviso_missing"
  | "pickup_due"
  | "dropoff_due"
  | "availability_expired";
export type FeedUpdateRow = { id: string; type: FeedUpdateType; at: string; shipment_id: string | null; data: FeedData; is_new: boolean };
export type FeedReminderRow = { id: string; type: FeedReminderType; due_at: string | null; is_late: boolean; shipment_id: string | null; data: FeedData };
/** Antwoord van GET /api/feed: kant-en-klare Nederlandse tekst en link per bericht. */
type FeedText = { title: string; body: string; href: string | null };
export type FeedItem = FeedUpdateRow & FeedText;
export type FeedReminder = FeedReminderRow & FeedText;

// ---------------------------------------------------------------------------
// Database (shape van `supabase gen types typescript`)
// ---------------------------------------------------------------------------
export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, ProfileInsert>;
      driver_availability: Table<DriverAvailabilityRow, DriverAvailabilityInsert>;
      shipments: Table<ShipmentRow, ShipmentInsert>;
      shipment_offers: Table<ShipmentOfferRow, ShipmentOfferInsert>;
      shipment_photos: Table<ShipmentPhotoRow, ShipmentPhotoInsert>;
      transport_documents: Table<TransportDocumentRow, TransportDocumentInsert>;
      locations: Table<LocationRow, LocationInsert>;
      shipment_avisos: Table<ShipmentAvisoRow, ShipmentAvisoInsert>;
      company_documents: Table<CompanyDocumentRow, InsertOf<CompanyDocumentRow, "user_id" | "content_type">>;
      shipment_notifications: Table<ShipmentNotificationRow, InsertOf<ShipmentNotificationRow, "event_key" | "shipment_id">>;
    };
    Views: { [_ in never]: never };
    Functions: {
      get_live_drivers: {
        Args: {
          min_lat?: number;
          min_lng?: number;
          max_lat?: number;
          max_lng?: number;
          min_spots?: number;
          min_weight_kg?: number;
          require_winch?: boolean;
        };
        Returns: LiveDriver[];
      };
      find_shipments_along_route: {
        Args: { route_geojson: string; radius_meters?: number };
        Returns: RouteShipment[];
      };
      accept_fixed_shipment: {
        Args: { p_shipment_id: string };
        Returns: ShipmentRow;
      };
      accept_offer: {
        Args: { p_offer_id: string };
        Returns: ShipmentRow;
      };
      get_open_shipments: {
        Args: { p_shipment_id?: string | null; p_limit?: number };
        Returns: OpenShipment[];
      };
      review_company: {
        Args: { p_user_id: string; p_verified: boolean; p_reviewer: string; p_document_id?: string | null; p_reason?: string | null };
        Returns: boolean;
      };
      expired_shipment_ids: {
        Args: { p_limit?: number };
        Returns: { shipment_id: string }[];
      };
      expired_shipment_files: {
        Args: { p_ids: string[] };
        Returns: { bucket_id: string; name: string }[];
      };
      delete_expired_shipments: {
        Args: { p_ids: string[] };
        Returns: number;
      };
      purge_expired_availability: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      get_open_dealers: {
        Args: Record<PropertyKey, never>;
        Returns: OpenDealer[];
      };
      replace_shipment_photo: {
        Args: {
          p_photo_id: string;
          p_storage_path: string;
          p_note?: string | null;
          p_lat?: number | null;
          p_lng?: number | null;
        };
        Returns: ShipmentPhotoRow;
      };
      digital_cmr_enabled: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      transition_shipment_status: {
        Args: { p_shipment_id: string; p_new_status: ShipmentStatus };
        Returns: ShipmentRow;
      };
      verify_authorization: {
        Args: { p_token: string };
        Returns: AuthorizationVerification[];
      };
      search_locations: {
        Args: {
          p_query?: string | null;
          p_country?: string | null;
          p_lat?: number | null;
          p_lng?: number | null;
          p_radius_m?: number | null;
          p_type?: LocationType | null;
          p_limit?: number | null;
        };
        Returns: LocationSearchResult[];
      };
      import_locations: {
        Args: { p_items: Json };
        Returns: { inserted: number; skipped: number }[];
      };
      remember_location: {
        Args: { p_name: string | null; p_address: string | null; p_postal_code: string | null; p_city: string; p_country: string };
        Returns: { location_id: string; created: boolean }[];
      };
      get_feed_updates: {
        Args: { p_limit?: number; p_before_at?: string | null; p_before_id?: string | null };
        Returns: FeedUpdateRow[];
      };
      get_feed_reminders: {
        Args: Record<PropertyKey, never>;
        Returns: FeedReminderRow[];
      };
      get_feed_counts: {
        Args: Record<PropertyKey, never>;
        Returns: { new_updates: number; reminders: number }[];
      };
      mark_feed_seen: {
        Args: { p_seen_at: string };
        Returns: undefined;
      };
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: UserRole | null;
      };
      current_user_is_verified: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
    };
    Enums: {
      user_role: UserRole;
      trailer_type: TrailerType;
      shipment_status: ShipmentStatus;
      pricing_mode: PricingMode;
      offer_status: OfferStatus;
      photo_phase: PhotoPhase;
      photo_slot: PhotoSlot;
      doc_type: DocType;
      doc_lang: DocLang;
      location_type: LocationType;
    };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
export type Enums<T extends keyof Database["public"]["Enums"]> = Database["public"]["Enums"][T];
