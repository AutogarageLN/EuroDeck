import { z } from "zod";

const timestamp = z.iso.datetime({ offset: true });

/** GET /api/feed. `cursor` = `next_cursor` uit het vorige antwoord, ongewijzigd. */
export const feedQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z
    .string()
    .max(200)
    .transform((v, ctx) => {
      const split = v.indexOf("~");
      const at = timestamp.safeParse(v.slice(0, split));
      if (split < 0 || !at.success) {
        ctx.addIssue({ code: "custom", message: "Ongeldige cursor" });
        return z.NEVER;
      }
      return { at: at.data, id: v.slice(split + 1) };
    })
    .optional(),
});

/** POST /api/feed/seen. `seen_at` = `at` van het nieuwste bericht op het scherm. */
export const feedSeenSchema = z.strictObject({ seen_at: timestamp });
