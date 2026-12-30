import { z } from "zod";
import { countryCodeSchema, optionalText, requiredText, userRoleSchema } from "./common";

/** Pagina waar een ingelogde gebruiker een nieuw wachtwoord kiest (ook na een herstellink). */
export const RESET_PASSWORD_PATH = "/reset-password";

/**
 * Minimale lengte voor NIEUWE wachtwoorden. Zet dezelfde waarde in Supabase; alleen daar wordt
 * hij echt afgedwongen. Niet gebruiken bij inloggen: bestaande, kortere wachtwoorden blijven geldig.
 */
export const PASSWORD_MIN_LENGTH = 10;

/** Supabase (bcrypt) accepteert maximaal 72 bytes. */
export const PASSWORD_MAX_BYTES = 72;

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Gebruik minimaal ${PASSWORD_MIN_LENGTH} tekens`)
  .refine((v) => new TextEncoder().encode(v).length <= PASSWORD_MAX_BYTES, "Dit wachtwoord is te lang");

export const changePasswordSchema = z
  .object({ password: newPasswordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "De wachtwoorden zijn niet gelijk" });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

/**
 * Aanmeldformulier. De route bepaalt `role` (zie `SIGNUP_PATHS` in `@/lib/roles`), niet de gebruiker.
 * Beide rollen geven een KvK- en btw-nummer op; het bewijsstuk volgt na het bevestigen van het
 * e-mailadres (`POST /api/company/verification`), want zonder sessie is er niets om het aan te koppelen.
 */
export const signupSchema = z.object({
  role: userRoleSchema,
  email: z.string().trim().pipe(z.email("Vul een geldig e-mailadres in")),
  password: newPasswordSchema,
  company_name: requiredText(200),
  contact_name: requiredText(200),
  kvk_number: z.string().trim().min(1, "Vul uw KvK-nummer of buitenlandse registratienummer in").max(50),
  vat_number: z.string().trim().min(1, "Vul uw btw-nummer in").max(30),
  country_code: countryCodeSchema,
  city: optionalText(120),
});
export type SignupInput = z.infer<typeof signupSchema>;

/** `options.data` voor `supabase.auth.signUp`; `handle_new_user()` (0011) maakt hiermee het profiel. */
export function signupMetadata(v: SignupInput) {
  return {
    role: v.role,
    company_name: v.company_name,
    contact_name: v.contact_name,
    kvk_number: v.kvk_number,
    vat_number: v.vat_number,
    country_code: v.country_code,
    city: v.city ?? null,
  };
}

/** Query van een maillink met token-hash. Alleen linktypes die de app zelf verstuurt. */
export const emailTokenQuerySchema = z.object({
  token_hash: z.string().min(1).max(512),
  type: z.enum(["recovery", "email"]),
});

/** Nederlandse melding bij een fout van Supabase `updateUser({ password })`. */
export function passwordErrorMessage(code: string | null | undefined): string {
  switch (code) {
    case "weak_password":
      return `Dit wachtwoord is te zwak. Gebruik minimaal ${PASSWORD_MIN_LENGTH} tekens en geen veelgebruikt wachtwoord.`;
    case "same_password":
      return "Kies een ander wachtwoord dan je huidige.";
    case "reauthentication_needed":
    case "session_expired":
    case "session_not_found":
      return "Log opnieuw in met een inloglink en wijzig daarna je wachtwoord.";
    case "over_request_rate_limit":
      return "Te veel pogingen. Probeer het over een paar minuten opnieuw.";
    default:
      return "Wachtwoord wijzigen is mislukt. Probeer het opnieuw.";
  }
}
