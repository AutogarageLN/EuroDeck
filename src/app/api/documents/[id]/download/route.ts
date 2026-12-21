import { NextResponse } from "next/server";
import { apiError, serverError } from "@/lib/api/respond";
import { loadDocumentForParticipant } from "@/lib/documents/access";
import { requireUser } from "@/lib/supabase/auth";
import { BUCKETS, SIGNED_URL_TTL_SECONDS, createSignedDownload } from "@/lib/storage";
import { documentIdParamsSchema } from "@/lib/validation/document";

export const runtime = "nodejs";

/**
 * GET /api/documents/[id]/download
 * Controleert deelname aan de rit (RLS + expliciete check) en stuurt 302 naar een
 * Supabase signed URL die 300s geldig is. Gebruikt de gebruikersclient: de storage-policy
 * op transport-docs staat lezen toe voor deelnemers, dus geen service role nodig.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const parsed = documentIdParamsSchema.safeParse(await params);
  if (!parsed.success) return apiError(400, "invalid_request", "Ongeldig document-ID.");

  const access = await loadDocumentForParticipant(auth.ctx, parsed.data.id);
  if (!access) return apiError(404, "not_found", "Document niet gevonden of je hebt geen toegang.");
  const { document: doc } = access;
  if (!doc.pdf_storage_path) return apiError(409, "pdf_missing", "Voor dit document is nog geen PDF beschikbaar.");

  try {
    const url = await createSignedDownload(auth.ctx.supabase, BUCKETS.docs, doc.pdf_storage_path, {
      expiresIn: SIGNED_URL_TTL_SECONDS,
      downloadFileName: `${doc.doc_number}.pdf`,
    });
    const res = NextResponse.redirect(url, 302);
    res.headers.set("Cache-Control", "no-store");
    return res;
  } catch (err) {
    return serverError("download", err);
  }
}
