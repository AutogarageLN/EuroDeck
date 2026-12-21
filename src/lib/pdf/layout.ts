/**
 * Kleine tekenhelpers rond pdf-lib (A4, Helvetica). Server-side only.
 *
 * Standaardfonts gebruiken WinAnsi-codering: tekens daarbuiten (bijv. Pools "ł",
 * emoji) laten pdf-lib crashen. `sanitizeForFont()` zet die eerst om naar ASCII of "?".
 */
import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb, type RGB } from "pdf-lib";

export const A4 = { width: 595.28, height: 841.89 } as const;
export const MARGIN = 36;
export const FOOTER_HEIGHT = 46;

export const COLORS = {
  text: rgb(0.06, 0.09, 0.16),
  muted: rgb(0.39, 0.45, 0.55),
  border: rgb(0.72, 0.76, 0.82),
  accent: rgb(0.976, 0.451, 0.086), // #F97316
  boxNo: rgb(0.86, 0.15, 0.15),
  fill: rgb(0.96, 0.97, 0.98),
} as const;

export type Fonts = { regular: PDFFont; bold: PDFFont };

export async function createDoc(title: string): Promise<{ pdf: PDFDocument; fonts: Fonts }> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setProducer("EuroDeck MVP");
  pdf.setCreator("EuroDeck");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  return { pdf, fonts: { regular, bold } };
}

const charsetCache = new WeakMap<PDFFont, Set<number>>();

function charset(font: PDFFont): Set<number> {
  let set = charsetCache.get(font);
  if (!set) {
    set = new Set(font.getCharacterSet());
    charsetCache.set(font, set);
  }
  return set;
}

/** Tekens zonder NFD-decompositie die wel een logische ASCII-variant hebben. */
const TRANSLIT: Record<string, string> = {
  "Ł": "L", "ł": "l", "Đ": "D", "đ": "d", "Ħ": "H", "ħ": "h", "ı": "i", "Ŧ": "T", "ŧ": "t",
  "\u2212": "-", "\u2010": "-", "\u2011": "-", "\u00A0": " ", "\u202F": " ",
};

/** Vervangt tekens die het font niet kan coderen (translitereren/diakrieten strippen, anders "?"). */
export function sanitizeForFont(text: string, font: PDFFont): string {
  const ok = charset(font);
  let out = "";
  for (const ch of text.replace(/\r\n?/g, "\n").replace(/\t/g, " ")) {
    const cp = ch.codePointAt(0)!;
    if (ch === "\n" || ok.has(cp)) {
      out += ch;
      continue;
    }
    if (TRANSLIT[ch] && [...TRANSLIT[ch]].every((c) => ok.has(c.codePointAt(0)!))) {
      out += TRANSLIT[ch];
      continue;
    }
    const base = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    out += [...base].every((c) => ok.has(c.codePointAt(0)!)) && base.length > 0 ? base : "?";
  }
  return out;
}

/** Woordterugloop op breedte; respecteert harde regeleinden en breekt te lange woorden. */
export function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = sanitizeForFont(text, font);
  const lines: string[] = [];
  for (const para of clean.split("\n")) {
    const words = para.split(/ +/).filter(Boolean);
    if (words.length === 0) {
      lines.push("");
      continue;
    }
    let line = "";
    for (let word of words) {
      while (font.widthOfTextAtSize(word, size) > maxWidth) {
        // Woord langer dan de regel: hard afbreken.
        let cut = word.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > maxWidth) cut--;
        if (line) {
          lines.push(line);
          line = "";
        }
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function drawText(
  page: PDFPage,
  text: string,
  opts: { x: number; y: number; font: PDFFont; size: number; color?: RGB },
): void {
  page.drawText(sanitizeForFont(text, opts.font), {
    x: opts.x,
    y: opts.y,
    font: opts.font,
    size: opts.size,
    color: opts.color ?? COLORS.text,
  });
}

/** Tekent regels vanaf `top` naar beneden; retourneert de nieuwe y (onderkant). */
export function drawLines(
  page: PDFPage,
  lines: string[],
  opts: { x: number; top: number; font: PDFFont; size: number; lineHeight?: number; color?: RGB },
): number {
  const lh = opts.lineHeight ?? opts.size * 1.3;
  let y = opts.top;
  for (const line of lines) {
    y -= lh;
    if (line) drawText(page, line, { x: opts.x, y: y + (lh - opts.size) / 2, font: opts.font, size: opts.size, color: opts.color });
  }
  return y;
}

/** Past een afbeelding binnen een kader (behoudt verhouding), gecentreerd. */
export function drawImageFit(
  page: PDFPage,
  image: PDFImage,
  box: { x: number; y: number; width: number; height: number },
): void {
  const scale = Math.min(box.width / image.width, box.height / image.height, 1);
  const w = image.width * scale;
  const h = image.height * scale;
  page.drawImage(image, { x: box.x + (box.width - w) / 2, y: box.y + (box.height - h) / 2, width: w, height: h });
}

/** Vaste footer met disclaimer + documentnummer + paginanummer op elke pagina. */
export function drawFooters(pdf: PDFDocument, fonts: Fonts, disclaimer: string, docNumber: string, pageLabel: string): void {
  const pages = pdf.getPages();
  const width = A4.width - 2 * MARGIN;
  pages.forEach((page, i) => {
    page.drawLine({
      start: { x: MARGIN, y: FOOTER_HEIGHT },
      end: { x: A4.width - MARGIN, y: FOOTER_HEIGHT },
      thickness: 0.5,
      color: COLORS.border,
    });
    const lines = wrapText(disclaimer, fonts.regular, 6.5, width - 70);
    drawLines(page, lines.slice(0, 3), { x: MARGIN, top: FOOTER_HEIGHT - 2, font: fonts.regular, size: 6.5, lineHeight: 8, color: COLORS.muted });
    const right = `${docNumber} · ${pageLabel} ${i + 1}/${pages.length}`;
    const size = 7;
    const w = fonts.bold.widthOfTextAtSize(sanitizeForFont(right, fonts.bold), size);
    drawText(page, right, { x: A4.width - MARGIN - w, y: 12, font: fonts.bold, size, color: COLORS.muted });
  });
}

/** Embed PNG/JPEG op basis van magic bytes; null bij ander formaat of corrupt bestand. */
export async function embedImage(pdf: PDFDocument, bytes: Uint8Array): Promise<PDFImage | null> {
  try {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return await pdf.embedPng(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return await pdf.embedJpg(bytes);
  } catch {
    return null;
  }
  return null;
}

export function joinLines(parts: Array<string | null | undefined>): string {
  return parts.map((p) => (p ?? "").trim()).filter(Boolean).join("\n");
}
