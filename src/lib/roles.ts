import type { UserRole } from "@/types/database";

/** Aparte aanmeldroute per rol. De rol ligt na het aanmelden vast (trigger protect_profile_fields). */
export const SIGNUP_PATHS: Record<UserRole, string> = {
  dealer: "/aanmelden/autobedrijf",
  transporter: "/aanmelden/transporteur",
};

/** Naam van de rol in de UI. */
export const ROLE_LABELS: Record<UserRole, string> = {
  dealer: "Autobedrijf",
  transporter: "Transporteur",
};

/** Startpagina na inloggen. */
export const ROLE_HOME: Record<UserRole, string> = {
  dealer: "/map",
  transporter: "/driver",
};

/** Pagina's voor één rol. Alles daarbuiten is voor beide rollen. */
const ROLE_ONLY_PAGES: ReadonlyArray<{ prefix: string; role: UserRole }> = [
  { prefix: "/driver", role: "transporter" },
  { prefix: "/shipments/new", role: "dealer" },
];

/** Welke rol deze pagina vereist, of `null` als beide rollen erbij mogen. */
export function requiredRoleForPage(pathname: string): UserRole | null {
  return ROLE_ONLY_PAGES.find((p) => pathname === p.prefix || pathname.startsWith(`${p.prefix}/`))?.role ?? null;
}

/** Hoort deze pagina bij de andere rol? Ook te gebruiken om menu-items te verbergen. */
export function canOpenPage(role: UserRole, pathname: string): boolean {
  const required = requiredRoleForPage(pathname);
  return required === null || required === role;
}

/**
 * Abonnementsprijs in euro per rol, exclusief btw (besluit Léon 30-12-2026).
 * EuroDeck rekent geen commissie over ritten. Er is nog geen betaling in de app.
 */
export const SUBSCRIPTION_PRICES: Record<UserRole, { monthly_eur: number; yearly_eur: number }> = {
  dealer: { monthly_eur: 99, yearly_eur: 1068 },
  transporter: { monthly_eur: 39, yearly_eur: 420 },
};

/** Gratis proefperiode in dagen, voor beide rollen. */
export const SUBSCRIPTION_TRIAL_DAYS = 30;
