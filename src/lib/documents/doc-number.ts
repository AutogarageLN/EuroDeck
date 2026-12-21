import type { DocType } from "@/types/database";

const PREFIX: Record<DocType, string> = { authorization: "AUTH", cmr: "CMR" };
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // zonder 0/O/1/I

/**
 * Documentnummer, bijv. `CMR-20261221-7K3QZP9A`. Alleen [A-Z0-9-], dus veilig als
 * storage-pad segment (zie `documentPath`). Uniek via de UNIQUE-constraint + 8 random tekens.
 */
export function generateDocNumber(docType: DocType, now: Date = new Date()): string {
  const ymd = now.toISOString().slice(0, 10).replace(/-/g, "");
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const rand = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `${PREFIX[docType]}-${ymd}-${rand}`;
}
