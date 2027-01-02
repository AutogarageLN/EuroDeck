"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Moon, Sun, Truck } from "lucide-react";
import { EuroDeckLogo } from "@/components/brand/EuroDeckLogo";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { UserRole } from "@/components/lib/types";
import { useTheme } from "@/components/theme/ThemeProvider";
import { canOpenPage, ROLE_HOME, SIGNUP_PATHS } from "@/lib/roles";
import { RESET_PASSWORD_PATH, safeNextPath } from "@/lib/validation";

type AuthMethod = "password" | "magic";

const FORGOT_NEUTRAL_MSG =
  "Als dit adres bij ons bekend is, ontvang je een e-mail. Open de link in deze browser.";
const MAGIC_NEUTRAL_MSG =
  "Als dit adres bij ons bekend is, ontvang je een inloglink per e-mail. Controleer uw inbox.";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const supabaseReady = isSupabaseConfigured();

  const rawNext = searchParams.get("next");
  const callbackError = searchParams.get("error");

  const [method, setMethod] = useState<AuthMethod>("password");
  const [forgotMode, setForgotMode] = useState(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() => {
    if (callbackError === "reset_link") {
      return "Deze herstellink is ongeldig of verlopen. Vraag een nieuwe aan.";
    }
    if (callbackError === "auth_callback") {
      return "De inloglink is ongeldig of verlopen. Vraag een nieuwe link aan of log in met wachtwoord.";
    }
    return null;
  });
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resolveDestination = (resolvedRole: UserRole) => {
    const home = ROLE_HOME[resolvedRole];
    const candidate = safeNextPath(rawNext, home);
    return canOpenPage(resolvedRole, candidate) ? candidate : home;
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMsg("Vul uw e-mailadres in.");
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setSuccessMsg(FORGOT_NEUTRAL_MSG);
      return;
    }

    setLoading(true);
    try {
      const redirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(
              RESET_PASSWORD_PATH
            )}`
          : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(
        trimmedEmail,
        { redirectTo }
      );
      if (
        error &&
        "code" in error &&
        error.code === "over_email_send_rate_limit"
      ) {
        setErrorMsg("Te veel aanvragen, probeer het later opnieuw.");
        return;
      }
      // Never disclose whether an account exists
      setSuccessMsg(FORGOT_NEUTRAL_MSG);
    } catch {
      setSuccessMsg(FORGOT_NEUTRAL_MSG);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      router.push(ROLE_HOME.dealer);
      return;
    }

    setLoading(true);
    try {
      if (method === "magic") {
        const nextDest = safeNextPath(rawNext, "/map");
        const redirectTo =
          typeof window !== "undefined"
            ? `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(
                nextDest
              )}`
            : undefined;
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: {
            emailRedirectTo: redirectTo,
            shouldCreateUser: false,
          },
        });
        if (
          error &&
          "code" in error &&
          error.code === "over_email_send_rate_limit"
        ) {
          setErrorMsg("Te veel aanvragen, probeer het later opnieuw.");
          return;
        }
        // Zelfde neutrale tekst voor bekende én onbekende e-mailadressen
        setSuccessMsg(MAGIC_NEUTRAL_MSG);
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;

        let resolvedRole: UserRole = "dealer";
        const userId = data.user?.id;
        if (userId) {
          const { data: profile } = await supabase
            .from("profiles")
            .select("role")
            .eq("id", userId)
            .single();
          if (profile?.role === "transporter") resolvedRole = "transporter";
        }
        // Volledige navigatie: de router bewaart omleidingen van vóór het inloggen (Next prefetcht links).
        window.location.assign(resolveDestination(resolvedRole));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Inloggen is mislukt. Controleer uw gegevens."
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

      <div className="w-full max-w-[420px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link href="/map" prefetch={false}>
            <EuroDeckLogo />
          </Link>
          <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
            Europees B2B autotransport, live kaart &amp; afhaalmachtigingen
          </p>
        </div>

        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          {forgotMode ? (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Wachtwoord herstellen
                </h1>
                <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                  Vul uw e-mailadres in om een herstellink te ontvangen.
                </p>
              </div>

              <div>
                <label
                  htmlFor="forgot-email"
                  className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  Zakelijk e-mailadres
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="planning@bedrijf.nl"
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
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
                {loading ? "Versturen..." : "Herstellink versturen"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setForgotMode(false);
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className="w-full py-1 text-center text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Terug naar inloggen
              </button>
            </form>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  Inloggen
                </h1>
                <div className="flex items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setMethod("password");
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className={`rounded-[6px] px-2.5 py-1 font-medium transition-colors ${
                      method === "password"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Wachtwoord
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMethod("magic");
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className={`rounded-[6px] px-2.5 py-1 font-medium transition-colors ${
                      method === "magic"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    E-maillink
                  </button>
                </div>
              </div>

              <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                  >
                    Zakelijk e-mailadres
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required={supabaseReady}
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="planning@bedrijf.nl"
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>

                {method === "password" && (
                  <div>
                    <label
                      htmlFor="login-password"
                      className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                    >
                      Wachtwoord
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      required={supabaseReady}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Uw wachtwoord"
                      className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <div className="mt-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setForgotMode(true);
                          setErrorMsg(null);
                          setSuccessMsg(null);
                        }}
                        className="text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
                      >
                        Wachtwoord vergeten?
                      </button>
                    </div>
                  </div>
                )}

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
                  {loading
                    ? "Bezig..."
                    : method === "magic"
                    ? "Inloglink versturen"
                    : "Inloggen"}
                </button>
              </form>

              {/* Aparte aanmeldroutes per rol */}
              <div className="mt-5 border-t border-[var(--border-subtle)] pt-4 space-y-2">
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Nog geen account?
                </p>
                <div className="grid gap-2">
                  <Link
                    href={SIGNUP_PATHS.dealer}
                    className="flex min-h-[42px] items-center justify-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Building2
                      className="h-4 w-4 text-[var(--text-secondary)]"
                      strokeWidth={1.75}
                    />
                    Aanmelden als autobedrijf
                  </Link>
                  <Link
                    href={SIGNUP_PATHS.transporter}
                    className="flex min-h-[42px] items-center justify-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    <Truck
                      className="h-4 w-4 text-[var(--text-secondary)]"
                      strokeWidth={1.75}
                    />
                    Aanmelden als transporteur
                  </Link>
                </div>
              </div>

              {!supabaseReady && (
                <p className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-center text-[11px] text-[var(--text-secondary)]">
                  Demo-omgeving actief ·{" "}
                  <Link
                    href="/map"
                    className="text-[var(--text-primary)] underline underline-offset-2"
                  >
                    Direct naar EuroDeck
                  </Link>
                </p>
              )}
            </>
          )}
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

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--bg-canvas)] flex items-center justify-center text-[13px] text-[var(--text-secondary)]">
          Laden...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
