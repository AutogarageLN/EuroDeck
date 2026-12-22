"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  ExternalLink,
  Lock,
  Mail,
} from "lucide-react";
import {
  DEMO_DOCUMENTS,
  DEMO_OFFERS,
  DEMO_PHOTOS,
  DEMO_SHIPMENTS,
} from "@/components/lib/demo-data";
import { formatLicensePlate } from "@/components/lib/format-plate";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import {
  SHIPMENT_STATUS_LABELS,
  type DocLang,
  type PhotoPhase,
  type ShipmentOfferRow,
  type ShipmentPhotoRow,
  type ShipmentRow,
  type ShipmentStatus,
  type TransportDocumentRow,
  type UserRole,
} from "@/components/lib/types";
import { AvisoPanel } from "@/components/shipments/AvisoPanel";
import { EmailDocumentModal } from "@/components/shipments/EmailDocumentModal";
import {
  SixPhotoChecklist,
  type LocalPhotoItem,
} from "@/components/shipments/SixPhotoChecklist";
import { SignatureCanvas } from "@/components/ui/SignatureCanvas";
import {
  CMR_DISCLAIMER_NL,
  looksLikeFullIdNumber,
  missingRequiredSlots,
  normalizePlate,
  PHOTO_SLOT_LABELS_NL,
} from "@/lib/validation";

const LINEAR_STEPS: ShipmentStatus[] = [
  "open",
  "matched",
  "loaded",
  "delivered",
];

type SignerRole = "sender" | "carrier" | "consignee";
type CmrSignStatus =
  | "draft"
  | "pickup_partially_signed"
  | "pickup_signed"
  | "completed";

const CMR_SIGN_STATUS_LABELS: Record<CmrSignStatus, string> = {
  draft: "Concept",
  pickup_partially_signed: "Laden deels ondertekend (1/2)",
  pickup_signed: "Laden volledig ondertekend (2/2)",
  completed: "Volledig ondertekend",
};

function getErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message?: unknown }).message ?? "");
  }
  return "";
}

async function tryGetBrowserGps(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 2500, maximumAge: 60_000 }
    );
  });
}

