"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, Moon, ShieldCheck, Sun, Truck } from "lucide-react";
import { EuroDeckLogo } from "@/components/brand/EuroDeckLogo";
import { TERMS_VERSION } from "@/components/legal/legal-config";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { UserRole } from "@/components/lib/types";
import { useTheme } from "@/components/theme/ThemeProvider";
import { ROLE_LABELS, SIGNUP_PATHS } from "@/lib/roles";
import {
  PASSWORD_MIN_LENGTH,
  passwordErrorMessage,
  signupMetadata,
  signupSchema,
} from "@/lib/validation";

interface RoleSignupFormProps {
  role: UserRole;
}

const PROOF_STEP_PATH = "/aanmelden/bewijs";

const COUNTRY_OPTIONS = [
  { code: "NL", label: "Nederland (NL)" },
  { code: "DE", label: "Duitsland (DE)" },
  { code: "BE", label: "België (BE)" },
  { code: "FR", label: "Frankrijk (FR)" },
  { code: "PL", label: "Polen (PL)" },
  { code: "LU", label: "Luxemburg (LU)" },
  { code: "IT", label: "Italië (IT)" },
  { code: "AT", label: "Oostenrijk (AT)" },
  { code: "CH", label: "Zwitserland (CH)" },
  { code: "ES", label: "Spanje (ES)" },
  { code: "DK", label: "Denemarken (DK)" },
  { code: "SE", label: "Zweden (SE)" },
  { code: "CZ", label: "Tsjechië (CZ)" },
];

const ROLE_COPY: Record<
  UserRole,
  {
    title: string;
    subtitle: string;
    verificationNote: string;
    companyPlaceholder: string;
    otherPrompt: string;
    otherLinkLabel: string;
    otherRole: UserRole;
  }
> = {
  dealer: {
    title: "Aanmelden als autobedrijf",
    subtitle:
      "Plaats autotransporten, bekijk beschikbare transporteurs op de kaart en regel afhaalmachtigingen.",
    verificationNote:
      "Na het aanmelden uploadt u een bedrijfsbewijs (bijv. KvK-uittreksel). Na goedkeuring door EuroDeck kunt u ritten plaatsen en transporteurs bekijken.",
    companyPlaceholder: "Voorbeeld Automotive B.V.",
    otherPrompt: "Rijdt u zelf voertuigen voor autobedrijven?",
    otherLinkLabel: "Aanmelden als transporteur",
    otherRole: "transporter",
  },
  transporter: {
    title: "Aanmelden als transporteur",
    subtitle:
      "Deel uw vrije laadplekken op de kaart en bekijk open ritten van autobedrijven op uw route.",
    verificationNote:
      "Uw account wordt eerst door EuroDeck gecontroleerd op basis van uw bedrijfsbewijs. Na goedkeuring ziet u open ritten en autobedrijven op de kaart.",
    companyPlaceholder: "Voorbeeld Autotransport B.V.",
    otherPrompt: "Wilt u voertuigen laten vervoeren als autobedrijf?",
    otherLinkLabel: "Aanmelden als autobedrijf",
    otherRole: "dealer",
  },
};

