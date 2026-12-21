/**
 * QR-code als vectorvlakjes in pdf-lib (geen PNG nodig, blijft scherp bij printen).
 */
import { randomBytes } from "node:crypto";
import type { PDFPage } from "pdf-lib";
import { rgb } from "pdf-lib";
import QRCode from "qrcode";

/** 256-bit token, 64 hex-tekens (zelfde formaat als de DB-default in 0006). */
export function generateVerificationToken(): string {
  return randomBytes(32).toString("hex");
}

export function isVerificationToken(v: string): boolean {
  return /^[a-f0-9]{64}$/.test(v);
}

/** Tekent `text` als QR (foutcorrectie M) met 4 modules stille zone, linksonder op (x, y). */
export function drawQrCode(page: PDFPage, text: string, opts: { x: number; y: number; size: number }): void {
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const quiet = 4;
  const cell = opts.size / (n + 2 * quiet);
  page.drawRectangle({ x: opts.x, y: opts.y, width: opts.size, height: opts.size, color: rgb(1, 1, 1) });
  const black = rgb(0, 0, 0);
  for (let row = 0; row < n; row++) {
    // Aaneengesloten zwarte modules in een rij als één rechthoek tekenen.
    let col = 0;
    while (col < n) {
      if (!qr.modules.get(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < n && qr.modules.get(row, col)) col++;
      page.drawRectangle({
        x: opts.x + (quiet + start) * cell,
        y: opts.y + opts.size - (quiet + row + 1) * cell,
        width: (col - start) * cell,
        height: cell,
        color: black,
      });
    }
  }
}
