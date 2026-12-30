"use client";

import { useState } from "react";
import { Camera, Check, ImagePlus, Loader2 } from "lucide-react";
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
  /** Whether already-filled required slots may be replaced via replace_shipment_photo */
  canReplace?: boolean;
  isDemoMode: boolean;
  onPhotoUploaded: (photo: LocalPhotoItem) => void;
}

const TARGET_JPEG_MAX_BYTES = 1.5 * 1024 * 1024;
const MAX_PHOTO_DIMENSION = 1600;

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
        MAX_PHOTO_DIMENSION /
          Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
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
  canReplace = true,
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
        .upload(storagePath, processedFile, { contentType, upsert: false });
      if (uploadErr) throw uploadErr;

      const existingRow = slot !== "extra_damage" ? getSlotPhoto(slot) : undefined;
      if (existingRow) {
        const { data: replaced, error: replaceErr } = await supabase.rpc(
          "replace_shipment_photo",
          {
            p_photo_id: existingRow.id,
            p_storage_path: storagePath,
            p_note: noteValue ?? existingRow.note ?? null,
            p_lat: coords?.lat ?? null,
            p_lng: coords?.lng ?? null,
          }
        );
        if (replaceErr) throw replaceErr;
        onPhotoUploaded({ ...(replaced as ShipmentPhotoRow), previewUrl });
      } else {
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

        onPhotoUploaded({ ...(inserted as ShipmentPhotoRow), previewUrl });
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === "object" && err !== null && "message" in err
          ? String((err as { message?: unknown }).message ?? "")
          : "";
      setUploadError(
        /locked/i.test(msg)
          ? "Foto staat vast: de CMR is al ondertekend."
          : msg || "Uploaden van foto mislukt."
      );
    } finally {
      setUploadingSlot(null);
    }
  };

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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
            6-foto controle ({phase === "pickup" ? "Laden" : "Lossen"})
          </h3>
          <p className="text-[12px] text-[var(--text-secondary)]">
            Alle 6 verplichte hoeken moeten zijn vastgelegd voor vrijgave.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[12px] font-semibold tabular-nums ${
              completedCount === 6
                ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]"
            }`}
          >
            {completedCount === 6 && <Check className="h-3.5 w-3.5" />}
            {completedCount}/6 voltooid
          </span>

          {isDemoMode && completedCount < 6 && !disabled && (
            <button
              type="button"
              onClick={handleDemoFillAll}
              className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Demo: vul 6 foto&apos;s
            </button>
          )}
        </div>
      </div>

      {/* Flat progress bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
        <div
          className={`h-full transition-all duration-200 ${
            completedCount === 6
              ? "bg-[var(--status-available)]"
              : "bg-[var(--accent-primary)]"
          }`}
          style={{ width: `${(completedCount / 6) * 100}%` }}
        />
      </div>

      {uploadError && (
        <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-[12px] text-[var(--status-danger)]">
          {uploadError}
        </div>
      )}

      {/* Clean 3x2 / 2x3 Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {REQUIRED_PHOTO_SLOTS.map((slot) => {
          const existing = getSlotPhoto(slot);
          const isUploading = uploadingSlot === slot;
          return (
            <div
              key={slot}
              className={`flex flex-col justify-between rounded-[10px] border p-3 ${
                existing
                  ? "border-[var(--status-available)]/40 bg-[var(--bg-canvas)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[12px] font-medium leading-snug text-[var(--text-primary)]">
                    {PHOTO_SLOT_LABELS_NL[slot]}
                  </span>
                  {existing ? (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--status-available)] text-white">
                      <Check className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                  ) : (
                    <span className="h-2 w-2 mt-1 shrink-0 rounded-full bg-[var(--status-danger)]" />
                  )}
                </div>

                {existing?.previewUrl ? (
                  <div className="mt-2.5 overflow-hidden rounded-[6px] border border-[var(--border-subtle)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={existing.previewUrl}
                      alt={PHOTO_SLOT_LABELS_NL[slot]}
                      className="h-20 w-full object-cover"
                    />
                  </div>
                ) : existing ? (
                  <div className="mt-2.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-[11px] text-[var(--status-available)]">
                    Geüpload
                  </div>
                ) : null}
              </div>

              {(!existing || canReplace) && (
                <label
                  className={`mt-3 flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border text-[12px] font-medium transition-colors ${
                    disabled
                      ? "cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] opacity-50"
                      : existing
                      ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                  }`}
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Uploaden...
                    </>
                  ) : (
                    <>
                      <Camera className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      {existing ? "Opnieuw maken" : "Foto maken"}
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
              )}
            </div>
          );
        })}
      </div>

      {/* Extra Damage Photos */}
      <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-[12px]">
          <span className="font-medium text-[var(--text-primary)]">
            Extra schadefoto&apos;s (optioneel)
          </span>
          <span className="tabular-nums text-[var(--text-secondary)]">
            {extraPhotos.length} toegevoegd
          </span>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={damageNote}
            onChange={(e) => setDamageNote(e.target.value)}
            disabled={disabled}
            placeholder="Omschrijving (bijv. kras velg linksvoor)"
            className="h-12 flex-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
          <label
            className={`flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] ${
              disabled ? "cursor-not-allowed opacity-50" : ""
            }`}
          >
            <ImagePlus className="h-4 w-4 text-[var(--text-secondary)]" />
            Extra foto
            <input
              type="file"
              accept="image/*"
              capture="environment"
              disabled={disabled || uploadingSlot === "extra_damage"}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                void handleFileChange(
                  "extra_damage",
                  f,
                  damageNote.trim() || undefined
                );
                setDamageNote("");
                e.target.value = "";
              }}
            />
          </label>
        </div>

        {extraPhotos.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {extraPhotos.map((p, idx) => (
              <span
                key={p.id}
                className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)]"
              >
                #{idx + 1} {p.note || "Schadefoto"}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
