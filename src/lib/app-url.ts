/** Publieke basis-URL van de app (zonder slash aan het eind) voor links in PDF's en e-mails. */
export function getAppUrl(fallbackOrigin?: string): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim() || fallbackOrigin || "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

/** Pagina die de poort van een compound opent na het scannen van de QR-code. */
export function authorizationVerifyUrl(token: string, fallbackOrigin?: string): string {
  return `${getAppUrl(fallbackOrigin)}/verify/${token}`;
}
