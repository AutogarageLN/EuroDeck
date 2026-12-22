const LOCAL_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i;

/**
 * Publieke basis-URL van de app (zonder slash aan het eind) voor links in PDF's en e-mails.
 * Een lokale NEXT_PUBLIC_APP_URL wijkt voor de origin van het request, zodat links de poort
 * volgen waarop de app echt draait (en in productie nooit naar localhost wijzen).
 */
export function getAppUrl(requestOrigin?: string): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const raw = configured && !(requestOrigin && LOCAL_ORIGIN.test(configured)) ? configured : requestOrigin || "http://localhost:3040";
  return raw.replace(/\/+$/, "");
}

/** Pagina die de poort van een compound opent na het scannen van de QR-code. */
export function authorizationVerifyUrl(token: string, requestOrigin?: string): string {
  return `${getAppUrl(requestOrigin)}/verify/${token}`;
}
