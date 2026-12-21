/**
 * Server-side CMR-(her)generatie. Alleen aanroepen NA `requireUser()` + deelnemerscheck:
 * gebruikt de admin-client om foto's/handtekeningen te lezen en de PDF te schrijven
 * (transport-docs heeft bewust geen client-insert-policy).
 */
import type { TypedSupabaseClient } from "@/lib/supabase/client";
import { BUCKETS, documentPath, uploadBytes } from "@/lib/storage";
import { isCmrPayload, renderCmrPdf, type CmrPhoto, type CmrSignature } from "@/lib/pdf/cmr";
import type { TransportDocumentRow } from "@/types/database";

/** Max. totale bytes aan foto's die in één CMR-PDF worden ingesloten (rest: alleen metadata). */
export const PHOTO_EMBED_BUDGET_BYTES = 8 * 1024 * 1024;
const MAX_SINGLE_PHOTO_BYTES = 3 * 1024 * 1024;

async function download(admin: TypedSupabaseClient, bucket: string, path: string | null): Promise<Uint8Array | null> {
  if (!path) return null;
  const { data, error } = await admin.storage.from(bucket).download(path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}

function isJpegOrPng(b: Uint8Array): boolean {
  return (b[0] === 0xff && b[1] === 0xd8) || (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47);
}

export async function loadCmrPhotos(admin: TypedSupabaseClient, shipmentId: string): Promise<CmrPhoto[]> {
  const { data: rows } = await admin
    .from("shipment_photos")
    .select("*")
    .eq("shipment_id", shipmentId)
    .order("captured_at", { ascending: true });
  let budget = PHOTO_EMBED_BUDGET_BYTES;
  const out: CmrPhoto[] = [];
  for (const r of rows ?? []) {
    let bytes: Uint8Array | null = null;
    if (budget > 0 && /\.(jpe?g|png)$/i.test(r.storage_path)) {
      const b = await download(admin, BUCKETS.photos, r.storage_path);
      if (b && b.byteLength <= MAX_SINGLE_PHOTO_BYTES && b.byteLength <= budget && isJpegOrPng(b)) {
        bytes = b;
        budget -= b.byteLength;
      }
    }
    out.push({ phase: r.phase, slot: r.slot, capturedAt: r.captured_at, lat: r.lat, lng: r.lng, note: r.note, bytes });
  }
  return out;
}

export async function renderAndStoreCmr(admin: TypedSupabaseClient, doc: TransportDocumentRow): Promise<string> {
  if (!isCmrPayload(doc.payload_json)) throw new Error(`CMR ${doc.id} heeft geen geldige payload_json`);
  const [senderPng, carrierPng, consigneePng, photos] = await Promise.all([
    download(admin, BUCKETS.signatures, doc.pickup_sender_signature_path),
    download(admin, BUCKETS.signatures, doc.pickup_carrier_signature_path),
    download(admin, BUCKETS.signatures, doc.dropoff_consignee_signature_path),
    loadCmrPhotos(admin, doc.shipment_id),
  ]);
  const sig = (name: string | null, at: string | null, lat: number | null, lng: number | null, png: Uint8Array | null): CmrSignature => ({
    name,
    signedAt: png ? at : null,
    lat,
    lng,
    png,
  });
  const bytes = await renderCmrPdf({
    payload: doc.payload_json,
    signatures: {
      sender: sig(doc.pickup_sender_name, doc.pickup_signed_at, doc.pickup_lat, doc.pickup_lng, senderPng),
      carrier: sig(doc.pickup_carrier_name, doc.pickup_signed_at, doc.pickup_lat, doc.pickup_lng, carrierPng),
      consignee: sig(doc.dropoff_consignee_name, doc.dropoff_signed_at, doc.dropoff_lat, doc.dropoff_lng, consigneePng),
    },
    photos,
  });
  const path = documentPath({ shipmentId: doc.shipment_id, docType: "cmr", docNumber: doc.doc_number });
  await uploadBytes(admin, BUCKETS.docs, path, bytes, "application/pdf", { upsert: true });
  return path;
}
