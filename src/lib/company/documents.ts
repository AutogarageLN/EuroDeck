import { PDFDocument } from "pdf-lib";
import type { TypedSupabaseClient } from "@/lib/supabase/client";
import { BUCKETS } from "@/lib/storage";
import type { CompanyDocumentRow } from "@/types/database";

/** Vercel accepteert ca. 4,5 MB per request. Zelfde grens als de bucket company-docs (0011). */
export const MAX_COMPANY_DOCUMENT_BYTES = 4 * 1024 * 1024;

/**
 * Een beoordeeld bestand is uiterlijk 30 dagen na de beslissing weg (privacyverklaring). De opruimroute
 * draait één keer per dag, dus met marge: ook na een gemiste run blijft het binnen de termijn.
 */
export const COMPANY_DOCUMENT_RETENTION_DAYS = 28;

/** Nooit beoordeeld: uiterlijk 90 dagen na het uploaden weg, met dezelfde marge. Het bedrijf kan opnieuw uploaden. */
export const UNREVIEWED_DOCUMENT_RETENTION_DAYS = 88;

const daysBefore = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

const EXTENSION = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" } as const;
export type CompanyDocumentType = keyof typeof EXTENSION;

/** Bestandstype op basis van de inhoud. Naam en MIME-type komen van de client en tellen niet. */
export async function detectDocumentType(bytes: Uint8Array): Promise<CompanyDocumentType | null> {
  const startsWith = (sig: number[]) => sig.every((b, i) => bytes[i] === b);
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (!startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) return null; // %PDF-
  try {
    // Officiële uittreksels zijn vaak beveiligd tegen wijzigen; dat is hier geen bezwaar.
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true });
    return pdf.getPageCount() > 0 ? "application/pdf" : null;
  } catch {
    return null;
  }
}

export function companyDocumentPath(userId: string, type: CompanyDocumentType): string {
  return `${userId}/${crypto.randomUUID()}.${EXTENSION[type]}`;
}

export async function latestCompanyDocument(admin: TypedSupabaseClient, userId: string): Promise<CompanyDocumentRow | null> {
  const { data, error } = await admin
    .from("company_documents")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Verwijdert bestanden van beoordeelde bewijsstukken na de bewaartermijn. Uitkomst en datum blijven staan. */
export async function purgeReviewedDocuments(admin: TypedSupabaseClient, now = new Date()): Promise<number> {
  const { data, error } = await admin
    .from("company_documents")
    .select("id, storage_path")
    .not("storage_path", "is", null)
    .lt("reviewed_at", daysBefore(now, COMPANY_DOCUMENT_RETENTION_DAYS))
    .limit(500);
  if (error) throw error;
  if (!data?.length) return 0;

  // Eerst het bestand: mislukt dat, dan blijft het pad staan en probeert de volgende run het opnieuw.
  const { error: removeError } = await admin.storage.from(BUCKETS.company).remove(data.map((d) => d.storage_path!));
  if (removeError) throw removeError;
  const { error: updateError } = await admin
    .from("company_documents")
    .update({ storage_path: null, original_filename: null })
    .in("id", data.map((d) => d.id));
  if (updateError) throw updateError;
  return data.length;
}

/** Verwijdert bewijsstukken die nooit beoordeeld zijn, inclusief de rij: er is geen uitkomst om te bewaren. */
export async function purgeUnreviewedDocuments(admin: TypedSupabaseClient, now = new Date()): Promise<number> {
  const { data, error } = await admin
    .from("company_documents")
    .select("id, storage_path")
    .eq("status", "pending")
    .lt("created_at", daysBefore(now, UNREVIEWED_DOCUMENT_RETENTION_DAYS))
    .limit(500);
  if (error) throw error;
  if (!data?.length) return 0;

  const { error: removeError } = await admin.storage.from(BUCKETS.company).remove(data.flatMap((d) => d.storage_path ?? []));
  if (removeError) throw removeError;
  const { error: deleteError } = await admin
    .from("company_documents")
    .delete()
    .in("id", data.map((d) => d.id))
    .eq("status", "pending");
  if (deleteError) throw deleteError;
  return data.length;
}
