"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  KeyRound,
  Mail,
  Sparkles,
  Truck,
} from "lucide-react";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { UserRole } from "@/components/lib/types";
import { safeNextPath } from "@/lib/validation";

type AuthMode = "signin" | "signup";
type AuthMethod = "password" | "magic";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabaseReady = isSupabaseConfigured();

  const rawNext = searchParams.get("next");
  const callbackError = searchParams.get("error");

  const [mode, setMode] = useState<AuthMode>("signin");
  const [method, setMethod] = useState<AuthMethod>("password");
  const [role, setRole] = useState<UserRole>("dealer");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [kvkOrVat, setKvkOrVat] = useState("");
  const [city, setCity] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(() =>
    callbackError === "auth_callback"
      ? "De inloglink is ongeldig of verlopen. Vraag een nieuwe Magic Link aan of log in met je wachtwoord."
      : null
  );
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const resolveDestination = (resolvedRole: UserRole) => {
    const fallback = resolvedRole === "transporter" ? "/driver" : "/map";
    return safeNextPath(rawNext, fallback);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setSuccessMsg(
        "Demo-modus actief (Supabase keys staan nog niet in .env.local). Je wordt doorgestuurd naar de app."
      );
      setTimeout(() => {
        router.push(resolveDestination(role));
      }, 700);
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
        setSuccessMsg(
          "Magic link verstuurd! Controleer je inbox om direct in te loggen."
        );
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
          if (profile?.role === "transporter") {
            resolvedRole = "transporter";
          }
        }
        router.push(resolveDestination(resolvedRole));
      } else {
        if (!companyName.trim()) {
          setErrorMsg("Vul je bedrijfsnaam in om te registreren.");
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
            },
          },
        });
        if (error) throw error;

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
          "Account aangemaakt! Bevestig je e-mailadres via de link in je inbox en log daarna in."
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Er ging iets mis bij het inloggen.";
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1220] flex flex-col lg:flex-row">
      {/* Left Branding Panel (Desktop) */}
      <aside className="hidden lg:flex lg:w-[44%] flex-col justify-between border-r border-[#263554] bg-[#111B2E] p-10 relative overflow-hidden">
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#F97316]/12 blur-3xl" />

        <Link href="/" className="relative z-10 inline-flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/eurodeck-logo.svg"
            alt="EuroDeck"
            className="h-10 w-auto"
          />
        </Link>

        <div className="relative z-10 max-w-md space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#263554] bg-[#1A2742] px-3 py-1 text-xs font-medium text-[#94A3B8]">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            NL · DE · BE · FR · PL · IT
          </div>
          <h1 className="text-3xl font-bold leading-tight text-[#F8FAFC]">
            Direct contact tussen{" "}
            <span className="text-[#F97316]">autohandelaren</span> en{" "}
            <span className="text-[#F97316]">autotransporteurs</span>.
          </h1>
          <p className="text-sm leading-relaxed text-[#94A3B8]">
            Zie live waar lege laadplekken rijden, genereer in seconden een
            AVG-veilige afhaalmachtiging (NL/DE/EN) en leg laden &amp; lossen
            vast met 6 verplichte foto&apos;s en digitale CMR.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-[14px] border border-[#263554] bg-[#0B1220]/70 p-4">
              <div className="text-xl font-bold tabular-nums text-[#F8FAFC]">
                24u
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">
                Auto-vervaltijd pins — nooit dode beschikbaarheid
              </div>
            </div>
            <div className="rounded-[14px] border border-[#263554] bg-[#0B1220]/70 p-4">
              <div className="text-xl font-bold tabular-nums text-[#F97316]">
                6-foto
              </div>
              <div className="mt-1 text-xs text-[#94A3B8]">
                Audit-gate bij laden &amp; lossen + vak 18 schade
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-[#94A3B8]">
          © 2026 EuroDeck B2B · Alleen voor zakelijke autobedrijven en erkende
          transporteurs.
        </p>
      </aside>

      {/* Right Auth Form */}
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 sm:px-6 lg:px-12">
        <div className="w-full max-w-md">
          {/* Mobile Logo */}
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link href="/">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/eurodeck-logo.svg"
                alt="EuroDeck"
                className="h-9 w-auto"
              />
            </Link>
            <Link
              href="/map"
              className="text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
            >
              Bekijk demo-kaart →
            </Link>
          </div>

          {!supabaseReady && (
            <div className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 text-xs text-[#F8FAFC]">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              <div>
                <span className="font-semibold">Demo Preview Modus:</span>{" "}
                Supabase env vars zijn nog niet ingesteld. Kies een rol en klik
                op doorgaan om direct naar de live UI te gaan.
              </div>
            </div>
          )}

          <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-6 sm:p-7 shadow-xl">
            {/* Signin / Signup Switch */}
            <div className="grid grid-cols-2 gap-1.5 rounded-[10px] bg-[#0B1220] p-1 border border-[#263554]">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                  setSuccessMsg(null);
                }}
                className={`min-h-[42px] rounded-[8px] text-sm font-semibold transition-colors ${
                  mode === "signin"
                    ? "bg-[#1A2742] text-[#F8FAFC]"
                    : "text-[#94A3B8] hover:text-[#F8FAFC]"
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
                className={`min-h-[42px] rounded-[8px] text-sm font-semibold transition-colors ${
                  mode === "signup"
                    ? "bg-[#1A2742] text-[#F8FAFC]"
                    : "text-[#94A3B8] hover:text-[#F8FAFC]"
                }`}
              >
                Account aanmaken
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {/* Role selector (shown on signup or demo mode) */}
              {(mode === "signup" || !supabaseReady) && (
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                    Kies jouw rol
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setRole("dealer")}
                      className={`flex min-h-[72px] flex-col items-start justify-center rounded-[10px] border p-3 text-left transition-colors ${
                        role === "dealer"
                          ? "border-[#F97316] bg-[#F97316]/10 text-[#F8FAFC]"
                          : "border-[#263554] bg-[#0B1220] text-[#94A3B8] hover:border-[#3A4F7A]"
                      }`}
                    >
                      <Building2
                        className={`h-5 w-5 ${
                          role === "dealer"
                            ? "text-[#F97316]"
                            : "text-[#94A3B8]"
                        }`}
                      />
                      <span className="mt-1.5 text-sm font-semibold text-[#F8FAFC]">
                        Handelaar
                      </span>
                      <span className="text-[11px] text-[#94A3B8]">
                        Ritten aanbieden
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRole("transporter")}
                      className={`flex min-h-[72px] flex-col items-start justify-center rounded-[10px] border p-3 text-left transition-colors ${
                        role === "transporter"
                          ? "border-[#F97316] bg-[#F97316]/10 text-[#F8FAFC]"
                          : "border-[#263554] bg-[#0B1220] text-[#94A3B8] hover:border-[#3A4F7A]"
                      }`}
                    >
                      <Truck
                        className={`h-5 w-5 ${
                          role === "transporter"
                            ? "text-[#F97316]"
                            : "text-[#94A3B8]"
                        }`}
                      />
                      <span className="mt-1.5 text-sm font-semibold text-[#F8FAFC]">
                        Transporteur
                      </span>
                      <span className="text-[11px] text-[#94A3B8]">
                        Plekken op kaart
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Auth method toggle */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#94A3B8]">Inlogmethode</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMethod("password")}
                    className={`rounded-[6px] px-2.5 py-1 font-medium transition-colors ${
                      method === "password"
                        ? "bg-[#1A2742] text-[#F8FAFC]"
                        : "text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    Wachtwoord
                  </button>
                  <button
                    type="button"
                    onClick={() => setMethod("magic")}
                    className={`rounded-[6px] px-2.5 py-1 font-medium transition-colors ${
                      method === "magic"
                        ? "bg-[#1A2742] text-[#F8FAFC]"
                        : "text-[#94A3B8] hover:text-[#F8FAFC]"
                    }`}
                  >
                    Magic Link
                  </button>
                </div>
              </div>

              {/* Email */}
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                >
                  Zakelijk e-mailadres
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="email"
                    type="email"
                    required={supabaseReady}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="planning@autobedrijf.nl"
                    className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] pl-10 pr-3.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
                  />
                </div>
              </div>

              {/* Password */}
              {method === "password" && (
                <div>
                  <label
                    htmlFor="password"
                    className="mb-1.5 block text-xs font-medium text-[#94A3B8]"
                  >
                    Wachtwoord
                  </label>
                  <div className="relative">
                    <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      id="password"
                      type="password"
                      required={supabaseReady}
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimaal 6 tekens"
                      className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] pl-10 pr-3.5 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Quick Onboarding Fields for Signup */}
              {mode === "signup" && (
                <div className="space-y-3 rounded-[10px] border border-[#263554] bg-[#0B1220]/70 p-3.5">
                  <div className="text-xs font-semibold text-[#F8FAFC]">
                    Snelle B2B-onboarding
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="company"
                        className="mb-1 block text-xs text-[#94A3B8]"
                      >
                        Bedrijfsnaam *
                      </label>
                      <input
                        id="company"
                        type="text"
                        required={supabaseReady}
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Brabant Auto B.V."
                        className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="contact"
                        className="mb-1 block text-xs text-[#94A3B8]"
                      >
                        Contactpersoon
                      </label>
                      <input
                        id="contact"
                        type="text"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        placeholder="Jan de Vries"
                        className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="kvk"
                        className="mb-1 block text-xs text-[#94A3B8]"
                      >
                        KvK / BTW-nummer
                      </label>
                      <input
                        id="kvk"
                        type="text"
                        value={kvkOrVat}
                        onChange={(e) => setKvkOrVat(e.target.value)}
                        placeholder="NL861234567B01"
                        className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm tabular-nums text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="city"
                        className="mb-1 block text-xs text-[#94A3B8]"
                      >
                        Vestigingsplaats
                      </label>
                      <input
                        id="city"
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Eindhoven"
                        className="h-11 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-[#94A3B8]">
                    Je standaard handtekening voor CMR&apos;s kun je direct na
                    registratie instellen op{" "}
                    <span className="text-[#F8FAFC]">/profile</span>.
                  </p>
                </div>
              )}

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-[10px] border border-[#EF4444]/40 bg-[#EF4444]/10 p-3 text-xs text-[#FCA5A5]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div className="flex items-start gap-2 rounded-[10px] border border-[#10B981]/40 bg-[#10B981]/10 p-3 text-xs text-[#A7F3D0]">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#10B981]" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-50"
              >
                {loading
                  ? "Bezig..."
                  : method === "magic"
                  ? "Stuur Magic Link"
                  : mode === "signin"
                  ? "Inloggen bij EuroDeck"
                  : "Registreren & doorgaan"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>

            <div className="mt-5 border-t border-[#263554] pt-4 flex items-center justify-between text-xs text-[#94A3B8]">
              <Link href="/map" className="hover:text-[#F8FAFC]">
                Naar live Europa-kaart
              </Link>
              <Link href="/driver" className="hover:text-[#F8FAFC]">
                Naar Chauffeur PWA
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#0B1220] flex items-center justify-center text-sm text-[#94A3B8]">
          Laden...
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
