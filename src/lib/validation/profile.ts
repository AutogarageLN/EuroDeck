import { z } from "zod";
import { countryCodeSchema, optionalText, requiredText, userRoleSchema } from "./common";

/** `options.data` bij supabase.auth.signUp / signInWithOtp (gelezen door trigger handle_new_user). */
export const signUpMetadataSchema = z.object({
  role: userRoleSchema,
  company_name: requiredText(200),
  contact_name: requiredText(200),
  /** 0007: ook door de trigger overgenomen. */
  kvk_number: optionalText(20).nullable(),
  city: optionalText(120).nullable(),
});
export type SignUpMetadata = z.infer<typeof signUpMetadataSchema>;

/**
 * Profiel bijwerken door de gebruiker zelf. `role`, `is_verified` en `id` zitten er
 * bewust niet in (worden ook door trigger protect_profile_fields geblokkeerd).
 */
export const profileUpdateSchema = z
  .object({
    company_name: requiredText(200),
    contact_name: requiredText(200),
    phone: optionalText(40),
    vat_number: optionalText(30),
    kvk_number: optionalText(20),
    street: optionalText(200),
    postal_code: optionalText(20),
    city: optionalText(120),
    country_code: countryCodeSchema,
    default_signature_path: optionalText(300),
  })
  .partial()
  .strict();
export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
