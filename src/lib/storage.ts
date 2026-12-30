/**
 * Storage helpers volgens de padconventie in ARCHITECTURE.md §5. Alle buckets zijn private.
 *
 *   shipment-photos: {shipment_id}/{phase}/{slot}_{uuid}.jpg
 *   signatures:      {shipment_id}/{phase}_{doc_type}_{role}.png  |  defaults/{user_id}.png
 *   transport-docs:  {shipment_id}/{doc_type}_{doc_number}.pdf
 *   company-docs:    {user_id}/{uuid}.{pdf|jpg|png}  (geen policies: alleen de admin-client)
 *
 * Geef een client mee: de gebruikersclient (RLS/storage-policies gelden) of, alleen na
 * eigen autorisatiecheck, de admin-client (transport-docs heeft geen client-insert-policy).
 */
import type { TypedSupabaseClient } from "@/lib/supabase/client";
import type { DocType, PhotoPhase, PhotoSlot } from "@/types/database";

export const BUCKETS = {
  photos: "shipment-photos",
  signatures: "signatures",
  docs: "transport-docs",
  company: "company-docs",
} as const;
export type BucketName = (typeof BUCKETS)[keyof typeof BUCKETS];

/** Levensduur van download-URL's (ARCHITECTURE.md: 300s). */
export const SIGNED_URL_TTL_SECONDS = 300;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_SEGMENT_RE = /^[A-Za-z0-9_-]+$/;

function assertUuid(value: string, name: string): void {
  if (!UUID_RE.test(value)) throw new Error(`${name} moet een UUID zijn`);
}
function assertSafe(value: string, name: string): void {
  if (!SAFE_SEGMENT_RE.test(value)) throw new Error(`${name} bevat ongeldige tekens`);
}

const PHOTO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};

export function photoPath(args: {
  shipmentId: string;
  phase: PhotoPhase;
  slot: PhotoSlot;
  fileId?: string;
  contentType?: string;
}): string {
  assertUuid(args.shipmentId, "shipmentId");
  const fileId = args.fileId ?? crypto.randomUUID();
  assertUuid(fileId, "fileId");
  const ext = PHOTO_EXT[args.contentType ?? "image/jpeg"] ?? "jpg";
  return `${args.shipmentId}/${args.phase}/${args.slot}_${fileId}.${ext}`;
}

export function signaturePath(args: {
  shipmentId: string;
  phase: PhotoPhase;
  docType: DocType;
  role: "sender" | "carrier" | "consignee";
}): string {
  assertUuid(args.shipmentId, "shipmentId");
  return `${args.shipmentId}/${args.phase}_${args.docType}_${args.role}.png`;
}

export function defaultSignaturePath(userId: string): string {
  assertUuid(userId, "userId");
  return `defaults/${userId}.png`;
}

export function documentPath(args: { shipmentId: string; docType: DocType; docNumber: string }): string {
  assertUuid(args.shipmentId, "shipmentId");
  assertSafe(args.docNumber, "docNumber");
  return `${args.shipmentId}/${args.docType}_${args.docNumber}.pdf`;
}

export type SignedUpload = { bucket: BucketName; path: string; token: string; signedUrl: string };

/**
 * Eenmalige upload-URL. De client uploadt daarna met
 * `supabase.storage.from(bucket).uploadToSignedUrl(path, token, file)`.
 * Met de gebruikersclient controleert Supabase de INSERT-policy van de bucket.
 */
export async function createSignedUpload(
  client: TypedSupabaseClient,
  bucket: BucketName,
  path: string,
  opts: { upsert?: boolean } = {},
): Promise<SignedUpload> {
  const { data, error } = await client.storage.from(bucket).createSignedUploadUrl(path, { upsert: opts.upsert ?? false });
  if (error || !data) throw new Error(`Upload-URL aanmaken mislukt: ${error?.message ?? "onbekend"}`);
  return { bucket, path: data.path, token: data.token, signedUrl: data.signedUrl };
}

/** Kortlevende download-URL (standaard 300s). */
export async function createSignedDownload(
  client: TypedSupabaseClient,
  bucket: BucketName,
  path: string,
  opts: { expiresIn?: number; downloadFileName?: string } = {},
): Promise<string> {
  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(path, opts.expiresIn ?? SIGNED_URL_TTL_SECONDS, opts.downloadFileName ? { download: opts.downloadFileName } : undefined);
  if (error || !data) throw new Error(`Download-URL aanmaken mislukt: ${error?.message ?? "onbekend"}`);
  return data.signedUrl;
}

/** Bytes uploaden (server-side, bijv. gegenereerde PDF of handtekening-PNG). */
export async function uploadBytes(
  client: TypedSupabaseClient,
  bucket: BucketName,
  path: string,
  bytes: Uint8Array | ArrayBuffer | Blob,
  contentType: string,
  opts: { upsert?: boolean } = {},
): Promise<string> {
  const { data, error } = await client.storage.from(bucket).upload(path, bytes, { contentType, upsert: opts.upsert ?? false });
  if (error || !data) throw new Error(`Upload mislukt: ${error?.message ?? "onbekend"}`);
  return data.path;
}

/** "data:image/png;base64,AAAA" → bytes. Gooit bij iets anders dan PNG. */
export function pngDataUrlToBytes(dataUrl: string): Uint8Array {
  const prefix = "data:image/png;base64,";
  if (!dataUrl.startsWith(prefix)) throw new Error("Verwacht een PNG data-URL");
  const bin = Buffer.from(dataUrl.slice(prefix.length), "base64");
  // PNG-signatuur controleren: 89 50 4E 47 0D 0A 1A 0A
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bin.length < 8 || sig.some((b, i) => bin[i] !== b)) throw new Error("Geen geldige PNG");
  return new Uint8Array(bin);
}
