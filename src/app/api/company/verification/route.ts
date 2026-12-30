import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/api/respond";
import { companyDocumentPath, detectDocumentType, latestCompanyDocument, MAX_COMPANY_DOCUMENT_BYTES } from "@/lib/company/documents";
import { BUCKETS, uploadBytes } from "@/lib/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getOwnProfile, requireUser } from "@/lib/supabase/auth";
import type { CompanyVerification, ProfileRow } from "@/types/database";

export const runtime = "nodejs";

const missingFields = (p: ProfileRow): CompanyVerification["missing_fields"] =>
  (["company_name", "kvk_number", "vat_number"] as const).filter((f) => !p[f]?.trim());

const tooLarge = () => apiError(413, "file_too_large", "Het bestand is groter dan 4 MB. Kies een kleiner bestand.");
const noProfile = () => apiError(403, "not_found_or_forbidden", "Bedrijfsprofiel niet gevonden.");

/**
 * GET /api/company/verification
 * 200 → CompanyVerification (status van het eigen bedrijf) · 401 · 403 geen profiel
 */
export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const profile = await getOwnProfile(auth.ctx);
    if (!profile) return noProfile();
    const doc = await latestCompanyDocument(createSupabaseAdminClient(), auth.ctx.user.id);
    const status = profile.is_verified ? "approved" : doc && doc.status !== "approved" ? doc.status : "required";
    const body: CompanyVerification = {
      status,
      rejection_reason: status === "rejected" ? (doc?.rejection_reason ?? null) : null,
      document: doc ? { original_filename: doc.original_filename, created_at: doc.created_at } : null,
      missing_fields: missingFields(profile),
    };
    return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("company/verification", err);
  }
}

/**
 * POST /api/company/verification  (multipart/form-data)
 * Bewijs van inschrijving (KvK-uittreksel of buitenlands equivalent). Vervangt een bewijsstuk dat nog openstaat.
 * Velden: file (PDF, JPG of PNG, max 4 MB), no_id_copy="true"
 * 201 → { status: "pending" }
 * 400 invalid_request / invalid_file · 401 · 403 · 409 already_verified / profile_incomplete · 413
 */
export async function POST(request: Request) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const userId = auth.ctx.user.id;

  if (Number(request.headers.get("content-length") ?? 0) > MAX_COMPANY_DOCUMENT_BYTES + 64 * 1024) return tooLarge();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return apiError(400, "invalid_request", "Ongeldige upload: verwacht een formulier met een bestand.");
  }
  if ([...form.keys()].some((k) => k !== "file" && k !== "no_id_copy")) {
    return apiError(400, "invalid_request", "Onbekend veld in de upload.");
  }
  if (form.get("no_id_copy") !== "true") {
    return apiError(400, "invalid_request", "Bevestig dat het bestand geen kopie van een identiteitsbewijs of BSN bevat.");
  }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return apiError(400, "invalid_request", "Kies een bestand.");
  if (file.size > MAX_COMPANY_DOCUMENT_BYTES) return tooLarge();

  try {
    const profile = await getOwnProfile(auth.ctx);
    if (!profile) return noProfile();
    if (profile.is_verified) return apiError(409, "already_verified", "Uw bedrijf is al goedgekeurd.");
    if (missingFields(profile).length > 0) {
      return apiError(409, "profile_incomplete", "Vul eerst uw bedrijfsnaam, KvK-nummer en btw-nummer in.");
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = await detectDocumentType(bytes);
    if (!type) return apiError(400, "invalid_file", "Dit bestand kunnen we niet lezen. Upload een PDF, JPG of PNG.");

    const admin = createSupabaseAdminClient();
    const files = admin.storage.from(BUCKETS.company);
    const path = companyDocumentPath(userId, type);
    await uploadBytes(admin, BUCKETS.company, path, bytes, type);

    // Alleen een nog niet beoordeeld stuk vervangen. Beoordeelde rijen zijn de historie.
    const { data: replaced, error: deleteError } = await admin
      .from("company_documents")
      .delete()
      .eq("user_id", userId)
      .eq("status", "pending")
      .select("storage_path");
    const { error } = deleteError
      ? { error: deleteError }
      : await admin.from("company_documents").insert({
          user_id: userId,
          storage_path: path,
          original_filename: file.name.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200) || null,
          content_type: type,
        });
    const obsolete = (replaced ?? []).flatMap((r) => r.storage_path ?? []);
    if (error) obsolete.push(path);
    if (obsolete.length > 0) {
      const { error: removeError } = await files.remove(obsolete);
      if (removeError) console.error("[api] company/verification: oud bestand niet verwijderd:", obsolete, removeError);
    }
    if (error) return serverError("company/verification: opslaan mislukt", error);
    return NextResponse.json({ status: "pending" }, { status: 201 });
  } catch (err) {
    return serverError("company/verification", err);
  }
}
