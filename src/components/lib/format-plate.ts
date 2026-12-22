/**
 * Formats Dutch license plates according to official RDW sidecodes (1–14),
 * e.g. "T001BB" -> "T-001-BB", "V888ED" -> "V-888-ED", "9KZF36" -> "9-KZF-36".
 * Already hyphenated plates or foreign plates (DE/BE/FR/PL) are returned as-is.
 */
const NL_SIDECODE_PATTERNS: Array<{ re: RegExp; replace: string }> = [
  { re: /^([A-Z]{2})(\d{2})(\d{2})$/, replace: "$1-$2-$3" }, // 1: XX-99-99
  { re: /^(\d{2})(\d{2})([A-Z]{2})$/, replace: "$1-$2-$3" }, // 2: 99-99-XX
  { re: /^(\d{2})([A-Z]{2})(\d{2})$/, replace: "$1-$2-$3" }, // 3: 99-XX-99
  { re: /^([A-Z]{2})(\d{2})([A-Z]{2})$/, replace: "$1-$2-$3" }, // 4: XX-99-XX
  { re: /^([A-Z]{2})([A-Z]{2})(\d{2})$/, replace: "$1-$2-$3" }, // 5: XX-XX-99
  { re: /^(\d{2})([A-Z]{2})([A-Z]{2})$/, replace: "$1-$2-$3" }, // 6: 99-XX-XX
  { re: /^(\d{2})([A-Z]{3})(\d)$/, replace: "$1-$2-$3" }, // 7: 99-XXX-9
  { re: /^(\d)([A-Z]{3})(\d{2})$/, replace: "$1-$2-$3" }, // 8: 9-XXX-99
  { re: /^([A-Z]{2})(\d{3})([A-Z])$/, replace: "$1-$2-$3" }, // 9: XX-999-X
  { re: /^([A-Z])(\d{3})([A-Z]{2})$/, replace: "$1-$2-$3" }, // 10: X-999-XX
  { re: /^([A-Z]{3})(\d{2})([A-Z])$/, replace: "$1-$2-$3" }, // 11: XXX-99-X
  { re: /^([A-Z])(\d{2})([A-Z]{3})$/, replace: "$1-$2-$3" }, // 12: X-99-XXX
  { re: /^(\d)([A-Z]{2})(\d{3})$/, replace: "$1-$2-$3" }, // 13: 9-XX-999
  { re: /^(\d{3})([A-Z]{2})(\d)$/, replace: "$1-$2-$3" }, // 14: 999-XX-9
];

export function formatLicensePlate(
  plate: string | null | undefined,
  countryCode?: string | null
): string {
  if (!plate) return "";
  const trimmed = plate.trim().toUpperCase();
  if (!trimmed) return "";

  // Preserve plates that already contain separators (e.g. DU-CL-408, 1-ABC-456)
  if (trimmed.includes("-") || trimmed.includes(" ")) {
    return trimmed;
  }

  // Only auto-hyphenate if country is NL or unspecified (6-char RDW patterns)
  if (countryCode && countryCode.toUpperCase() !== "NL") {
    return trimmed;
  }

  for (const { re, replace } of NL_SIDECODE_PATTERNS) {
    if (re.test(trimmed)) {
      return trimmed.replace(re, replace);
    }
  }

  return trimmed;
}