export default function ShipmentDetailPage() {
  const params = useParams<{ id: string }>();
  const shipmentId = params?.id ?? "";
  const supabaseReady = isSupabaseConfigured();

  const [shipment, setShipment] = useState<ShipmentRow | null>(null);
  const [offers, setOffers] = useState<ShipmentOfferRow[]>([]);
  const [photos, setPhotos] = useState<LocalPhotoItem[]>([]);
  const [documents, setDocuments] = useState<TransportDocumentRow[]>([]);
  const [userRole, setUserRole] = useState<UserRole>("dealer");
  const [userIsVerified, setUserIsVerified] = useState<boolean>(true);
  const [userId, setUserId] = useState<string>("demo-user-0000");
  const [isDemoMode, setIsDemoMode] = useState(!supabaseReady);
  const [loading, setLoading] = useState(true);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [bidPrice, setBidPrice] = useState("");
  const [bidMessage, setBidMessage] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  const [authOpen, setAuthOpen] = useState(false);
  const [authLang, setAuthLang] = useState<DocLang>("nl");
  const [authTruckPlate, setAuthTruckPlate] = useState("V-123-AB");
  const [authDriverName, setAuthDriverName] = useState("");
  const [authIdNote, setAuthIdNote] = useState("ID ter plaatse gecontroleerd");

  const [activePhase, setActivePhase] = useState<PhotoPhase>("pickup");
  const [cmrLang, setCmrLang] = useState<DocLang>("nl");
  const [box18, setBox18] = useState("");
  const [box19, setBox19] = useState("");
  const [activeSignerRole, setActiveSignerRole] =
    useState<SignerRole>("sender");
  const [signerName, setSignerName] = useState("");
  const [signingSaving, setSigningSaving] = useState(false);

  const [emailModalDoc, setEmailModalDoc] =
    useState<TransportDocumentRow | null>(null);
  const [avisoAutoOpen, setAvisoAutoOpen] = useState(false);

  const loadData = useCallback(async () => {
    const loadFromDemo = () => {
      let pool = DEMO_SHIPMENTS;
      if (typeof window !== "undefined") {
        try {
          const raw = window.sessionStorage.getItem("eurodeck_demo_shipments");
          if (raw) {
            const parsed = JSON.parse(raw) as ShipmentRow[];
            if (Array.isArray(parsed) && parsed.length > 0) pool = parsed;
          }
        } catch {
          // ignore
        }
      }
      const found = pool.find((s) => s.id === shipmentId) ?? pool[0];
      setShipment(found);
      setOffers(DEMO_OFFERS.filter((o) => o.shipment_id === found.id));
      setPhotos(DEMO_PHOTOS.filter((p) => p.shipment_id === found.id));
      const docs = DEMO_DOCUMENTS.filter((d) => d.shipment_id === found.id);
      setDocuments(docs);
      const latestCmr = docs.find((d) => d.doc_type === "cmr");
      if (latestCmr) {
        setBox18(latestCmr.reservations_box18 ?? "");
        setBox19(latestCmr.special_agreements_box19 ?? "");
      }
      setActivePhase(
        found.status === "loaded" || found.status === "delivered"
          ? "dropoff"
          : "pickup"
      );
      setIsDemoMode(true);
      setLoading(false);
    };

    const supabase = getSupabaseBrowserClient();
    if (!supabase || shipmentId.startsWith("demo-")) {
      loadFromDemo();
      return;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        loadFromDemo();
        return;
      }

      setUserId(user.id);
      const { data: prof } = await supabase
        .from("profiles")
        .select("role, contact_name, is_verified")
        .eq("id", user.id)
        .single();
      if (prof?.role) setUserRole(prof.role);
      setUserIsVerified(Boolean(prof?.is_verified));
      if (prof?.contact_name) {
        setSignerName((prev) => prev || prof.contact_name);
      }

      const { data: shipData, error: shipErr } = await supabase
        .from("shipments")
        .select("*")
        .eq("id", shipmentId)
        .single();

      if (shipErr || !shipData) {
        loadFromDemo();
        return;
      }

      setShipment(shipData);
      setIsDemoMode(false);
      const nextPhase: PhotoPhase =
        shipData.status === "loaded" || shipData.status === "delivered"
          ? "dropoff"
          : "pickup";
      setActivePhase(nextPhase);
      setActiveSignerRole((prev) =>
        nextPhase === "dropoff"
          ? "consignee"
          : prev === "consignee"
          ? "sender"
          : prev
      );

      const [offersRes, photosRes, docsRes] = await Promise.all([
        supabase
          .from("shipment_offers")
          .select("*")
          .eq("shipment_id", shipmentId)
          .order("created_at", { ascending: false }),
        supabase
          .from("shipment_photos")
          .select("*")
          .eq("shipment_id", shipmentId)
          .order("captured_at", { ascending: true }),
        supabase
          .from("transport_documents")
          .select("*")
          .eq("shipment_id", shipmentId)
          .order("created_at", { ascending: false }),
      ]);

      setOffers((offersRes.data ?? []) as ShipmentOfferRow[]);
      setPhotos((photosRes.data ?? []) as ShipmentPhotoRow[]);
      const docRows = (docsRes.data ?? []) as TransportDocumentRow[];
      setDocuments(docRows);
      const latestCmr = docRows.find((d) => d.doc_type === "cmr");
      if (latestCmr) {
        setBox18(latestCmr.reservations_box18 ?? "");
        setBox19(latestCmr.special_agreements_box19 ?? "");
      }
    } catch {
      loadFromDemo();
    } finally {
      setLoading(false);
    }
  }, [shipmentId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const latestCmr = useMemo(
    () => documents.find((d) => d.doc_type === "cmr") ?? null,
    [documents]
  );

  const pickupMissing = useMemo(() => {
    const slots = photos
      .filter((p) => p.phase === "pickup" && p.slot !== "extra_damage")
      .map((p) => p.slot);
    return missingRequiredSlots(slots);
  }, [photos]);

  const dropoffMissing = useMemo(() => {
    const slots = photos
      .filter((p) => p.phase === "dropoff" && p.slot !== "extra_damage")
      .map((p) => p.slot);
    return missingRequiredSlots(slots);
  }, [photos]);

  const cmrHasAnySignature = Boolean(
    latestCmr?.pickup_sender_signature_path ||
      latestCmr?.pickup_carrier_signature_path ||
      latestCmr?.dropoff_consignee_signature_path
  );
  const pickupSignaturesReady = Boolean(
    latestCmr?.pickup_sender_signature_path &&
      latestCmr?.pickup_carrier_signature_path
  );
  const canConfirmLoaded =
    shipment?.status === "matched" &&
    pickupMissing.length === 0 &&
    pickupSignaturesReady;

  const dropoffSignatureReady = Boolean(
    latestCmr?.dropoff_consignee_signature_path
  );
  const canConfirmDelivered =
    shipment?.status === "loaded" &&
    dropoffMissing.length === 0 &&
    dropoffSignatureReady;

  const handleAcceptFixed = async () => {
    if (!shipment) return;
    setFeedback(null);
    setActionBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        setShipment({
          ...shipment,
          status: "matched",
          transporter_id: userId,
          agreed_price_eur: shipment.target_price_eur,
          matched_at: new Date().toISOString(),
        });
        setAvisoAutoOpen(true);
        setFeedback({ type: "success", text: "Rit geaccepteerd (demo-modus). Verstuur nu eventueel direct een aviso." });
        return;
      }

      const { data, error } = await supabase.rpc("accept_fixed_shipment", {
        p_shipment_id: shipment.id,
      });
      if (error) throw error;
      if (data) setShipment(data);
      setAvisoAutoOpen(true);
      setFeedback({ type: "success", text: "Rit geaccepteerd. U kunt nu direct een aviso versturen." });
    } catch (err) {
      const msg = getErrorMessage(err);
      setFeedback({
        type: "error",
        text: /verified|policy/i.test(msg)
          ? "Uw transporteursaccount is nog niet geverifieerd. Alleen geverifieerde transporteurs kunnen direct accepteren."
          : msg || "Kon rit niet accepteren.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitBid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shipment) return;
    const price = Number(bidPrice);
    if (!price || price <= 0) return;

    setFeedback(null);
    setActionBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        setOffers((prev) => [
          {
            id: `demo-offer-${Date.now()}`,
            shipment_id: shipment.id,
            transporter_id: userId,
            price_eur: price,
            proposed_pickup_at: null,
            message: bidMessage.trim() || null,
            status: "pending",
            created_at: new Date().toISOString(),
          },
          ...prev,
        ]);
        setBidPrice("");
        setBidMessage("");
        setFeedback({ type: "success", text: `Bod van €${price} geplaatst.` });
        return;
      }

      const { data, error } = await supabase
        .from("shipment_offers")
        .insert({
          shipment_id: shipment.id,
          transporter_id: userId,
          price_eur: price,
          message: bidMessage.trim() || null,
          status: "pending",
        })
        .select("*")
        .single();
      if (error) throw error;
      if (data) setOffers((prev) => [data, ...prev]);
      setBidPrice("");
      setBidMessage("");
      setFeedback({ type: "success", text: `Bod van €${price} geplaatst.` });
    } catch (err) {
      const msg = getErrorMessage(err);
      setFeedback({
        type: "error",
        text: /verified|policy/i.test(msg)
          ? "Uw transporteursaccount is nog niet geverifieerd. Alleen geverifieerde transporteurs kunnen bieden."
          : msg || "Bod plaatsen mislukt.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleAcceptOffer = async (offer: ShipmentOfferRow) => {
    if (!shipment) return;
    setFeedback(null);
    setActionBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        setShipment({
          ...shipment,
          status: "matched",
          transporter_id: offer.transporter_id,
          agreed_price_eur: offer.price_eur,
          matched_at: new Date().toISOString(),
        });
        setOffers((prev) =>
          prev.map((o) => ({
            ...o,
            status: o.id === offer.id ? "accepted" : "rejected",
          }))
        );
        setAvisoAutoOpen(true);
        setFeedback({
          type: "success",
          text: `Bod van €${offer.price_eur} geaccepteerd. Verstuur nu eventueel direct een aviso.`,
        });
        return;
      }

      const { data, error } = await supabase.rpc("accept_offer", {
        p_offer_id: offer.id,
      });
      if (error) throw error;
      if (data) setShipment(data);
      await loadData();
      setAvisoAutoOpen(true);
      setFeedback({
        type: "success",
        text: `Bod van €${offer.price_eur} geaccepteerd. U kunt nu direct een aviso versturen.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: getErrorMessage(err) || "Kon bod niet accepteren.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleTransitionStatus = async (newStatus: ShipmentStatus) => {
    if (!shipment) return;
    setFeedback(null);
    setActionBusy(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        const now = new Date().toISOString();
        setShipment({
          ...shipment,
          status: newStatus,
          loaded_at: newStatus === "loaded" ? now : shipment.loaded_at,
          delivered_at: newStatus === "delivered" ? now : shipment.delivered_at,
          cancelled_at: newStatus === "cancelled" ? now : shipment.cancelled_at,
        });
        if (newStatus === "loaded") setActivePhase("dropoff");
        setFeedback({
          type: "success",
          text: `Status bijgewerkt naar ${SHIPMENT_STATUS_LABELS[newStatus]}.`,
        });
        return;
      }

      const { data, error } = await supabase.rpc("transition_shipment_status", {
        p_shipment_id: shipment.id,
        p_new_status: newStatus,
      });
      if (error) throw error;
      if (data) setShipment(data);
      if (newStatus === "loaded") {
        setActivePhase("dropoff");
        setActiveSignerRole("consignee");
      }
      setFeedback({
        type: "success",
        text: `Status bevestigd: ${SHIPMENT_STATUS_LABELS[newStatus]}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: getErrorMessage(err) || "Statustransitie niet toegestaan.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleGenerateAuthorization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shipment) return;
    setFeedback(null);

    if (authIdNote.trim() && looksLikeFullIdNumber(authIdNote)) {
      setFeedback({
        type: "error",
        text: "Sla geen BSN of volledig documentnummer op. Gebruik bijv. 'ID ter plaatse gecontroleerd'.",
      });
      return;
    }

    setActionBusy(true);
    try {
      if (isDemoMode) {
        const docNumber = `AUTH-2026-${Math.floor(1000 + Math.random() * 9000)}`;
        const newDoc: TransportDocumentRow = {
          id: `demo-doc-${Date.now()}`,
          shipment_id: shipment.id,
          created_by: userId,
          doc_type: "authorization",
          doc_number: docNumber,
          language: authLang,
          payload_json: {
            reference_code: shipment.reference_code,
            vehicle: `${shipment.make} ${shipment.model}`,
            plate: shipment.license_plate,
          },
          pdf_storage_path: `${shipment.id}/authorization_${docNumber}.pdf`,
          reservations_box18: null,
          special_agreements_box19: null,
          pickup_sender_name: null,
          pickup_sender_signature_path: null,
          pickup_carrier_name: null,
          pickup_carrier_signature_path: null,
          pickup_signed_at: null,
          pickup_lat: null,
          pickup_lng: null,
          dropoff_consignee_name: null,
          dropoff_consignee_signature_path: null,
          dropoff_signed_at: null,
          dropoff_lat: null,
          dropoff_lng: null,
          auth_truck_plate: normalizePlate(authTruckPlate),
          auth_driver_full_name: authDriverName.trim(),
          auth_id_note: authIdNote.trim() || null,
          emailed_to: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        setDocuments((prev) => [newDoc, ...prev]);
        setAuthOpen(false);
        setFeedback({
          type: "success",
          text: `Afhaalmachtiging ${docNumber} (${authLang.toUpperCase()}) aangemaakt.`,
        });
        return;
      }

      const res = await fetch("/api/documents/authorization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shipment_id: shipment.id,
          language: authLang,
          truck_plate: normalizePlate(authTruckPlate),
          driver_full_name: authDriverName.trim(),
          id_note: authIdNote.trim() || undefined,
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        doc_number?: string;
        signed_url?: string;
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(
          body?.error ??
            (res.status === 403
              ? "Geen toegang of rit niet gevonden."
              : "Genereren mislukt.")
        );
      }

      await loadData();
      setAuthOpen(false);
      setFeedback({
        type: "success",
        text: `Afhaalmachtiging ${body?.doc_number ?? ""} gegenereerd.`,
      });
      if (body?.signed_url) window.open(body.signed_url, "_blank", "noopener");
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Kon afhaalmachtiging niet maken.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleGenerateCmr = async () => {
    if (!shipment) return;
    setFeedback(null);
    setActionBusy(true);
    try {
      if (isDemoMode) {
        const docNumber = `CMR-2026-${Math.floor(1000 + Math.random() * 9000)}`;
        const newCmr: TransportDocumentRow = {
          id: `demo-cmr-${Date.now()}`,
          shipment_id: shipment.id,
          created_by: userId,
          doc_type: "cmr",
          doc_number: docNumber,
          language: cmrLang,
          payload_json: {
            reference_code: shipment.reference_code,
            vehicle: `${shipment.make} ${shipment.model}`,
            plate: shipment.license_plate,
          },
          pdf_storage_path: `${shipment.id}/cmr_${docNumber}.pdf`,
          reservations_box18: box18.trim() || null,
          special_agreements_box19: box19.trim() || null,
          pickup_sender_name: latestCmr?.pickup_sender_name ?? null,
          pickup_sender_signature_path:
            latestCmr?.pickup_sender_signature_path ?? null,
          pickup_carrier_name: latestCmr?.pickup_carrier_name ?? null,
          pickup_carrier_signature_path:
            latestCmr?.pickup_carrier_signature_path ?? null,
          pickup_signed_at: latestCmr?.pickup_signed_at ?? null,
          pickup_lat: latestCmr?.pickup_lat ?? null,
          pickup_lng: latestCmr?.pickup_lng ?? null,
          dropoff_consignee_name: latestCmr?.dropoff_consignee_name ?? null,
          dropoff_consignee_signature_path:
            latestCmr?.dropoff_consignee_signature_path ?? null,
          dropoff_signed_at: latestCmr?.dropoff_signed_at ?? null,
          dropoff_lat: latestCmr?.dropoff_lat ?? null,
          dropoff_lng: latestCmr?.dropoff_lng ?? null,
          auth_truck_plate: null,
          auth_driver_full_name: null,
          auth_id_note: null,
          emailed_to: [],
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        setDocuments((prev) => [
          newCmr,
          ...prev.filter((d) => d.doc_type !== "cmr"),
        ]);
        setFeedback({
          type: "success",
          text: `CMR ${docNumber} opgeslagen.`,
        });
        return;
      }

      const res = await fetch("/api/documents/cmr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shipment_id: shipment.id,
          language: cmrLang,
          reservations_box18: box18.trim() || undefined,
          special_agreements_box19: box19.trim() || undefined,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        doc_number?: string;
        error?: string;
        code?: string;
      } | null;
      if (!res.ok) {
        if (res.status === 409 && body?.code === "cmr_already_signed") {
          await loadData();
        }
        throw new Error(
          body?.error ??
            (res.status === 403
              ? "Geen toegang of rit niet gevonden."
              : "CMR aanmaken mislukt.")
        );
      }
      await loadData();
      setFeedback({
        type: "success",
        text: `CMR ${body?.doc_number ?? ""} aangemaakt.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Kon CMR niet genereren.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSignCmr = async (dataUrl: string): Promise<boolean> => {
    if (!shipment) return false;
    if (!signerName.trim()) {
      setFeedback({
        type: "error",
        text: "Vul eerst de naam van de ondertekenaar in.",
      });
      return false;
    }

    setFeedback(null);
    setSigningSaving(true);
    try {
      if (isDemoMode) {
        const now = new Date().toISOString();
        const existing = latestCmr ?? {
          id: `demo-cmr-${Date.now()}`,
          shipment_id: shipment.id,
          created_by: userId,
          doc_type: "cmr" as const,
          doc_number: `CMR-2026-${Math.floor(1000 + Math.random() * 9000)}`,
          language: cmrLang,
          payload_json: {},
          pdf_storage_path: `${shipment.id}/cmr_demo.pdf`,
          reservations_box18: box18.trim() || null,
          special_agreements_box19: box19.trim() || null,
          pickup_sender_name: null,
          pickup_sender_signature_path: null,
          pickup_carrier_name: null,
          pickup_carrier_signature_path: null,
          pickup_signed_at: null,
          pickup_lat: null,
          pickup_lng: null,
          dropoff_consignee_name: null,
          dropoff_consignee_signature_path: null,
          dropoff_signed_at: null,
          dropoff_lat: null,
          dropoff_lng: null,
          auth_truck_plate: null,
          auth_driver_full_name: null,
          auth_id_note: null,
          emailed_to: [],
          created_at: now,
          updated_at: now,
        };

        const updated: TransportDocumentRow = {
          ...existing,
          reservations_box18: box18.trim() || existing.reservations_box18,
          special_agreements_box19:
            box19.trim() || existing.special_agreements_box19,
          updated_at: now,
          ...(activeSignerRole === "sender"
            ? {
                pickup_sender_name: signerName.trim(),
                pickup_sender_signature_path: `${shipment.id}/pickup_cmr_sender.png`,
                pickup_signed_at: now,
              }
            : activeSignerRole === "carrier"
            ? {
                pickup_carrier_name: signerName.trim(),
                pickup_carrier_signature_path: `${shipment.id}/pickup_cmr_carrier.png`,
                pickup_signed_at: now,
              }
            : {
                dropoff_consignee_name: signerName.trim(),
                dropoff_consignee_signature_path: `${shipment.id}/dropoff_cmr_consignee.png`,
                dropoff_signed_at: now,
              }),
        };

        setDocuments((prev) => [
          updated,
          ...prev.filter((d) => d.id !== updated.id),
        ]);
        setFeedback({
          type: "success",
          text: "Handtekening opgeslagen (demo-modus).",
        });
        return true;
      }

      if (!latestCmr) {
        setFeedback({
          type: "error",
          text: "Maak eerst de CMR-vrachtbrief aan voordat u ondertekent.",
        });
        return false;
      }

      const coords = await tryGetBrowserGps();
      const effectiveRole: SignerRole =
        activePhase === "dropoff" ? "consignee" : activeSignerRole;
      const effectivePhase: PhotoPhase =
        effectiveRole === "consignee" ? "dropoff" : "pickup";
      const res = await fetch("/api/documents/cmr/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_id: latestCmr.id,
          phase: effectivePhase,
          signer_role: effectiveRole,
          signer_name: signerName.trim(),
          signature_data_url: dataUrl,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        status?: CmrSignStatus;
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(
          body?.error ??
            (res.status === 403
              ? "Geen toegang tot dit CMR-document."
              : "Ondertekenen mislukt.")
        );
      }

      await loadData();
      const statusText =
        body?.status && CMR_SIGN_STATUS_LABELS[body.status]
          ? ` — ${CMR_SIGN_STATUS_LABELS[body.status]}`
          : "";
      setFeedback({
        type: "success",
        text: `Handtekening opgeslagen${statusText}.`,
      });
      return true;
    } catch (err) {
      setFeedback({
        type: "error",
        text: getErrorMessage(err) || "Ondertekenen mislukt.",
      });
      return false;
    } finally {
      setSigningSaving(false);
    }
  };

  if (loading || !shipment) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-8 lg:px-8 space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-[var(--bg-elevated)]" />
        <div className="h-44 animate-pulse rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
        <div className="h-72 animate-pulse rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]" />
      </div>
    );
  }

  const currentStepIdx = LINEAR_STEPS.indexOf(shipment.status);
  const displayPrice = shipment.agreed_price_eur ?? shipment.target_price_eur;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 lg:px-8 space-y-5">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/shipments"
          className="inline-flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Terug naar ritten
        </Link>

        {(shipment.status === "open" || shipment.status === "matched") &&
          (isDemoMode || userId === shipment.dealer_id) && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleTransitionStatus("cancelled")}
              className="h-8 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--status-danger)] hover:border-[var(--status-danger)]"
            >
              Annuleren
            </button>
          )}
      </div>

      {feedback && (
        <div
          className={`rounded-[8px] border px-3.5 py-2.5 text-[13px] ${
            feedback.type === "success"
              ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
              : "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Shipment Summary + Flat Status Bar */}
      <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-semibold tabular-nums text-[var(--text-primary)]">
                {shipment.reference_code}
              </span>
              {shipment.license_plate && (
                <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-semibold tabular-nums text-[var(--text-primary)]">
                  {shipment.vehicle_country} ·{" "}
                  {formatLicensePlate(
                    shipment.license_plate,
                    shipment.vehicle_country
                  )}
                </span>
              )}
              {shipment.rdw_verified && (
                <span className="text-[11px] font-medium text-[var(--status-available)]">
                  RDW geverifieerd
                </span>
              )}
            </div>
            <h1 className="mt-2 text-[20px] font-semibold text-[var(--text-primary)]">
              {shipment.make} {shipment.model}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)]">
              {shipment.vin && (
                <span className="tabular-nums">VIN {shipment.vin}</span>
              )}
              {shipment.weight_kg && (
                <span className="tabular-nums">{shipment.weight_kg} kg</span>
              )}
              {(shipment.length_mm || shipment.width_mm || shipment.height_mm) && (
                <span className="tabular-nums">
                  {[
                    shipment.length_mm ? `L ${shipment.length_mm}` : null,
                    shipment.width_mm ? `B ${shipment.width_mm}` : null,
                    shipment.height_mm ? `H ${shipment.height_mm}` : null,
                  ]
                    .filter(Boolean)
                    .join(" × ")}{" "}
                  mm
                </span>
              )}
              {shipment.pickup_reference && (
                <span className="tabular-nums font-medium text-[var(--text-primary)]">
                  Vrijgavecode: {shipment.pickup_reference}
                </span>
              )}
              <span>{shipment.is_running ? "Rijdend" : "Niet-rijdend"}</span>
              {shipment.requires_winch && (
                <span className="text-[var(--status-warning)] font-medium">
                  Lier verplicht
                </span>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-[20px] font-semibold tabular-nums text-[var(--text-primary)]">
              {displayPrice != null ? `€${displayPrice}` : "Op bod"}
            </div>
            <div className="text-[12px] text-[var(--text-secondary)]">
              {shipment.agreed_price_eur != null
                ? "Afgesproken prijs"
                : shipment.pricing_mode === "fixed"
                ? "Vaste prijs"
                : "Bieden"}
            </div>
          </div>
        </div>

        {/* Flat Status Stepper */}
        {shipment.status === "cancelled" ? (
          <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-center text-[13px] font-medium text-[var(--status-danger)]">
            Geannuleerd
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {LINEAR_STEPS.map((step, idx) => {
              const done = currentStepIdx > idx;
              const current = currentStepIdx === idx;
              return (
                <div
                  key={step}
                  className={`flex items-center justify-between rounded-[8px] border px-3 py-2 text-[12px] font-medium ${
                    done
                      ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
                      : current
                      ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  <span>{SHIPMENT_STATUS_LABELS[step]}</span>
                  {done && <Check className="h-3.5 w-3.5" />}
                </div>
              );
            })}
          </div>
        )}

        {/* Pickup -> Dropoff */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              Ophaaladres
            </div>
            <div className="mt-1 text-[13px] font-semibold text-[var(--text-primary)]">
              {shipment.pickup_company || shipment.pickup_city}
            </div>
            <div className="text-[12px] text-[var(--text-secondary)]">
              {shipment.pickup_address}, {shipment.pickup_postal_code ?? ""}{" "}
              {shipment.pickup_city} ({shipment.pickup_country})
            </div>
          </div>

          <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              Losadres
            </div>
            <div className="mt-1 text-[13px] font-semibold text-[var(--text-primary)]">
              {shipment.dropoff_company || shipment.dropoff_city}
            </div>
            <div className="text-[12px] text-[var(--text-secondary)]">
              {shipment.dropoff_address}, {shipment.dropoff_postal_code ?? ""}{" "}
              {shipment.dropoff_city} ({shipment.dropoff_country})
            </div>
          </div>
        </div>

        {shipment.sender_instructions && (
          <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[12px] text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">Instructies:</strong>{" "}
            {shipment.sender_instructions}
          </div>
        )}
      </section>

      {/* Open Shipment: Accept or Bid */}
      {shipment.status === "open" && (
        <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            {shipment.pricing_mode === "fixed"
              ? "Rit accepteren"
              : `Biedingen (${offers.length})`}
          </h2>

          {!isDemoMode && userRole === "transporter" && !userIsVerified && (
            <div className="rounded-[8px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-3.5 py-2.5 text-[12px] text-[var(--status-warning)]">
              Uw transporteursaccount is nog niet geverifieerd. Alleen
              geverifieerde transporteurs kunnen bieden of vaste ritten
              accepteren.
            </div>
          )}

          {shipment.pricing_mode === "fixed" ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleAcceptFixed}
              className="flex min-h-[48px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              Accepteren voor €{shipment.target_price_eur ?? "-"}
            </button>
          ) : (
            <div className="space-y-3">
              {(userRole === "transporter" || isDemoMode) && (
                <form
                  onSubmit={handleSubmitBid}
                  className="grid gap-2.5 sm:grid-cols-12"
                >
                  <input
                    type="number"
                    min={1}
                    required
                    value={bidPrice}
                    onChange={(e) => setBidPrice(e.target.value)}
                    placeholder="Bod (€)"
                    className="h-12 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] font-semibold tabular-nums text-[var(--text-primary)] sm:col-span-3"
                  />
                  <input
                    type="text"
                    value={bidMessage}
                    onChange={(e) => setBidMessage(e.target.value)}
                    placeholder="Opmerking (beschikbaarheid / lier)"
                    className="h-12 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] sm:col-span-6"
                  />
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="min-h-[48px] rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)] sm:col-span-3"
                  >
                    Bod plaatsen
                  </button>
                </form>
              )}

              {offers.length === 0 ? (
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Nog geen biedingen ontvangen.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                  {offers.map((offer) => (
                    <div
                      key={offer.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                    >
                      <div>
                        <div className="text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
                          €{offer.price_eur}
                        </div>
                        {offer.message && (
                          <div className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                            {offer.message}
                          </div>
                        )}
                      </div>
                      {offer.status === "pending" &&
                        (userRole === "dealer" || isDemoMode) && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleAcceptOffer(offer)}
                            className="min-h-[44px] rounded-[8px] bg-[var(--accent-primary)] px-4 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                          >
                            Accepteren
                          </button>
                        )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Aviso versturen (wanneer gematched) */}
      {shipment.status === "matched" && (
        <AvisoPanel
          shipmentId={shipment.id}
          pickupCountry={shipment.pickup_country}
          pickupContactEmail={shipment.pickup_contact_email}
          isDemoMode={isDemoMode}
          defaultOpen={avisoAutoOpen}
        />
      )}

      {/* Afhaalmachtiging (NL / DE / EN) */}
      {shipment.status !== "cancelled" && (
        <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Afhaalmachtiging (NL / DE / EN)
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                AVG-veilig zonder ID-scans of BSN.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAuthOpen((v) => !v)}
              className="min-h-[40px] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
            >
              {authOpen ? "Sluiten" : "Afhaalmachtiging maken"}
            </button>
          </div>

          {authOpen && (
            <form
              onSubmit={handleGenerateAuthorization}
              className="space-y-3 border-t border-[var(--border-subtle)] pt-3.5"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                    Taal
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(["nl", "de", "en"] as DocLang[]).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setAuthLang(lang)}
                        className={`h-10 rounded-[8px] border text-[12px] font-semibold uppercase ${
                          authLang === lang
                            ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                    Kenteken oprijwagen *
                  </label>
                  <input
                    type="text"
                    required
                    value={authTruckPlate}
                    onChange={(e) =>
                      setAuthTruckPlate(e.target.value.toUpperCase())
                    }
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] font-semibold tabular-nums uppercase text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                    Naam chauffeur *
                  </label>
                  <input
                    type="text"
                    required
                    value={authDriverName}
                    onChange={(e) => setAuthDriverName(e.target.value)}
                    placeholder="Mark van Dijk"
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  ID-notitie (optioneel, nooit BSN of volledig documentnummer)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={authIdNote}
                  onChange={(e) => setAuthIdNote(e.target.value)}
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)]"
                />
              </div>

              <button
                type="submit"
                disabled={actionBusy}
                className="min-h-[44px] rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
              >
                Machtiging genereren ({authLang.toUpperCase()})
              </button>
            </form>
          )}
        </section>
      )}

      {/* 6-Foto Check, Vak 18, Handtekening & Release Gate */}
      {shipment.status !== "open" && shipment.status !== "cancelled" && (
        <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-5">
          {/* Phase Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
            <button
              type="button"
              onClick={() => {
                setActivePhase("pickup");
                setActiveSignerRole("sender");
              }}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] text-[13px] font-medium ${
                activePhase === "pickup"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <span>Laden</span>
              <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                {6 - pickupMissing.length}/6
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActivePhase("dropoff");
                setActiveSignerRole("consignee");
              }}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[6px] text-[13px] font-medium ${
                activePhase === "dropoff"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              <span>Lossen</span>
              <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                {6 - dropoffMissing.length}/6
              </span>
            </button>
          </div>

          <SixPhotoChecklist
            shipmentId={shipment.id}
            phase={activePhase}
            photos={photos}
            disabled={shipment.status === "delivered"}
            isDemoMode={isDemoMode}
            onPhotoUploaded={(p) =>
              setPhotos((prev) => [
                ...prev.filter(
                  (x) =>
                    x.slot === "extra_damage" ||
                    !(x.phase === p.phase && x.slot === p.slot)
                ),
                p,
              ])
            }
          />

          {/* CMR Vak 18 & 19 */}
          <div className="border-t border-[var(--border-subtle)] pt-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                CMR Vak 18 (Voorbehoud / schade) &amp; Vak 19
              </h3>
              <div className="flex items-center gap-1">
                {(["nl", "de", "en"] as DocLang[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    disabled={cmrHasAnySignature}
                    onClick={() => setCmrLang(lang)}
                    className={`h-8 rounded-[6px] border px-2.5 text-[11px] font-semibold uppercase ${
                      cmrLang === lang
                        ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  Vak 18 — Voorbehoud en schade-opmerkingen
                </label>
                <textarea
                  rows={3}
                  disabled={cmrHasAnySignature}
                  value={box18}
                  onChange={(e) => setBox18(e.target.value)}
                  placeholder="Schade-opmerkingen of 'Geen zichtbare schade'"
                  className="w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--status-warning)] focus:outline-none disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                  Vak 19 — Bijzondere overeenkomsten
                </label>
                <textarea
                  rows={3}
                  disabled={cmrHasAnySignature}
                  value={box19}
                  onChange={(e) => setBox19(e.target.value)}
                  placeholder="2 sleutels, kentekenbewijs, COC..."
                  className="w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            {cmrHasAnySignature ? (
              <div className="inline-flex items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                <Lock className="h-3.5 w-3.5 text-[var(--status-available)]" />
                CMR ({latestCmr?.doc_number}) vergrendeld na ondertekening.
              </div>
            ) : (
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleGenerateCmr}
                className="min-h-[44px] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
              >
                {latestCmr
                  ? `CMR bijwerken (${latestCmr.doc_number})`
                  : "CMR-vrachtbrief aanmaken"}
              </button>
            )}
          </div>

          {/* Handtekening-canvas */}
          <div className="border-t border-[var(--border-subtle)] pt-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Handtekening ({activePhase === "pickup" ? "Laden" : "Lossen"})
              </h3>
              <div className="flex flex-wrap gap-2 text-[11px]">
                {activePhase === "pickup" ? (
                  <>
                    <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)]">
                      Afzender:{" "}
                      <strong
                        className={
                          latestCmr?.pickup_sender_signature_path
                            ? "text-[var(--status-available)]"
                            : "text-[var(--text-primary)]"
                        }
                      >
                        {latestCmr?.pickup_sender_signature_path
                          ? "Getekend"
                          : "Open"}
                      </strong>
                    </span>
                    <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)]">
                      Vervoerder:{" "}
                      <strong
                        className={
                          latestCmr?.pickup_carrier_signature_path
                            ? "text-[var(--status-available)]"
                            : "text-[var(--text-primary)]"
                        }
                      >
                        {latestCmr?.pickup_carrier_signature_path
                          ? "Getekend"
                          : "Open"}
                      </strong>
                    </span>
                  </>
                ) : (
                  <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)]">
                    Ontvanger:{" "}
                    <strong
                      className={
                        latestCmr?.dropoff_consignee_signature_path
                          ? "text-[var(--status-available)]"
                          : "text-[var(--text-primary)]"
                      }
                    >
                      {latestCmr?.dropoff_consignee_signature_path
                        ? "Getekend"
                        : "Open"}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            {activePhase === "pickup" && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSignerRole("sender")}
                  className={`min-h-[48px] rounded-[8px] border text-[12px] font-medium ${
                    activeSignerRole === "sender"
                      ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  Afzender (Vak 22)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSignerRole("carrier")}
                  className={`min-h-[48px] rounded-[8px] border text-[12px] font-medium ${
                    activeSignerRole === "carrier"
                      ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                  }`}
                >
                  Vervoerder (Vak 23)
                </button>
              </div>
            )}

            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Naam ondertekenaar
              </label>
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Volledige naam"
                className="h-11 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <SignatureCanvas
              onSave={handleSignCmr}
              saving={signingSaving}
              saveLabel="Handtekening opslaan"
            />
          </div>

          {/* Smart Release Gate */}
          <div className="border-t border-[var(--border-subtle)] pt-5 space-y-2.5">
            {activePhase === "pickup" && shipment.status === "matched" && (
              <>
                {!canConfirmLoaded && (
                  <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[12px] text-[var(--text-secondary)] space-y-1">
                    <div className="font-medium text-[var(--text-primary)]">
                      Nog vereist voor vrijgave:
                    </div>
                    {pickupMissing.length > 0 && (
                      <div>
                        • {pickupMissing.length} verplichte foto&apos;s (
                        {pickupMissing
                          .map(
                            (s) =>
                              PHOTO_SLOT_LABELS_NL[
                                s as keyof typeof PHOTO_SLOT_LABELS_NL
                              ]
                          )
                          .join(", ")}
                        )
                      </div>
                    )}
                    {!pickupSignaturesReady && (
                      <div>
                        • Handtekening afzender en vervoerder op de CMR
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canConfirmLoaded || actionBusy}
                  onClick={() => handleTransitionStatus("loaded")}
                  className="flex min-h-[50px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:bg-[var(--bg-elevated)] disabled:text-[var(--text-secondary)]"
                >
                  Bevestig als geladen
                </button>
              </>
            )}

            {activePhase === "dropoff" && shipment.status === "loaded" && (
              <>
                {!canConfirmDelivered && (
                  <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[12px] text-[var(--text-secondary)] space-y-1">
                    <div className="font-medium text-[var(--text-primary)]">
                      Nog vereist voor aflevering:
                    </div>
                    {dropoffMissing.length > 0 && (
                      <div>
                        • {dropoffMissing.length} verplichte losfoto&apos;s (
                        {dropoffMissing
                          .map(
                            (s) =>
                              PHOTO_SLOT_LABELS_NL[
                                s as keyof typeof PHOTO_SLOT_LABELS_NL
                              ]
                          )
                          .join(", ")}
                        )
                      </div>
                    )}
                    {!dropoffSignatureReady && (
                      <div>• Handtekening ontvanger (Vak 24) op de CMR</div>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canConfirmDelivered || actionBusy}
                  onClick={() => handleTransitionStatus("delivered")}
                  className="flex min-h-[50px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:bg-[var(--bg-elevated)] disabled:text-[var(--text-secondary)]"
                >
                  Bevestig als afgeleverd
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* Documents List */}
      <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Documenten ({documents.length})
          </h2>
          <Link
            href="/documents"
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--accent-primary)] hover:underline"
          >
            Open in Documenten <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {documents.length === 0 ? (
          <p className="text-[12px] text-[var(--text-secondary)]">
            Nog geen documenten aangemaakt voor deze rit.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3"
              >
                <div>
                  <div className="flex items-center gap-2 text-[13px]">
                    <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                      {doc.doc_number}
                    </span>
                    <span className="rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                      {doc.doc_type === "cmr" ? "CMR" : "Machtiging"} ·{" "}
                      {doc.language}
                    </span>
                    {doc.revoked_at && (
                      <span className="rounded-[5px] bg-[var(--status-danger)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-danger)]">
                        Ingetrokken
                      </span>
                    )}
                    {doc.doc_type === "authorization" && doc.verification_token && (
                      <Link
                        href={`/verify/${encodeURIComponent(doc.verification_token)}`}
                        target="_blank"
                        className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        QR-check
                      </Link>
                    )}
                  </div>
                  {doc.emailed_to.length > 0 && (
                    <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      Gemaild naar: {doc.emailed_to.join(", ")}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <Link
                    href={`/documents?doc=${encodeURIComponent(doc.id)}`}
                    className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[12px] font-medium text-[var(--text-primary)]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Preview
                  </Link>
                  <a
                    href={
                      isDemoMode
                        ? "#demo"
                        : `/api/documents/${doc.id}/download`
                    }
                    onClick={(e) => {
                      if (isDemoMode) {
                        e.preventDefault();
                        setFeedback({
                          type: "success",
                          text: `Download loopt live via /api/documents/${doc.id}/download.`,
                        });
                      }
                    }}
                    className="inline-flex h-9 items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] font-medium text-[var(--text-primary)]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PDF
                  </a>
                  <button
                    type="button"
                    onClick={() => setEmailModalDoc(doc)}
                    className="inline-flex h-9 items-center gap-1 rounded-[8px] bg-[var(--accent-primary)] px-3 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    Mailen
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
          {CMR_DISCLAIMER_NL}
        </p>
      </section>

      {emailModalDoc && (
        <EmailDocumentModal
          open={Boolean(emailModalDoc)}
          shipmentId={shipment.id}
          documentId={emailModalDoc.id}
          docNumber={emailModalDoc.doc_number}
          docTypeLabel={
            emailModalDoc.doc_type === "cmr"
              ? "CMR-vrachtbrief"
              : "Afhaalmachtiging"
          }
          defaultRecipients={emailModalDoc.emailed_to}
          onClose={() => setEmailModalDoc(null)}
          onSent={(recipients) => {
            setDocuments((prev) =>
              prev.map((d) =>
                d.id === emailModalDoc.id
                  ? {
                      ...d,
                      emailed_to: Array.from(
                        new Set([...d.emailed_to, ...recipients])
                      ),
                    }
                  : d
              )
            );
          }}
        />
      )}
    </div>
  );
}
