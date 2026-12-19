"use client";

import { useEffect, useState } from "react";
import {
  BadgeCheck,
  Building2,
  CheckCircle2,
  MapPin,
  PenTool,
  Save,
  Shield,
  Sparkles,
  Truck,
} from "lucide-react";
import { DEMO_PROFILE } from "@/components/lib/demo-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { Profile } from "@/components/lib/types";
import { SignatureCanvas } from "@/components/ui/SignatureCanvas";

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
      // Load local demo signature preview if user saved one earlier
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
            setIsDemoMode(true);
            setLoading(false);
          }
          return;
        }

        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .single();

        if (!cancelled && data && !error) {
          setProfile(data as Profile);
          setIsDemoMode(false);
          if (data.default_signature_path) {
            const { data: signed } = await supabase.storage
              .from("signatures")
              .createSignedUrl(data.default_signature_path, 3600);
            if (signed?.signedUrl && !cancelled) {
              setSignaturePreview(signed.signedUrl);
            }
          }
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
          text: "Bedrijfsgegevens lokaal bijgewerkt (Demo-modus).",
        });
        return;
      }

      // Only update mutable columns (protect_profile_fields trigger blocks id, role, is_verified)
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
      setToast({
        type: "success",
        text: "Bedrijfsprofiel opgeslagen in Supabase.",
      });
    } catch (err) {
      setToast({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Opslaan van profiel mislukt.",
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
          text: "Standaard handtekening lokaal opgeslagen (Demo-modus).",
        });
        return;
      }

      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const storagePath = `defaults/${profile.id}.png`;

      const { error: uploadErr } = await supabase.storage
        .from("signatures")
        .upload(storagePath, blob, {
          contentType: "image/png",
          upsert: true,
        });
      if (uploadErr) throw uploadErr;

      const { error: profileErr } = await supabase
        .from("profiles")
        .update({ default_signature_path: storagePath })
        .eq("id", profile.id);
      if (profileErr) throw profileErr;

      setProfile((prev) => ({ ...prev, default_signature_path: storagePath }));
      setSignaturePreview(dataUrl);
      setToast({
        type: "success",
        text: "Standaard handtekening veilig geüpload naar signatures/defaults.",
      });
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
    <div className="mx-auto max-w-5xl px-4 py-6 lg:px-6 lg:py-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            Bedrijfsprofiel &amp; Standaard Handtekening
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Deze gegevens worden automatisch ingevuld op afhaalmachtigingen en
            CMR-vrachtbrieven (vak 1, 2 en 16).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#263554] bg-[#111B2E] px-3 py-1.5 text-xs font-semibold text-[#F8FAFC]">
            {profile.role === "transporter" ? (
              <Truck className="h-3.5 w-3.5 text-[#F97316]" />
            ) : (
              <Building2 className="h-3.5 w-3.5 text-[#F97316]" />
            )}
            {profile.role === "transporter" ? "Transporteur" : "Handelaar"}
          </span>
          {profile.is_verified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/30 bg-[#10B981]/10 px-3 py-1.5 text-xs font-semibold text-[#10B981]">
              <BadgeCheck className="h-3.5 w-3.5" />
              Geverifieerd
            </span>
          )}
        </div>
      </div>

      {isDemoMode && (
        <div className="mt-4 flex items-center gap-2.5 rounded-[10px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-3 text-xs text-[#F8FAFC]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>
            <strong>Demo-profiel geladen:</strong> Log in met een live
            Supabase-account om wijzigingen definitief op te slaan in{" "}
            <code className="text-[#F97316]">public.profiles</code> en de{" "}
            <code className="text-[#F97316]">signatures</code> bucket.
          </span>
        </div>
      )}

      {toast && (
        <div
          className={`mt-4 flex items-center gap-2 rounded-[10px] border px-4 py-3 text-sm ${
            toast.type === "success"
              ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#A7F3D0]"
              : "border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="h-96 animate-pulse rounded-[14px] border border-[#263554] bg-[#111B2E] lg:col-span-7" />
          <div className="h-96 animate-pulse rounded-[14px] border border-[#263554] bg-[#111B2E] lg:col-span-5" />
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Left: Company Details Form */}
          <form
            onSubmit={handleSaveProfile}
            className="space-y-5 rounded-[14px] border border-[#263554] bg-[#111B2E] p-6 lg:col-span-7"
          >
            <div className="flex items-center gap-2 border-b border-[#263554] pb-3">
              <Building2 className="h-5 w-5 text-[#F97316]" />
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                Bedrijfs- en factuurgegevens
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Bedrijfsnaam
                </label>
                <input
                  type="text"
                  required
                  value={profile.company_name}
                  onChange={(e) =>
                    setProfile({ ...profile, company_name: e.target.value })
                  }
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Contactpersoon
                </label>
                <input
                  type="text"
                  value={profile.contact_name}
                  onChange={(e) =>
                    setProfile({ ...profile, contact_name: e.target.value })
                  }
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Telefoonnummer
                </label>
                <input
                  type="tel"
                  value={profile.phone ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, phone: e.target.value })
                  }
                  placeholder="+31 6 1234 5678 (gedeeld na match)"
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  KvK-nummer
                </label>
                <input
                  type="text"
                  value={profile.kvk_number ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, kvk_number: e.target.value })
                  }
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm tabular-nums text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  BTW-nummer
                </label>
                <input
                  type="text"
                  value={profile.vat_number ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, vat_number: e.target.value })
                  }
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm tabular-nums uppercase text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 border-b border-[#263554] pb-3 pt-2">
              <MapPin className="h-5 w-5 text-[#F97316]" />
              <h2 className="text-base font-semibold text-[#F8FAFC]">
                Vestigingsadres
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-6">
              <div className="sm:col-span-6">
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Straat &amp; huisnummer
                </label>
                <input
                  type="text"
                  value={profile.street ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, street: e.target.value })
                  }
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Postcode
                </label>
                <input
                  type="text"
                  value={profile.postal_code ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, postal_code: e.target.value })
                  }
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm tabular-nums uppercase text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Plaats
                </label>
                <input
                  type="text"
                  value={profile.city ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, city: e.target.value })
                  }
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#94A3B8]">
                  Land
                </label>
                <select
                  value={profile.country_code}
                  onChange={(e) =>
                    setProfile({ ...profile, country_code: e.target.value })
                  }
                  className="h-12 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-sm text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
                >
                  {COUNTRY_OPTIONS.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={savingProfile}
                className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#EA580C] disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {savingProfile ? "Opslaan..." : "Profiel opslaan"}
              </button>
            </div>
          </form>

          {/* Right: Default Signature Canvas */}
          <div className="space-y-5 lg:col-span-5">
            <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-6">
              <div className="flex items-center gap-2 border-b border-[#263554] pb-3">
                <PenTool className="h-5 w-5 text-[#F97316]" />
                <h2 className="text-base font-semibold text-[#F8FAFC]">
                  Standaard Handtekening
                </h2>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[#94A3B8]">
                Sla één keer je standaard handtekening op als PNG. Deze wordt
                privé opgeslagen in{" "}
                <code className="text-[#F8FAFC]">
                  signatures/defaults/&#123;user_id&#125;.png
                </code>{" "}
                en nooit gedeeld met onbekende gebruikers.
              </p>

              <div className="mt-4">
                <SignatureCanvas
                  initialPreviewUrl={signaturePreview}
                  onSave={handleSaveSignature}
                  saving={savingSig}
                  saveLabel="Standaard handtekening opslaan"
                />
              </div>
            </div>

            <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 text-xs text-[#94A3B8]">
              <div className="flex items-center gap-2 font-semibold text-[#F8FAFC]">
                <Shield className="h-4 w-4 text-[#10B981]" />
                AVG &amp; Privacy-garantie
              </div>
              <p className="mt-2 leading-relaxed">
                Op de openbare Europa-kaart worden nooit je e-mailadres,
                telefoonnummer, KvK-nummer of handtekening getoond. Alleen
                gekoppelde tegenpartijen in een gematchte rit kunnen relevante
                bedrijfsgegevens zien.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
