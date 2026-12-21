"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  Anchor,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Euro,
  FileCheck2,
  FileText,
  Lock,
  Mail,
  PenTool,
  Shield,
  Sparkles,
  Truck,
  XCircle,
} from "lucide-react";
import {
  DEMO_DOCUMENTS,
  DEMO_OFFERS,
  DEMO_PHOTOS,
  DEMO_SHIPMENTS,
} from "@/components/lib/demo-data";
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
  completed: "Volledig ondertekend (laden & lossen)",
};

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
  const [userId, setUserId] = useState<string>("demo-user-0000");
  const [isDemoMode, setIsDemoMode] = useState(!supabaseReady);
  const [loading, setLoading] = useState(true);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Bid submission state
  const [bidPrice, setBidPrice] = useState("");
  const [bidMessage, setBidMessage] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Authorization generator state
  const [authOpen, setAuthOpen] = useState(false);
  const [authLang, setAuthLang] = useState<DocLang>("nl");
  const [authTruckPlate, setAuthTruckPlate] = useState("V-123-AB");
  const [authDriverName, setAuthDriverName] = useState("");
  const [authIdNote, setAuthIdNote] = useState("ID ter plaatse gecontroleerd");

  // Phase inspection & CMR state
  const [activePhase, setActivePhase] = useState<PhotoPhase>("pickup");
  const [cmrLang, setCmrLang] = useState<DocLang>("nl");
  const [box18, setBox18] = useState("");
  const [box19, setBox19] = useState("");
  const [activeSignerRole, setActiveSignerRole] =
    useState<SignerRole>("sender");
  const [signerName, setSignerName] = useState("");
  const [signingSaving, setSigningSaving] = useState(false);

  // Email modal state
  const [emailModalDoc, setEmailModalDoc] =
    useState<TransportDocumentRow | null>(null);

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
        .select("role, contact_name")
        .eq("id", user.id)
        .single();
      if (prof?.role) setUserRole(prof.role);
      if (prof?.contact_name) setSignerName(prof.contact_name);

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
      setActivePhase(
        shipData.status === "loaded" || shipData.status === "delivered"
          ? "dropoff"
          : "pickup"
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

  // Strict 6-photo + signature gate booleans (ANTIGRAVITY.md rule 6)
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
        setFeedback({
          type: "success",
          text: "Rit direct geaccepteerd op vaste meeneemprijs (Demo-modus).",
        });
        return;
      }

      const { data, error } = await supabase.rpc("accept_fixed_shipment", {
        p_shipment_id: shipment.id,
      });
      if (error) throw error;
      if (data) setShipment(data);
      setFeedback({
        type: "success",
        text: "Rit atomisch geaccepteerd! Je kunt nu de afhaalmachtiging en 6-foto check starten.",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setFeedback({
        type: "error",
        text: /verified/i.test(msg)
          ? "Account nog niet geverifieerd. Alleen geverifieerde transporteurs kunnen ritten direct accepteren."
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
        const newOffer: ShipmentOfferRow = {
          id: `demo-offer-${Date.now()}`,
          shipment_id: shipment.id,
          transporter_id: userId,
          price_eur: price,
          proposed_pickup_at: null,
          message: bidMessage.trim() || null,
          status: "pending",
          created_at: new Date().toISOString(),
        };
        setOffers((prev) => [newOffer, ...prev]);
        setBidPrice("");
        setBidMessage("");
        setFeedback({
          type: "success",
          text: `Bod van €${price} geplaatst (Demo-modus).`,
        });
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
      setFeedback({ type: "success", text: `Bod van €${price} ingediend.` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setFeedback({
        type: "error",
        text: /verified|policy/i.test(msg)
          ? "Alleen geverifieerde transporteurs kunnen bieden op open ritten."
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
        setFeedback({
          type: "success",
          text: `Bod van €${offer.price_eur} geaccepteerd (Demo-modus).`,
        });
        return;
      }

      const { data, error } = await supabase.rpc("accept_offer", {
        p_offer_id: offer.id,
      });
      if (error) throw error;
      if (data) setShipment(data);
      await loadData();
      setFeedback({
        type: "success",
        text: `Bod van €${offer.price_eur} atomisch geaccepteerd!`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Kon bod niet accepteren.",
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
          text: `Ritstatus bijgewerkt naar "${SHIPMENT_STATUS_LABELS[newStatus]}" (Demo-modus).`,
        });
        return;
      }

      const { data, error } = await supabase.rpc("transition_shipment_status", {
        p_shipment_id: shipment.id,
        p_new_status: newStatus,
      });
      if (error) throw error;
      if (data) setShipment(data);
      if (newStatus === "loaded") setActivePhase("dropoff");
      setFeedback({
        type: "success",
        text: `Status bevestigd: ${SHIPMENT_STATUS_LABELS[newStatus]}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Statustransitie niet toegestaan.",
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
        text: "AVG-beveiliging: vul nooit een BSN of volledig paspoort-/rijbewijsnummer in. Gebruik bijv. 'ID ter plaatse gecontroleerd' of max. de laatste 4 tekens.",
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
          text: `Afhaalmachtiging ${docNumber} (${authLang.toUpperCase()}) aangemaakt (Demo-modus).`,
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
        code?: string;
      } | null;
      if (!res.ok) {
        const fallback =
          res.status === 403
            ? "Geen toegang of rit niet gevonden (alleen de handelaar kan een machtiging maken)."
            : "Genereren mislukt.";
        throw new Error(body?.error ?? fallback);
      }

      await loadData();
      setAuthOpen(false);
      setFeedback({
        type: "success",
        text: `Afhaalmachtiging ${body?.doc_number ?? ""} gegenereerd!`,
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
          text: `Digitale CMR ${docNumber} met vak 18/19 aangemaakt (Demo-modus).`,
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
        signed_url?: string;
        error?: string;
        code?: string;
      } | null;
      if (!res.ok) {
        if (res.status === 409 && body?.code === "cmr_already_signed") {
          await loadData();
        }
        const fallback =
          res.status === 403
            ? "Geen toegang tot deze rit of niet gevonden."
            : "CMR genereren mislukt.";
        throw new Error(body?.error ?? fallback);
      }
      await loadData();
      setFeedback({
        type: "success",
        text: `Digitale CMR ${body?.doc_number ?? ""} gegenereerd.`,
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

  const handleSignCmr = async (dataUrl: string) => {
    if (!shipment) return;
    if (!signerName.trim()) {
      setFeedback({
        type: "error",
        text: "Vul eerst de naam van de ondertekenaar in.",
      });
      return;
    }

    setFeedback(null);
    setSigningSaving(true);
    try {
      const targetPhase: PhotoPhase =
        activeSignerRole === "consignee" ? "dropoff" : "pickup";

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
          text: `Handtekening (${activeSignerRole}) opgeslagen met tijdstempel (Demo-modus).`,
        });
        return;
      }

      if (!latestCmr) {
        setFeedback({
          type: "error",
          text: "Maak eerst de concept-CMR aan met de knop 'Digitale CMR aanmaken' voordat je ondertekent.",
        });
        return;
      }

      const coords = await tryGetBrowserGps();

      const res = await fetch("/api/documents/cmr/sign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document_id: latestCmr.id,
          phase: targetPhase,
          signer_role: activeSignerRole,
          signer_name: signerName.trim(),
          signature_data_url: dataUrl,
          ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        }),
      });

      const body = (await res.json().catch(() => null)) as {
        document_id?: string;
        signed_url?: string;
        status?: CmrSignStatus;
        error?: string;
        code?: string;
      } | null;
      if (!res.ok) {
        const fallback =
          res.status === 403
            ? "Geen toegang tot dit CMR-document of niet gevonden."
            : "Ondertekenen mislukt.";
        throw new Error(body?.error ?? fallback);
      }
      await loadData();
      const statusText =
        body?.status && CMR_SIGN_STATUS_LABELS[body.status]
          ? ` — ${CMR_SIGN_STATUS_LABELS[body.status]}`
          : "";
      setFeedback({
        type: "success",
        text: `Handtekening opgeslagen en CMR-PDF bijgewerkt${statusText}${
          coords ? " (incl. GPS)" : ""
        }.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Ondertekenen mislukt.",
      });
    } finally {
      setSigningSaving(false);
    }
  };

  if (loading || !shipment) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-[#94A3B8]">
        Ritgegevens laden...
      </div>
    );
  }

  const currentStepIdx = LINEAR_STEPS.indexOf(shipment.status);
  const displayPrice = shipment.agreed_price_eur ?? shipment.target_price_eur;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 lg:px-6 lg:py-8 space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/shipments"
          className="inline-flex items-center gap-1.5 text-sm text-[#94A3B8] hover:text-[#F8FAFC]"
        >
          <ArrowLeft className="h-4 w-4" />
          Terug naar ritten
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {isDemoMode && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-2.5 py-1 text-xs font-medium text-[#F59E0B]">
              <Sparkles className="h-3.5 w-3.5" /> Demo-rit
            </span>
          )}

          {(shipment.status === "open" || shipment.status === "matched") && (
            <button
              type="button"
              disabled={actionBusy}
              onClick={() => handleTransitionStatus("cancelled")}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] border border-[#EF4444]/40 bg-[#EF4444]/10 px-3.5 text-xs font-semibold text-[#FCA5A5] hover:bg-[#EF4444]/20"
            >
              <XCircle className="h-4 w-4" />
              Rit annuleren
            </button>
          )}
        </div>
      </div>

      {/* Feedback Toast */}
      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-[10px] border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#A7F3D0]"
              : "border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Header & Linear Status Flow */}
      <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#1A2742] px-2.5 py-1 text-xs font-bold tabular-nums text-[#F8FAFC]">
                {shipment.reference_code}
              </span>
              {shipment.license_plate && (
                <span className="rounded border border-[#263554] bg-[#0B1220] px-2.5 py-1 text-xs font-bold tabular-nums text-[#F97316]">
                  {shipment.vehicle_country} · {shipment.license_plate}
                </span>
              )}
              {shipment.rdw_verified && (
                <span className="rounded-full bg-[#10B981]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
                  RDW geverifieerd
                </span>
              )}
            </div>
            <h1 className="mt-2.5 text-2xl font-bold text-[#F8FAFC]">
              {shipment.make} {shipment.model}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
              {shipment.vin && (
                <span className="tabular-nums">VIN: {shipment.vin}</span>
              )}
              {shipment.weight_kg && (
                <span className="tabular-nums">{shipment.weight_kg} kg</span>
              )}
              <span>{shipment.is_running ? "Rijdend" : "Niet-rijdend"}</span>
              {shipment.requires_winch && (
                <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                  <Anchor className="h-3.5 w-3.5" /> Lier verplicht
                </span>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="inline-flex items-center gap-0.5 text-2xl font-bold tabular-nums text-[#F97316]">
              <Euro className="h-5 w-5" />
              {displayPrice != null ? displayPrice : "Op bod"}
            </div>
            <div className="text-xs text-[#94A3B8]">
              {shipment.agreed_price_eur != null
                ? "Afgesproken ritprijs (excl. BTW)"
                : shipment.pricing_mode === "fixed"
                ? "Vaste meeneemprijs"
                : "Bieden geopend"}
            </div>
          </div>
        </div>

        {/* Status Bar */}
        {shipment.status === "cancelled" ? (
          <div className="rounded-[10px] border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-center text-sm font-semibold text-[#FCA5A5]">
            Deze rit is geannuleerd
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {LINEAR_STEPS.map((step, idx) => {
              const done = currentStepIdx > idx;
              const current = currentStepIdx === idx;
              return (
                <div
                  key={step}
                  className={`rounded-[10px] border px-3 py-2.5 text-center transition-colors ${
                    done
                      ? "border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]"
                      : current
                      ? "border-[#F97316] bg-[#F97316]/15 text-[#F8FAFC]"
                      : "border-[#263554] bg-[#0B1220] text-[#64748B]"
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                    Stap {idx + 1}
                  </div>
                  <div className="mt-0.5 text-xs font-bold">
                    {SHIPMENT_STATUS_LABELS[step]}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Pickup -> Dropoff Addresses */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-[10px] border border-[#263554] bg-[#0B1220] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#10B981]">
              Ophalen (Afzender)
            </div>
            <div className="mt-1 text-sm font-bold text-[#F8FAFC]">
              {shipment.pickup_company || shipment.pickup_city}
            </div>
            <div className="text-xs text-[#94A3B8]">
              {shipment.pickup_address}, {shipment.pickup_postal_code ?? ""}{" "}
              {shipment.pickup_city} ({shipment.pickup_country})
            </div>
            {(shipment.pickup_contact_name || shipment.pickup_contact_phone) && (
              <div className="mt-1.5 text-xs text-[#CBD5E1] tabular-nums">
                {shipment.pickup_contact_name}{" "}
                {shipment.pickup_contact_phone &&
                  `· ${shipment.pickup_contact_phone}`}
              </div>
            )}
          </div>

          <div className="rounded-[10px] border border-[#263554] bg-[#0B1220] p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#F97316]">
              Afleveren (Ontvanger)
            </div>
            <div className="mt-1 text-sm font-bold text-[#F8FAFC]">
              {shipment.dropoff_company || shipment.dropoff_city}
            </div>
            <div className="text-xs text-[#94A3B8]">
              {shipment.dropoff_address}, {shipment.dropoff_postal_code ?? ""}{" "}
              {shipment.dropoff_city} ({shipment.dropoff_country})
            </div>
            {(shipment.dropoff_contact_name ||
              shipment.dropoff_contact_phone) && (
              <div className="mt-1.5 text-xs text-[#CBD5E1] tabular-nums">
                {shipment.dropoff_contact_name}{" "}
                {shipment.dropoff_contact_phone &&
                  `· ${shipment.dropoff_contact_phone}`}
              </div>
            )}
          </div>
        </div>

        {shipment.sender_instructions && (
          <div className="rounded-[10px] border border-[#263554] bg-[#0B1220] px-4 py-3 text-xs text-[#CBD5E1]">
            <strong className="text-[#F8FAFC]">Instructies afzender:</strong>{" "}
            {shipment.sender_instructions}
          </div>
        )}
      </section>

      {/* OPEN SHIPMENT: ACCEPT OR BIDDING */}
      {shipment.status === "open" && (
        <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#F8FAFC]">
              {shipment.pricing_mode === "fixed"
                ? "Direct accepteren (vaste prijs)"
                : "Biedingen op deze rit"}
            </h2>
            <span className="text-xs text-[#94A3B8]">
              {shipment.pricing_mode === "fixed"
                ? "Eerste geverifieerde transporteur wint atomisch"
                : `${offers.length} ${offers.length === 1 ? "bod" : "biedingen"}`}
            </span>
          </div>

          {shipment.pricing_mode === "fixed" ? (
            <button
              type="button"
              disabled={actionBusy}
              onClick={handleAcceptFixed}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-6 text-base font-bold text-white hover:bg-[#EA580C] disabled:opacity-50"
            >
              <Truck className="h-5 w-5" />
              Direct accepteren voor €{shipment.target_price_eur ?? "-"}
            </button>
          ) : (
            <div className="space-y-4">
              {/* Place a bid form (for transporters or demo) */}
              {(userRole === "transporter" || isDemoMode) && (
                <form
                  onSubmit={handleSubmitBid}
                  className="grid gap-3 rounded-[10px] border border-[#263554] bg-[#0B1220] p-4 sm:grid-cols-12"
                >
                  <div className="sm:col-span-3">
                    <label className="mb-1 block text-xs text-[#94A3B8]">
                      Jouw bod (€)
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={bidPrice}
                      onChange={(e) => setBidPrice(e.target.value)}
                      placeholder={String(shipment.target_price_eur ?? 320)}
                      className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm font-bold tabular-nums text-[#F8FAFC]"
                    />
                  </div>
                  <div className="sm:col-span-6">
                    <label className="mb-1 block text-xs text-[#94A3B8]">
                      Opmerking (beschikbaarheid / trailer)
                    </label>
                    <input
                      type="text"
                      value={bidMessage}
                      onChange={(e) => setBidMessage(e.target.value)}
                      placeholder="Bijv. morgenochtend ophalen, lier aanwezig"
                      className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC]"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-end">
                    <button
                      type="submit"
                      disabled={actionBusy}
                      className="flex h-12 w-full items-center justify-center rounded-[10px] bg-[#F97316] px-4 text-sm font-semibold text-white hover:bg-[#EA580C]"
                    >
                      Bod plaatsen
                    </button>
                  </div>
                </form>
              )}

              {/* Existing Offers List */}
              {offers.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">
                  Nog geen biedingen ontvangen. Zodra een geverifieerde
                  transporteur biedt, verschijnt het bod hier.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {offers.map((offer) => (
                    <div
                      key={offer.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#263554] bg-[#0B1220] p-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-bold tabular-nums text-[#F97316]">
                            €{offer.price_eur}
                          </span>
                          <span className="rounded-full bg-[#1A2742] px-2 py-0.5 text-[11px] font-medium text-[#94A3B8]">
                            {offer.status}
                          </span>
                        </div>
                        {offer.message && (
                          <p className="mt-1 text-xs text-[#CBD5E1]">
                            {offer.message}
                          </p>
                        )}
                      </div>

                      {offer.status === "pending" &&
                        (userRole === "dealer" || isDemoMode) && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => handleAcceptOffer(offer)}
                            className="inline-flex min-h-[48px] items-center gap-1.5 rounded-[10px] bg-[#10B981] px-4 text-xs font-bold text-[#0B1220] hover:bg-[#059669]"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Bod accepteren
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

      {/* PICKUP AUTHORIZATION (NL / DE / EN — AVG SAFE) */}
      {shipment.status !== "cancelled" && (
        <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileCheck2 className="h-5 w-5 text-[#F97316]" />
              <div>
                <h2 className="text-base font-bold text-[#F8FAFC]">
                  Afhaalmachtiging (NL / DE / EN)
                </h2>
                <p className="text-xs text-[#94A3B8]">
                  AVG-veilig: géén ID-kopieën of BSN — alleen chauffeur,
                  kenteken oprijwagen en controle ter plaatse.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setAuthOpen((v) => !v)}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] border border-[#F97316] bg-[#F97316]/15 px-4 text-sm font-semibold text-[#F97316] hover:bg-[#F97316]/25"
            >
              <FileText className="h-4 w-4" />
              {authOpen ? "Sluit formulier" : "Afhaalmachtiging maken"}
            </button>
          </div>

          {authOpen && (
            <form
              onSubmit={handleGenerateAuthorization}
              className="space-y-4 rounded-[12px] border border-[#263554] bg-[#0B1220] p-4"
            >
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs text-[#94A3B8]">
                    Taal document
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(["nl", "de", "en"] as DocLang[]).map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => setAuthLang(lang)}
                        className={`min-h-[44px] rounded-[8px] border text-xs font-bold uppercase ${
                          authLang === lang
                            ? "border-[#F97316] bg-[#F97316] text-white"
                            : "border-[#263554] bg-[#1A2742] text-[#94A3B8]"
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs text-[#94A3B8]">
                    Kenteken oprijwagen *
                  </label>
                  <input
                    type="text"
                    required
                    value={authTruckPlate}
                    onChange={(e) =>
                      setAuthTruckPlate(e.target.value.toUpperCase())
                    }
                    placeholder="V-123-AB"
                    className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm font-bold tabular-nums uppercase text-[#F8FAFC]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs text-[#94A3B8]">
                    Volledige naam chauffeur *
                  </label>
                  <input
                    type="text"
                    required
                    value={authDriverName}
                    onChange={(e) => setAuthDriverName(e.target.value)}
                    placeholder="Mark van Dijk"
                    className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#94A3B8]">
                  AVG-veilige ID-notitie (géén BSN of volledig documentnummer)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={authIdNote}
                  onChange={(e) => setAuthIdNote(e.target.value)}
                  placeholder="ID ter plaatse gecontroleerd"
                  className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-[#10B981]">
                  <Shield className="h-3.5 w-3.5" /> AVG-compliant: geen
                  ID-scans opgeslagen
                </span>
                <button
                  type="submit"
                  disabled={actionBusy}
                  className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-sm font-semibold text-white hover:bg-[#EA580C]"
                >
                  Genereer machtiging ({authLang.toUpperCase()})
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* 6-PHOTO CHECK + BOX 18 + DIGITAL CMR & SIGNATURES */}
      {shipment.status !== "open" && shipment.status !== "cancelled" && (
        <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 sm:p-6 space-y-6">
          {/* Phase Switcher */}
          <div className="grid grid-cols-2 gap-2 rounded-[12px] border border-[#263554] bg-[#0B1220] p-1.5">
            <button
              type="button"
              onClick={() => {
                setActivePhase("pickup");
                setActiveSignerRole("sender");
              }}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] text-sm font-semibold transition-colors ${
                activePhase === "pickup"
                  ? "bg-[#1A2742] text-[#F8FAFC]"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <span>1. Laden (Pickup)</span>
              <span className="rounded-full bg-[#0B1220] px-2 py-0.5 text-[11px] tabular-nums text-[#F97316]">
                {6 - pickupMissing.length}/6
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActivePhase("dropoff");
                setActiveSignerRole("consignee");
              }}
              className={`flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] text-sm font-semibold transition-colors ${
                activePhase === "dropoff"
                  ? "bg-[#1A2742] text-[#F8FAFC]"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <span>2. Lossen (Dropoff)</span>
              <span className="rounded-full bg-[#0B1220] px-2 py-0.5 text-[11px] tabular-nums text-[#10B981]">
                {6 - dropoffMissing.length}/6
              </span>
            </button>
          </div>

          {/* 6-Photo Upload Component */}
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

          {/* Box 18 & 19 + Generate CMR */}
          <div className="space-y-4 border-t border-[#263554] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-[#F59E0B]" />
                <h3 className="text-sm font-bold text-[#F8FAFC]">
                  CMR Vak 18 (Schade &amp; Voorbehoud) &amp; Vak 19
                </h3>
              </div>

              <div className="flex items-center gap-1.5">
                {(["nl", "de", "en"] as DocLang[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setCmrLang(lang)}
                    className={`h-9 rounded-[8px] border px-2.5 text-xs font-bold uppercase ${
                      cmrLang === lang
                        ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                        : "border-[#263554] bg-[#1A2742] text-[#94A3B8]"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Vak 18 — Voorbehoud en opmerkingen van de vervoerder (schade)
                </label>
                <textarea
                  rows={3}
                  disabled={cmrHasAnySignature}
                  value={box18}
                  onChange={(e) => setBox18(e.target.value)}
                  placeholder="Bijv. steenslag motorkap, lichte kras velg LV, of 'Geen zichtbare schade geconstateerd'."
                  className="w-full rounded-[10px] border border-[#263554] bg-[#1A2742] p-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F59E0B] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Vak 19 — Bijzondere overeenkomsten (optioneel)
                </label>
                <textarea
                  rows={3}
                  disabled={cmrHasAnySignature}
                  value={box19}
                  onChange={(e) => setBox19(e.target.value)}
                  placeholder="Bijv. 2 sleutels + kentekenbewijs + COC meegeleverd."
                  className="w-full rounded-[10px] border border-[#263554] bg-[#1A2742] p-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            {cmrHasAnySignature ? (
              <div className="inline-flex items-center gap-2 rounded-[10px] border border-[#10B981]/40 bg-[#10B981]/10 px-4 py-2.5 text-xs font-semibold text-[#10B981]">
                <Lock className="h-4 w-4" />
                CMR ({latestCmr?.doc_number}) is vergrendeld na ondertekening
                (immutable snapshot).
              </div>
            ) : (
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleGenerateCmr}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] border border-[#263554] bg-[#1A2742] px-5 text-sm font-semibold text-[#F8FAFC] hover:border-[#F97316]"
              >
                <FileText className="h-4 w-4 text-[#F97316]" />
                {latestCmr
                  ? `CMR bijwerken (${latestCmr.doc_number})`
                  : "Digitale CMR aanmaken"}
              </button>
            )}
          </div>

          {/* Digital Signature Capture */}
          <div className="space-y-4 border-t border-[#263554] pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PenTool className="h-5 w-5 text-[#F97316]" />
                <h3 className="text-sm font-bold text-[#F8FAFC]">
                  Digitale CMR-handtekening (
                  {activePhase === "pickup" ? "Laden" : "Lossen"})
                </h3>
              </div>

              {/* Signature Status Pills */}
              <div className="flex flex-wrap gap-1.5 text-[11px]">
                {activePhase === "pickup" ? (
                  <>
                    <span
                      className={`rounded-full px-2.5 py-1 font-semibold ${
                        latestCmr?.pickup_sender_signature_path
                          ? "bg-[#10B981]/15 text-[#10B981]"
                          : "bg-[#1A2742] text-[#94A3B8]"
                      }`}
                    >
                      Afzender:{" "}
                      {latestCmr?.pickup_sender_signature_path
                        ? "Getekend ✓"
                        : "Open"}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-1 font-semibold ${
                        latestCmr?.pickup_carrier_signature_path
                          ? "bg-[#10B981]/15 text-[#10B981]"
                          : "bg-[#1A2742] text-[#94A3B8]"
                      }`}
                    >
                      Vervoerder:{" "}
                      {latestCmr?.pickup_carrier_signature_path
                        ? "Getekend ✓"
                        : "Open"}
                    </span>
                  </>
                ) : (
                  <span
                    className={`rounded-full px-2.5 py-1 font-semibold ${
                      latestCmr?.dropoff_consignee_signature_path
                        ? "bg-[#10B981]/15 text-[#10B981]"
                        : "bg-[#1A2742] text-[#94A3B8]"
                    }`}
                  >
                    Ontvanger:{" "}
                    {latestCmr?.dropoff_consignee_signature_path
                      ? "Getekend ✓"
                      : "Open"}
                  </span>
                )}
              </div>
            </div>

            {activePhase === "pickup" && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSignerRole("sender")}
                  className={`min-h-[48px] rounded-[10px] border text-xs font-semibold ${
                    activeSignerRole === "sender"
                      ? "border-[#F97316] bg-[#F97316]/15 text-[#F8FAFC]"
                      : "border-[#263554] bg-[#0B1220] text-[#94A3B8]"
                  }`}
                >
                  Vak 22: Handtekening Afzender
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSignerRole("carrier")}
                  className={`min-h-[48px] rounded-[10px] border text-xs font-semibold ${
                    activeSignerRole === "carrier"
                      ? "border-[#F97316] bg-[#F97316]/15 text-[#F8FAFC]"
                      : "border-[#263554] bg-[#0B1220] text-[#94A3B8]"
                  }`}
                >
                  Vak 23: Handtekening Vervoerder
                </button>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                Naam ondertekenaar (
                {activeSignerRole === "sender"
                  ? "Afzender"
                  : activeSignerRole === "carrier"
                  ? "Vervoerder / Chauffeur"
                  : "Ontvanger"}
                )
              </label>
              <input
                type="text"
                value={signerName}
                onChange={(e) => setSignerName(e.target.value)}
                placeholder="Volledige naam voor op CMR"
                className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
              />
            </div>

            <SignatureCanvas
              onSave={handleSignCmr}
              saving={signingSaving}
              saveLabel={`Onderteken als ${
                activeSignerRole === "sender"
                  ? "Afzender"
                  : activeSignerRole === "carrier"
                  ? "Vervoerder"
                  : "Ontvanger"
              }`}
            />
          </div>

          {/* STRICT 6-FOTO + SIGNATURE GATE CTA */}
          <div className="border-t border-[#263554] pt-5 space-y-3">
            {activePhase === "pickup" && shipment.status === "matched" && (
              <>
                {!canConfirmLoaded && (
                  <div className="flex items-start gap-2.5 rounded-[10px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5 text-xs text-[#FDE68A]">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                    <div className="space-y-1">
                      <div className="font-semibold">
                        6-foto gate vergrendeld — nog benodigd vóór laden:
                      </div>
                      {pickupMissing.length > 0 && (
                        <div>
                          • Ontbrekende foto&apos;s ({pickupMissing.length}):{" "}
                          {pickupMissing
                            .map(
                              (s) =>
                                PHOTO_SLOT_LABELS_NL[
                                  s as keyof typeof PHOTO_SLOT_LABELS_NL
                                ]
                            )
                            .join(", ")}
                        </div>
                      )}
                      {!pickupSignaturesReady && (
                        <div>
                          • Handtekening afzender én vervoerder op digitale CMR
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canConfirmLoaded || actionBusy}
                  onClick={() => handleTransitionStatus("loaded")}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-6 text-base font-bold text-white transition-colors hover:bg-[#EA580C] disabled:cursor-not-allowed disabled:bg-[#1A2742] disabled:text-[#64748B]"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  Bevestig geladen (status → Geladen)
                </button>
              </>
            )}

            {activePhase === "dropoff" && shipment.status === "loaded" && (
              <>
                {!canConfirmDelivered && (
                  <div className="flex items-start gap-2.5 rounded-[10px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3.5 text-xs text-[#FDE68A]">
                    <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
                    <div className="space-y-1">
                      <div className="font-semibold">
                        6-foto gate vergrendeld — nog benodigd vóór afleveren:
                      </div>
                      {dropoffMissing.length > 0 && (
                        <div>
                          • Ontbrekende losfoto&apos;s ({dropoffMissing.length}):{" "}
                          {dropoffMissing
                            .map(
                              (s) =>
                                PHOTO_SLOT_LABELS_NL[
                                  s as keyof typeof PHOTO_SLOT_LABELS_NL
                                ]
                            )
                            .join(", ")}
                        </div>
                      )}
                      {!dropoffSignatureReady && (
                        <div>• Handtekening ontvanger (vak 24) op digitale CMR</div>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canConfirmDelivered || actionBusy}
                  onClick={() => handleTransitionStatus("delivered")}
                  className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#10B981] px-6 text-base font-bold text-[#0B1220] transition-colors hover:bg-[#059669] disabled:cursor-not-allowed disabled:bg-[#1A2742] disabled:text-[#64748B]"
                >
                  <CheckCircle2 className="h-5 w-5" />
                  Bevestig afgeleverd (status → Afgeleverd)
                </button>
              </>
            )}
          </div>
        </section>
      )}

      {/* GENERATED DOCUMENTS FOR THIS SHIPMENT */}
      <section className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#F8FAFC]">
            Documenten van deze rit ({documents.length})
          </h2>
          <Link
            href="/documents"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#F97316] hover:underline"
          >
            Alle documenten <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {documents.length === 0 ? (
          <p className="text-xs text-[#94A3B8]">
            Nog geen afhaalmachtiging of CMR gegenereerd voor deze rit.
          </p>
        ) : (
          <div className="space-y-2.5">
            {documents.map((doc) => {
              const isCmr = doc.doc_type === "cmr";
              const isSigned = Boolean(
                doc.dropoff_consignee_signature_path ||
                  (doc.pickup_sender_signature_path &&
                    doc.pickup_carrier_signature_path)
              );
              return (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#263554] bg-[#0B1220] p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold tabular-nums text-[#F8FAFC]">
                        {doc.doc_number}
                      </span>
                      <span className="rounded bg-[#1A2742] px-2 py-0.5 text-[10px] font-bold uppercase text-[#94A3B8]">
                        {isCmr ? "CMR" : "Machtiging"} · {doc.language}
                      </span>
                      {isCmr && (
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            isSigned
                              ? "bg-[#10B981]/15 text-[#10B981]"
                              : "bg-[#F59E0B]/15 text-[#F59E0B]"
                          }`}
                        >
                          {isSigned ? "Ondertekend" : "Concept"}
                        </span>
                      )}
                    </div>
                    {doc.emailed_to.length > 0 && (
                      <div className="mt-1 text-[11px] text-[#94A3B8]">
                        Gemaild naar: {doc.emailed_to.join(", ")}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <a
                      href={
                        isDemoMode
                          ? "#demo-pdf"
                          : `/api/documents/${doc.id}/download`
                      }
                      onClick={(e) => {
                        if (isDemoMode) {
                          e.preventDefault();
                          setFeedback({
                            type: "success",
                            text: `Demo-modus: live PDF-download loopt via GET /api/documents/${doc.id}/download (302 signed URL).`,
                          });
                        }
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#F97316]"
                    >
                      <Download className="h-4 w-4 text-[#F97316]" />
                      PDF
                    </a>

                    <button
                      type="button"
                      onClick={() => setEmailModalDoc(doc)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] bg-[#F97316] px-3.5 text-xs font-semibold text-white hover:bg-[#EA580C]"
                    >
                      <Mail className="h-4 w-4" />
                      Mailen
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="rounded-[10px] border border-[#263554] bg-[#0B1220] p-3 text-[11px] leading-relaxed text-[#94A3B8]">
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
              ? "Digitale CMR"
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
