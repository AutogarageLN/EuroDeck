"use client";

import { useEffect, useState } from "react";
import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";
import { DEMO_PROFILE } from "@/components/lib/demo-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { Profile } from "@/components/lib/types";
import { SignatureCanvas } from "@/components/ui/SignatureCanvas";
import { ROLE_LABELS } from "@/lib/roles";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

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
];

export default function ProfilePage() {
  const supabaseReady = isSupabaseConfigured();
  const [profile, setProfile] = useState<Profile>(DEMO_PROFILE);
  const [profileReady, setProfileReady] = useState(!supabaseReady);
  const [isDemoMode, setIsDemoMode] = useState(!supabaseReady);
  const [loading, setLoading] = useState(supabaseReady);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingSig, setSavingSig] = useState(false);
  const [signaturePreview, setSignaturePreview] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setIsDemoMode(true);
      setLoading(false);
      if (typeof window !== "undefined") {
        const localSig = window.localStorage.getItem("eurodeck_demo_signature");
        if (localSig) setSignaturePreview(localSig);
      }
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          if (!cancelled) {
            setIsDemoMode(false);
            setToast({
              type: "error",
              text: "Log opnieuw in om uw profiel te bekijken.",
            });
            setLoading(false);
          }
          return;
        }

        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .single();

        if (!cancelled) {
          if (data && !error) {
            setProfile(data as Profile);
            setProfileReady(true);
            setIsDemoMode(false);
            if (data.default_signature_path) {
              const { data: signed } = await supabase.storage
                .from("signatures")
                .createSignedUrl(data.default_signature_path, 3600);
              if (signed?.signedUrl && !cancelled) {
                setSignaturePreview(signed.signedUrl);
              }
            }
          } else {
            setIsDemoMode(false);
            setToast({
              type: "error",
              text: "Kon profielgegevens niet laden. Probeer het later opnieuw.",
            });
          }
        }
      } catch {
        if (!cancelled) {
          setIsDemoMode(false);
          setToast({
            type: "error",
            text: "Kon profielgegevens niet laden. Probeer het later opnieuw.",
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setToast(null);
    setSavingProfile(true);

    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        setToast({
          type: "success",
          text: "Bedrijfsgegevens bijgewerkt (demo-modus).",
        });
        return;
      }

      const { error } = await supabase
        .from("profiles")
        .update({
          company_name: profile.company_name.trim(),
          contact_name: profile.contact_name.trim(),
          email: profile.email?.trim() || null,
          phone: profile.phone?.trim() || null,
          vat_number: profile.vat_number?.trim() || null,
          kvk_number: profile.kvk_number?.trim() || null,
          street: profile.street?.trim() || null,
          postal_code: profile.postal_code?.trim() || null,
          city: profile.city?.trim() || null,
          country_code: profile.country_code,
        })
        .eq("id", profile.id);

      if (error) throw error;
      setToast({ type: "success", text: "Profiel opgeslagen." });
    } catch (err) {
      setToast({
        type: "error",
        text: err instanceof Error ? err.message : "Opslaan mislukt.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveSignature = async (dataUrl: string) => {
    setToast(null);
    setSavingSig(true);
    try {
      const supabase = getSupabaseBrowserClient();
      if (!supabase || isDemoMode) {
        if (typeof window !== "undefined") {
          window.localStorage.setItem("eurodeck_demo_signature", dataUrl);
        }
        setSignaturePreview(dataUrl);
        setToast({
          type: "success",
          text: "Standaardhandtekening opgeslagen (demo-modus).",
        });
        return;
      }

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const storagePath = `defaults/${profile.id}.png`;

      const { error: uploadErr } = await supabase.storage
        .from("signatures")
        .upload(storagePath, blob, { contentType: "image/png", upsert: true });
      if (uploadErr) throw uploadErr;

      const { error: profileErr } = await supabase
        .from("profiles")
        .update({ default_signature_path: storagePath })
        .eq("id", profile.id);
      if (profileErr) throw profileErr;

      setProfile((prev) => ({ ...prev, default_signature_path: storagePath }));
      setSignaturePreview(dataUrl);
      setToast({ type: "success", text: "Standaardhandtekening opgeslagen." });
    } catch (err) {
      setToast({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Opslaan van handtekening mislukt.",
      });
    } finally {
      setSavingSig(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
            Profiel &amp; bedrijfsgegevens
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Wordt gebruikt op afhaalmachtigingen en transportdocumenten.
          </p>
        </div>
        {!loading && profileReady && (
          <div className="flex items-center gap-2">
            <span className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--text-primary)]">
              {ROLE_LABELS[profile.role]}
            </span>
            {profile.is_verified && (
              <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--status-available)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-available)]" />
                Geverifieerd
              </span>
            )}
          </div>
        )}
      </div>

      {toast && (
        <div
          className={`mt-4 rounded-[8px] border px-3.5 py-2.5 text-[13px] ${
            toast.type === "success"
              ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
              : "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
          }`}
        >
          {toast.text}
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="h-96 animate-pulse rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-7" />
          <div className="h-96 animate-pulse rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:col-span-5" />
        </div>
      ) : !profileReady ? (
        <div className="mt-6 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-[13px] text-[var(--text-secondary)]">
          Profielgegevens konden niet worden geladen.
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:col-span-7"
          >
            <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
              Bedrijfsgegevens
            </h2>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Bedrijfsnaam
                </label>
                <input
                  type="text"
                  required
                  value={profile.company_name}
                  onChange={(e) =>
                    setProfile({ ...profile, company_name: e.target.value })
                  }
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Contactpersoon
                </label>
                <input
                  type="text"
                  value={profile.contact_name}
                  onChange={(e) =>
                    setProfile({ ...profile, contact_name: e.target.value })
                  }
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  E-mailadres
                </label>
                <input
                  type="email"
                  value={profile.email ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, email: e.target.value })
                  }
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  Telefoonnummer
                </label>
                <input
                  type="tel"
                  value={profile.phone ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, phone: e.target.value })
                  }
                  placeholder="+31 6 1234 5678"
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  KvK-nummer
                </label>
                <input
                  type="text"
                  value={profile.kvk_number ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, kvk_number: e.target.value })
                  }
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                  BTW-nummer
                </label>
                <input
                  type="text"
                  value={profile.vat_number ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, vat_number: e.target.value })
                  }
                  className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums uppercase text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4 space-y-3.5">
              <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                Vestigingsadres
              </h2>
              <div className="grid gap-3.5 sm:grid-cols-6">
                <div className="sm:col-span-6">
                  <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                    Straat &amp; huisnummer
                  </label>
                  <input
                    type="text"
                    value={profile.street ?? ""}
                    onChange={(e) =>
                      setProfile({ ...profile, street: e.target.value })
                    }
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                    Postcode
                  </label>
                  <input
                    type="text"
                    value={profile.postal_code ?? ""}
                    onChange={(e) =>
                      setProfile({ ...profile, postal_code: e.target.value })
                    }
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] tabular-nums uppercase text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                    Plaats
                  </label>
                  <input
                    type="text"
                    value={profile.city ?? ""}
                    onChange={(e) =>
                      setProfile({ ...profile, city: e.target.value })
                    }
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]">
                    Land
                  </label>
                  <select
                    value={profile.country_code}
                    onChange={(e) =>
                      setProfile({ ...profile, country_code: e.target.value })
                    }
                    className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="h-10 rounded-[8px] bg-[var(--accent-primary)] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50"
              >
                {savingProfile ? "Opslaan..." : "Gegevens opslaan"}
              </button>
            </div>
          </form>

          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Standaard handtekening
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  Eenmalig opslaan in{" "}
                  <code className="text-[var(--text-primary)]">
                    signatures/defaults/&#123;user_id&#125;.png
                  </code>{" "}
                  voor afhaalmachtigingen.
                </p>
              </div>
              <SignatureCanvas
                initialPreviewUrl={signaturePreview}
                onSave={handleSaveSignature}
                saving={savingSig}
                saveLabel="Standaard handtekening opslaan"
              />
            </div>

            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <div>
                <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Wachtwoord wijzigen
                </h2>
                <p className="mt-1 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                  Stel een nieuw wachtwoord in (minimaal {PASSWORD_MIN_LENGTH}{" "}
                  tekens). Andere actieve sessies worden uitgelogd.
                </p>
              </div>
              <ChangePasswordForm compact />
            </div>

            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-[12px] leading-relaxed text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">
                Privacy-instelling:
              </strong>{" "}
              E-mailadres, telefoonnummer, KvK en standaardhandtekening worden
              nooit publiek getoond op de kaart.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
