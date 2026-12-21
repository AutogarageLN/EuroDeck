"use client";

import { useState } from "react";
import {
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { getSupabaseBrowserClient } from "@/components/lib/supabase-browser";
import {
  REQUIRED_PHOTO_SLOTS,
  type PhotoPhase,
  type PhotoSlot,
  type ShipmentPhotoRow,
} from "@/components/lib/types";
import { BUCKETS, photoPath } from "@/lib/storage";
import {
  MAX_PHOTO_BYTES,
  missingRequiredSlots,
  PHOTO_SLOT_LABELS_NL,
} from "@/lib/validation";

export interface LocalPhotoItem extends ShipmentPhotoRow {
  previewUrl?: string;
}

interface SixPhotoChecklistProps {
  shipmentId: string;
  phase: PhotoPhase;
  photos: LocalPhotoItem[];
  disabled?: boolean;
  isDemoMode: boolean;
  onPhotoUploaded: (photo: LocalPhotoItem) => void;
}

const TARGET_JPEG_MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_PHOTO_DIMENSION = 1600;

/**
 * Converteert en verkleint foto's client-side naar JPEG <= 1,5 MB zodat alle
 * foto's gegarandeerd worden ingesloten in het CMR-PDF foto-overzicht (pdf-lib
 * ondersteunt alleen JPEG/PNG tot 3 MB/foto en 8 MB totaal).
 */
async function compressImageToJpeg(file: File): Promise<File> {
  if (typeof window === "undefined") return file;
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("decode_failed"));
        el.src = objectUrl;
      });

      const scale = Math.min(
        1,
        MAX_PHOTO_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
      );
      const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, width, height);

      for (const quality of [0.8, 0.68, 0.55]) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
        );
        if (blob && (blob.size <= TARGET_JPEG_MAX_BYTES || quality === 0.55)) {
          const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
          return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
        }
      }
      return file;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    // Fallback voor formaten die de browser niet in canvas kan decoderen (bijv. HEIC op desktop)
    return file;
  }
}

async function tryGetGpsCoords(): Promise<{ lat: number; lng: number } | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) return null;
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 2000, maximumAge: 60_000 }
    );
  });
}

