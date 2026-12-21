import { NextResponse } from "next/server";
import { z } from "zod";

export type Parsed<T> = { ok: true; data: T } | { ok: false; response: NextResponse };

function badRequest(error: z.ZodError): NextResponse {
  const first = error.issues[0];
  const where = first?.path.length ? `${first.path.join(".")}: ` : "";
  return NextResponse.json(
    {
      // Leesbare melding voor de UI (toont `error` direct); `code` blijft stabiel.
      error: `Ongeldige invoer — ${where}${first?.message ?? "controleer de velden"}`,
      code: "invalid_request",
      issues: z.flattenError(error).fieldErrors,
    },
    { status: 400 },
  );
}

/** JSON-body valideren in een Route Handler → 400 bij ongeldige payload. */
export async function parseJsonBody<S extends z.ZodType>(request: Request, schema: S): Promise<Parsed<z.output<S>>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: NextResponse.json({ error: "Ongeldige JSON in request body", code: "invalid_json" }, { status: 400 }) };
  }
  const result = schema.safeParse(body);
  return result.success ? { ok: true, data: result.data } : { ok: false, response: badRequest(result.error) };
}

/** Query-string valideren (alle waarden als string; gebruik z.coerce voor getallen). */
export function parseSearchParams<S extends z.ZodType>(params: URLSearchParams, schema: S): Parsed<z.output<S>> {
  const result = schema.safeParse(Object.fromEntries(params.entries()));
  return result.success ? { ok: true, data: result.data } : { ok: false, response: badRequest(result.error) };
}
