import { NextResponse } from "next/server";
import { apiError, notFoundOrForbidden, serverError } from "@/lib/api/respond";
import { loadDocumentForParticipant } from "@/lib/documents/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/supabase/auth";
import { uuidSchema } from "@/lib/validation/common";

export const runtime = "nodejs";

/**
 * POST /api/documents/[id]/revoke  (geen body)
 * Trekt een afhaalmachtiging in; de QR-verificatie toont daarna `revoked`.
 * 200 → { document_id, revoked_at }
 * 400 ongeldig ID · 401 · 403 geen dealer van deze rit / geen machtiging · 409 al ingetrokken
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const id = uuidSchema.safeParse((await params).id);
  if (!id.success) return apiError(400, "invalid_request", "Ongeldig document-ID.");

  const access = await loadDocumentForParticipant(auth.ctx, id.data);
  if (!access || access.document.doc_type !== "authorization") return notFoundOrForbidden("Afhaalmachtiging");
  if (access.role !== "dealer") {
    return apiError(403, "dealer_only", "Alleen de dealer (opdrachtgever) kan een afhaalmachtiging intrekken.");
  }
  if (access.document.revoked_at) return apiError(409, "already_revoked", "Deze machtiging is al ingetrokken.");

  try {
    // transport_documents heeft geen UPDATE-policy; schrijven via service role ná de controle hierboven.
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("transport_documents")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", access.document.id)
      .is("revoked_at", null)
      .select("id, revoked_at")
      .maybeSingle();
    if (error) return serverError("revoke", error);
    if (!data) return apiError(409, "already_revoked", "Deze machtiging is al ingetrokken.");
    return NextResponse.json({ document_id: data.id, revoked_at: data.revoked_at });
  } catch (err) {
    return serverError("revoke", err);
  }
}
