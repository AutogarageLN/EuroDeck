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
import {
  newPasswordSchema,
  PASSWORD_MIN_LENGTH,
  passwordErrorMessage,
  RESET_PASSWORD_PATH,
  safeNextPath,
} from "@/lib/validation";

type AuthMode = "signin" | "signup";
type AuthMethod = "password" | "magic";

const FORGOT_NEUTRAL_MSG =
  "Als dit adres bij ons bekend is, ontvang je een e-mail. Open de link in deze browser.";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const supabaseReady = isSupabaseConfigured();

  const rawNext = searchParams.get("next");
  const callbackError = searchParams.get("error");

  const [mode, setMode] = useState<AuthMode>("signin");
  const [method, setMethod] = useState<AuthMethod>("password");
  const [forgotMode, setForgotMode] = useState(false);
  const [role, setRole] = useState<UserRole>("dealer");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [kvkOrVat, setKvkOrVat] = useState("");
  const [city, setCity] = useState("");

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
    const fallback = resolvedRole === "transporter" ? "/driver" : "/map";
    return safeNextPath(rawNext, fallback);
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
      router.push(resolveDestination(role));
      return;
    }

    setLoading(true);
    try {
      if (method === "magic") {
        const nextDest = resolveDestination(role);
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
            data:
              mode === "signup"
                ? {
                    role,
                    company_name: companyName.trim(),
                    contact_name: contactName.trim(),
                  }
                : undefined,
          },
        });
        if (error) throw error;
        setSuccessMsg("Inloglink verzonden. Controleer uw inbox.");
      } else if (mode === "signin") {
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
        router.push(resolveDestination(resolvedRole));
      } else {
        if (!companyName.trim()) {
          setErrorMsg("Vul uw bedrijfsnaam in om te registreren.");
          setLoading(false);
          return;
        }
        const pwCheck = newPasswordSchema.safeParse(password);
        if (!pwCheck.success) {
          setErrorMsg(
            pwCheck.error.issues[0]?.message ??
              `Gebruik minimaal ${PASSWORD_MIN_LENGTH} tekens`
          );
          setLoading(false);
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo:
              typeof window !== "undefined"
                ? `${window.location.origin}/api/auth/callback?next=${encodeURIComponent(
                    resolveDestination(role)
                  )}`
                : undefined,
            data: {
              role,
              company_name: companyName.trim(),
              contact_name: contactName.trim(),
              kvk_number: kvkOrVat.trim() || null,
              city: city.trim() || null,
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
          throw error;
        }

        if (data.session && data.user) {
          await supabase
            .from("profiles")
            .update({
              kvk_number: kvkOrVat.trim() || null,
              city: city.trim() || null,
            })
            .eq("id", data.user.id);
          router.push(resolveDestination(role));
          return;
        }

        setSuccessMsg(
          "Account aangemaakt. Bevestig uw e-mailadres via de link in uw inbox."
        );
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
          <Link href="/map">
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
          {/* Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`h-9 rounded-[6px] text-[13px] font-medium transition-colors ${
                mode === "signin"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Inloggen
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              className={`h-9 rounded-[6px] text-[13px] font-medium transition-colors ${
                mode === "signup"
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Registreren
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {/* Role selection on signup (or demo mode) */}
            {(mode === "signup" || !supabaseReady) && (
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Rol
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRole("dealer")}
                    className={`flex items-center gap-2.5 rounded-[8px] border p-3 text-left transition-colors ${
                      role === "dealer"
                        ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Building2
                      className={`h-4 w-4 shrink-0 ${
                        role === "dealer"
                          ? "text-[var(--accent-primary)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                      strokeWidth={1.75}
                    />
                    <div>
                      <div className="text-[13px] font-semibold">Handelaar</div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Ritten plaatsen
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole("transporter")}
                    className={`flex items-center gap-2.5 rounded-[8px] border p-3 text-left transition-colors ${
                      role === "transporter"
                        ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Truck
                      className={`h-4 w-4 shrink-0 ${
                        role === "transporter"
                          ? "text-[var(--accent-primary)]"
                          : "text-[var(--text-secondary)]"
                      }`}
                      strokeWidth={1.75}
                    />
                    <div>
                      <div className="text-[13px] font-semibold">
                        Transporteur
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Plekken delen
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between text-[12px]">
              <span className="text-[var(--text-secondary)]">Methode</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setMethod("password")}
                  className={`rounded-[6px] px-2 py-1 font-medium ${
                    method === "password"
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Wachtwoord
                </button>
                <button
                  type="button"
                  onClick={() => setMethod("magic")}
                  className={`rounded-[6px] px-2 py-1 font-medium ${
                    method === "magic"
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  E-maillink
                </button>
              </div>
            </div>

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
                  minLength={mode === "signup" ? PASSWORD_MIN_LENGTH : undefined}
                  autoComplete={
                    mode === "signup" ? "new-password" : "current-password"
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    mode === "signup"
                      ? `Minimaal ${PASSWORD_MIN_LENGTH} tekens`
                      : "Uw wachtwoord"
                  }
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                {mode === "signin" && (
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
                )}
              </div>
            )}

            {mode === "signup" && (
              <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="signup-company"
                      className="mb-1 block text-[12px] text-[var(--text-secondary)]"
                    >
                      Bedrijfsnaam *
                    </label>
                    <input
                      id="signup-company"
                      type="text"
                      required={supabaseReady}
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Auto B.V."
                      className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="signup-contact"
                      className="mb-1 block text-[12px] text-[var(--text-secondary)]"
                    >
                      Contactpersoon
                    </label>
                    <input
                      id="signup-contact"
                      type="text"
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Jan de Vries"
                      className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="signup-kvk"
                      className="mb-1 block text-[12px] text-[var(--text-secondary)]"
                    >
                      KvK / BTW
                    </label>
                    <input
                      id="signup-kvk"
                      type="text"
                      value={kvkOrVat}
                      onChange={(e) => setKvkOrVat(e.target.value)}
                      placeholder="NL861234567B01"
                      className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="signup-city"
                      className="mb-1 block text-[12px] text-[var(--text-secondary)]"
                    >
                      Plaats
                    </label>
                    <input
                      id="signup-city"
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Eindhoven"
                      className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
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
                : mode === "signin"
                ? "Inloggen"
                : "Account aanmaken"}
            </button>
          </form>

          {!supabaseReady && (
            <p className="mt-4 border-t border-[var(--border-subtle)] pt-3 text-center text-[11px] text-[var(--text-secondary)]">
              Demo-omgeving actief ·{" "}
              <Link
                href="/map"
                className="text-[var(--text-primary)] underline underline-offset-2"
              >
                Direct naar Chauffeurs
              </Link>
            </p>
          )}
          </>
          )}
        </div>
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