export function SixPhotoChecklist({
  shipmentId,
  phase,
  photos,
  disabled = false,
  isDemoMode,
  onPhotoUploaded,
}: SixPhotoChecklistProps) {
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [damageNote, setDamageNote] = useState("");
  const [uploadError, setUploadError] = useState<string | null>(null);

  const phasePhotos = photos.filter((p) => p.phase === phase);
  const uploadedRequiredSlots = phasePhotos
    .filter((p) => p.slot !== "extra_damage")
    .map((p) => p.slot);
  const missing = missingRequiredSlots(uploadedRequiredSlots);
  const completedCount = REQUIRED_PHOTO_SLOTS.length - missing.length;
  const extraPhotos = phasePhotos.filter((p) => p.slot === "extra_damage");

  const getSlotPhoto = (slot: PhotoSlot) =>
    phasePhotos.find((p) => p.slot === slot);

  const handleFileChange = async (
    slot: PhotoSlot,
    file: File | undefined,
    noteOverride?: string
  ) => {
    if (!file) return;
    setUploadError(null);

    if (file.size > MAX_PHOTO_BYTES) {
      setUploadError("Foto is groter dan 12 MB. Maak een kleinere foto.");
      return;
    }

    setUploadingSlot(slot);
    try {
      const [processedFile, coords] = await Promise.all([
        compressImageToJpeg(file),
        tryGetGpsCoords(),
      ]);
      const previewUrl = URL.createObjectURL(processedFile);
      const noteValue =
        noteOverride ??
        (slot === "existing_damage" || slot === "extra_damage"
          ? damageNote.trim() || null
          : null);

      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        onPhotoUploaded({
          id: `demo-photo-${Date.now()}-${slot}`,
          shipment_id: shipmentId,
          uploaded_by: "demo-user-0000",
          phase,
          slot,
          storage_path: `${shipmentId}/${phase}/${slot}_demo.jpg`,
          note: noteValue,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
          captured_at: new Date().toISOString(),
          previewUrl,
        });
        return;
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Log eerst in om foto's te uploaden.");

      const contentType = processedFile.type || "image/jpeg";
      const storagePath = photoPath({
        shipmentId,
        phase,
        slot,
        contentType,
      });

      const { error: uploadErr } = await supabase.storage
        .from(BUCKETS.photos)
        .upload(storagePath, processedFile, {
          contentType,
          upsert: false,
        });
      if (uploadErr) throw uploadErr;

      const { data: inserted, error: insertErr } = await supabase
        .from("shipment_photos")
        .insert({
          shipment_id: shipmentId,
          uploaded_by: user.id,
          phase,
          slot,
          storage_path: storagePath,
          note: noteValue,
          lat: coords?.lat ?? null,
          lng: coords?.lng ?? null,
        })
        .select("*")
        .single();

      if (insertErr) throw insertErr;

      onPhotoUploaded({
        ...(inserted as ShipmentPhotoRow),
        previewUrl,
      });
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Uploaden van foto mislukt."
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  // Demo quick-fill helper for testing the 6-foto gate smoothly without needing 6 camera photos on desktop
  const handleDemoFillAll = () => {
    if (!isDemoMode) return;
    REQUIRED_PHOTO_SLOTS.forEach((slot) => {
      if (!getSlotPhoto(slot)) {
        onPhotoUploaded({
          id: `demo-photo-${phase}-${slot}`,
          shipment_id: shipmentId,
          uploaded_by: "demo-user-0000",
          phase,
          slot,
          storage_path: `${shipmentId}/${phase}/${slot}_demo.jpg`,
          note: slot === "existing_damage" ? "Geen zichtbare schade" : null,
          lat: 51.2277,
          lng: 6.7735,
          captured_at: new Date().toISOString(),
        });
      }
    });
  };

  return (
    <div className="space-y-4">
      {/* Progress Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#F8FAFC]">
            Verplichte 6-foto check ({phase === "pickup" ? "Laden" : "Lossen"})
          </h3>
          <p className="text-xs text-[#94A3B8]">
            Alle 6 foto-slots zijn verplicht voordat de ritstatus verder mag.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tabular-nums ${
              completedCount === 6
                ? "border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]"
                : "border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#F59E0B]"
            }`}
          >
            {completedCount === 6 && <CheckCircle2 className="h-3.5 w-3.5" />}
            {completedCount}/6 verplicht
          </span>

          {isDemoMode && completedCount < 6 && !disabled && (
            <button
              type="button"
              onClick={handleDemoFillAll}
              className="rounded-[8px] border border-[#263554] bg-[#1A2742] px-2.5 py-1 text-[11px] font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              Demo: vul 6 slots
            </button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2 w-full overflow-hidden rounded-full bg-[#0B1220]">
        <div
          className={`h-full transition-all duration-300 ${
            completedCount === 6 ? "bg-[#10B981]" : "bg-[#F97316]"
          }`}
          style={{ width: `${(completedCount / 6) * 100}%` }}
        />
      </div>

      {uploadError && (
        <div className="rounded-[10px] border border-[#EF4444]/40 bg-[#EF4444]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
          {uploadError}
        </div>
      )}

      {/* 6 Required Slots Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {REQUIRED_PHOTO_SLOTS.map((slot) => {
          const existing = getSlotPhoto(slot);
          const isUploading = uploadingSlot === slot;
          return (
            <div
              key={slot}
              className={`flex flex-col justify-between rounded-[12px] border p-3.5 transition-colors ${
                existing
                  ? "border-[#10B981]/50 bg-[#10B981]/5"
                  : "border-[#263554] bg-[#0B1220]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-[#F8FAFC]">
                    {PHOTO_SLOT_LABELS_NL[slot]}
                  </span>
                  {existing ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
                  ) : (
                    <span className="shrink-0 rounded bg-[#EF4444]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#FCA5A5]">
                      Verplicht
                    </span>
                  )}
                </div>

                {existing?.previewUrl ? (
                  <div className="mt-2.5 overflow-hidden rounded-[8px] border border-[#263554]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={existing.previewUrl}
                      alt={PHOTO_SLOT_LABELS_NL[slot]}
                      className="h-24 w-full object-cover"
                    />
                  </div>
                ) : existing ? (
                  <div className="mt-2.5 flex h-16 items-center justify-center gap-1.5 rounded-[8px] border border-[#10B981]/30 bg-[#111B2E] text-xs text-[#10B981]">
                    <ShieldCheck className="h-4 w-4" />
                    Opgeslagen met tijdstempel
                  </div>
                ) : null}

                {existing?.note && (
                  <p className="mt-1.5 text-[11px] text-[#94A3B8]">
                    Notitie: {existing.note}
                  </p>
                )}
              </div>

              <label
                className={`mt-3 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-[10px] border text-xs font-semibold transition-colors ${
                  disabled
                    ? "cursor-not-allowed border-[#263554] bg-[#111B2E] text-[#64748B]"
                    : existing
                    ? "border-[#263554] bg-[#1A2742] text-[#F8FAFC] hover:bg-[#223254]"
                    : "border-[#F97316]/60 bg-[#F97316]/15 text-[#F97316] hover:bg-[#F97316]/25"
                }`}
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Uploaden...
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4" />
                    {existing ? "Foto vervangen" : "Maak / kies foto"}
                  </>
                )}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={disabled || isUploading}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    void handleFileChange(slot, f);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          );
        })}
      </div>

      {/* Optional Unlimited Extra Damage Photos */}
      <div className="rounded-[12px] border border-[#263554] bg-[#0B1220] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-[#F8FAFC]">
              Extra schadefoto&apos;s (optioneel, onbeperkt)
            </div>
            <div className="text-[11px] text-[#94A3B8]">
              Voeg detailfoto&apos;s toe van krassen, deuken, velgen of steenslag.
            </div>
          </div>
          <span className="text-xs font-semibold tabular-nums text-[#94A3B8]">
            {extraPhotos.length} toegevoegd
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={damageNote}
            onChange={(e) => setDamageNote(e.target.value)}
            disabled={disabled}
            placeholder="Korte omschrijving (bijv. kras achterbumper links)"
            className="h-12 flex-1 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
          />

          <label
            className={`flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#263554] bg-[#1A2742] px-4 text-xs font-semibold text-[#F8FAFC] hover:border-[#F97316]/60 ${
              disabled ? "cursor-not-allowed opacity-50" : ""
            }`}
          >
            <ImagePlus className="h-4 w-4 text-[#F97316]" />
            Extra foto toevoegen
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={disabled || uploadingSlot === "extra_damage"}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                void handleFileChange("extra_damage", f, damageNote.trim() || undefined);
                setDamageNote("");
                e.target.value = "";
              }}
            />
          </label>
        </div>

        {extraPhotos.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {extraPhotos.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center gap-2 rounded-[8px] border border-[#263554] bg-[#111B2E] px-2.5 py-1.5 text-xs text-[#F8FAFC]"
              >
                <span className="font-semibold text-[#F59E0B]">
                  #{idx + 1}
                </span>
                <span className="max-w-[200px] truncate text-[#94A3B8]">
                  {p.note || "Extra schadefoto"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
