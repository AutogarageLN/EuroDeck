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
 * Abonnementsprijs in euro per maand, per rol, zodat de bedragen uiteen kunnen lopen.
 * Er is nog geen betaling. Nog niet tonen: Léon moet eerst beslissen of dit incl. of excl. btw is.
 */
export const SUBSCRIPTION_PRICES: Record<UserRole, { regular_eur: number; current_eur: number }> = {
  dealer: { regular_eur: 99, current_eur: 89 },
  transporter: { regular_eur: 99, current_eur: 89 },
};
