import { NextResponse } from "next/server";

/**
 * Uniforme foutrespons voor de API-routes: `{ error, code }`.
 * `error` is een leesbare Nederlandse melding die de UI direct kan tonen,
 * `code` een stabiele machine-code.
 *
 * Let op: de Fase 3 UI interpreteert HTTP 404 als "endpoint bestaat nog niet".
 * Gebruik daarom 403 `not_found_or_forbidden` voor onbekende/niet-toegankelijke ritten
 * of documenten in POST-routes (lekt ook niet of een ID bestaat).
 */
export function apiError(status: number, code: string, error: string): NextResponse {
  return NextResponse.json({ error, code }, { status });
}

export const notFoundOrForbidden = (what = "Rit of document") =>
  apiError(403, "not_found_or_forbidden", `${what} niet gevonden of je hebt geen toegang.`);

/** Onverwachte serverfout loggen zonder details naar de client te lekken. */
export function serverError(context: string, err: unknown): NextResponse {
  console.error(`[api] ${context}:`, err);
  return apiError(500, "server_error", "Er ging iets mis op de server. Probeer het opnieuw.");
}