export function RoleSignupForm({ role }: RoleSignupFormProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const supabaseReady = isSupabaseConfigured();
  const copy = ROLE_COPY[role];
  const isTransporter = role === "transporter";
  const RoleIcon = isTransporter ? Truck : Building2;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [kvkNumber, setKvkNumber] = useState("");
  const [vatNumber, setVatNumber] = useState("");
  const [countryCode, setCountryCode] = useState("NL");
  const [city, setCity] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!acceptedTerms) {
      setErrorMsg(
        "Ga eerst akkoord met de algemene voorwaarden om een account aan te maken."
      );
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      router.push(PROOF_STEP_PATH);
      return;
    }

    const parsed = signupSchema.safeParse({
      role,
      email,
      password,
      company_name: companyName,
      contact_name: contactName,
      kvk_number: kvkNumber,
      vat_number: vatNumber,
      country_code: countryCode,
      city,
    });

    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ?? "Controleer de ingevulde gegevens."
      );
      return;
    }

    setLoading(true);
    try {
      // Stap 2 van het aanmelden: na bevestigen van het e-mailadres direct door naar /aanmelden/bewijs
      const emailRedirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(
              PROOF_STEP_PATH
            )}`
          : undefined;

      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          emailRedirectTo,
          data: {
            ...signupMetadata(parsed.data),
            terms_version: TERMS_VERSION,
          },
        },
      });

      if (error) {
        if (
          "code" in error &&
          typeof error.code === "string" &&
          error.code === "weak_password"
        ) {
          setErrorMsg(passwordErrorMessage(error.code));
          return;
        }
        if (
          "code" in error &&
          typeof error.code === "string" &&
          error.code === "over_email_send_rate_limit"
        ) {
          setErrorMsg("Te veel aanvragen, probeer het later opnieuw.");
          return;
        }
        throw error;
      }

      if (data.session) {
        // Volledige navigatie: de router bewaart omleidingen van vóór het inloggen (Next prefetcht links).
        window.location.assign(PROOF_STEP_PATH);
        return;
      }

      setSuccessMsg(
        "Account aangemaakt. Bevestig uw e-mailadres via de link in uw inbox; daarna uploadt u uw bedrijfsbewijs."
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Aanmelden is mislukt. Controleer uw gegevens en probeer het opnieuw."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center px-4 py-10 relative">
      {/* Subtle Theme Switcher top-right */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Wissel thema"
        className="fixed top-4 right-4 z-20 flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        {theme === "dark" ? (
          <Sun className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <Moon className="h-4 w-4" strokeWidth={1.75} />
        )}
      </button>

      <div className="w-full max-w-[480px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link href="/login">
            <EuroDeckLogo />
          </Link>
        </div>

        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
          {/* Role Header & Step Indicator */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]">
                <RoleIcon
                  className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                  strokeWidth={1.75}
                />
                <span>{ROLE_LABELS[role]}</span>
              </div>
              <span className="text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                Stap 1 van 2
              </span>
            </div>
            <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
              {copy.title}
            </h1>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              {copy.subtitle}
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-3 text-[12px] leading-relaxed text-[var(--text-secondary)]">
            <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]"
              strokeWidth={1.75}
            />
            <span>{copy.verificationNote}</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Sectie 1: Accountgegevens */}
            <div className="space-y-3">
              <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Accountgegevens
              </h2>

              <div>
                <label
                  htmlFor="signup-email"
                  className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  Zakelijk e-mailadres *
                </label>
                <input
                  id="signup-email"
                  type="email"
                  required={supabaseReady}
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="planning@bedrijf.nl"
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="signup-password"
                  className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  Wachtwoord *
                </label>
                <input
                  id="signup-password"
                  type="password"
                  required={supabaseReady}
                  minLength={PASSWORD_MIN_LENGTH}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={`Minimaal ${PASSWORD_MIN_LENGTH} tekens`}
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>

            {/* Sectie 2: Bedrijfsgegevens */}
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Bedrijfsgegevens
              </h2>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="signup-company"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    Bedrijfsnaam *
                  </label>
                  <input
                    id="signup-company"
                    type="text"
                    required={supabaseReady}
                    autoComplete="organization"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={copy.companyPlaceholder}
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="signup-contact"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    Contactpersoon *
                  </label>
                  <input
                    id="signup-contact"
                    type="text"
                    required={supabaseReady}
                    autoComplete="name"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Sam de Vries"
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="signup-kvk"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    KvK-nummer *
                  </label>
                  <input
                    id="signup-kvk"
                    type="text"
                    required={supabaseReady}
                    value={kvkNumber}
                    onChange={(e) => setKvkNumber(e.target.value)}
                    placeholder="78451230"
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="signup-vat"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    Btw-nummer *
                  </label>
                  <input
                    id="signup-vat"
                    type="text"
                    required={supabaseReady}
                    value={vatNumber}
                    onChange={(e) => setVatNumber(e.target.value.toUpperCase())}
                    placeholder="NL861234567B01"
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums uppercase text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="signup-country"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    Land *
                  </label>
                  <select
                    id="signup-country"
                    required={supabaseReady}
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="signup-city"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    Vestigingsplaats
                  </label>
                  <input
                    id="signup-city"
                    type="text"
                    autoComplete="address-level2"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Eindhoven"
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Akkoord algemene voorwaarden + verwijzing privacyverklaring */}
            <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4">
              <label
                htmlFor="signup-accept-terms"
                className="flex cursor-pointer items-start gap-2.5 text-[12px] leading-relaxed text-[var(--text-primary)]"
              >
                <input
                  id="signup-accept-terms"
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  required
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] accent-[var(--accent-primary)]"
                />
                <span>
                  Ik ga namens mijn bedrijf akkoord met de{" "}
                  <Link
                    href="/voorwaarden"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-[var(--accent-primary)] underline underline-offset-2 hover:text-[var(--accent-hover)]"
                  >
                    algemene voorwaarden
                  </Link>
                  .
                </span>
              </label>

              <p className="pl-6.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                In de{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--accent-primary)]"
                >
                  privacyverklaring
                </Link>{" "}
                lees je hoe wij met gegevens omgaan.
              </p>
            </div>

            {errorMsg && (
              <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2.5 text-[12px] text-[var(--status-danger)]">
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div className="rounded-[8px] border border-[var(--status-available)]/40 bg-[var(--status-available)]/10 px-3 py-2.5 text-[12px] text-[var(--status-available)]">
                {successMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {loading ? "Account aanmaken..." : "Verder naar stap 2 (bewijs)"}
            </button>
          </form>

          {/* Footer links: inloggen + andere rolroute */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4 text-center text-[12px]">
            <p className="text-[var(--text-secondary)]">
              Al een account?{" "}
              <Link
                href="/login"
                className="font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)] underline underline-offset-2"
              >
                Inloggen
              </Link>
            </p>
            <p className="text-[var(--text-secondary)]">
              {copy.otherPrompt}{" "}
              <Link
                href={SIGNUP_PATHS[copy.otherRole]}
                className="font-medium text-[var(--accent-primary)] hover:underline underline-offset-2"
              >
                {copy.otherLinkLabel}
              </Link>
            </p>
          </div>
        </div>

        <footer className="flex items-center justify-center gap-3 text-[12px] text-[var(--text-secondary)]">
          <Link
            href="/voorwaarden"
            className="hover:text-[var(--text-primary)] hover:underline underline-offset-2"
          >
            Algemene voorwaarden
          </Link>
          <span aria-hidden="true">·</span>
          <Link
            href="/privacy"
            className="hover:text-[var(--text-primary)] hover:underline underline-offset-2"
          >
            Privacyverklaring
          </Link>
        </footer>
      </div>
    </div>
  );
}
