"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileUp,
  LogOut,
  Moon,
  Sun,
} from "lucide-react";
import { EuroDeckLogo } from "@/components/brand/EuroDeckLogo";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { UserRole } from "@/components/lib/types";
import { useTheme } from "@/components/theme/ThemeProvider";
import { ROLE_HOME } from "@/lib/roles";
import type { CompanyVerification } from "@/types/database";

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

const MISSING_FIELD_LABELS: Record<
  CompanyVerification["missing_fields"][number],
  string
> = {
  company_name: "Bedrijfsnaam",
  kvk_number: "KvK-nummer",
  vat_number: "Btw-nummer",
};

function formatDateTimeNl(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}-${pad(d.getMonth() + 1)}-${d.getFullYear()} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function CompanyProofPage() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const supabaseReady = isSupabaseConfigured();

  const [loading, setLoading] = useState(supabaseReady);
  const [userRole, setUserRole] = useState<UserRole>("dealer");
  const [verification, setVerification] = useState<CompanyVerification | null>(
    () =>
      supabaseReady
        ? null
        : {
            status: "required",
            rejection_reason: null,
            document: null,
            missing_fields: [],
          }
  );
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [noIdCopy, setNoIdCopy] = useState(false);
  const [showReplaceForm, setShowReplaceForm] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  const loadVerification = useCallback(async () => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/login?next=/aanmelden/bewijs");
        return;
      }

      const [profRes, verRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle(),
        fetch("/api/company/verification", { cache: "no-store" }),
      ]);

      if (profRes.data?.role === "transporter") {
        setUserRole("transporter");
      } else {
        setUserRole("dealer");
      }

      if (verRes.status === 401) {
        router.replace("/login?next=/aanmelden/bewijs");
        return;
      }

      if (!verRes.ok) {
        const body = (await verRes.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error ??
            "Kon verificatiestatus niet laden. Probeer het later opnieuw."
        );
      }

      const data = (await verRes.json()) as CompanyVerification;
      setVerification(data);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Kon verificatiestatus niet laden. Probeer het later opnieuw."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadVerification();
  }, [loadVerification]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setUploadSuccess(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setSelectedFile(null);
      setUploadError(
        "Het bestand is groter dan 4 MB. Kies een kleiner bestand."
      );
      return;
    }
    if (file.type && !ALLOWED_MIME.has(file.type)) {
      setSelectedFile(null);
      setUploadError("Upload een PDF, JPG of PNG bestand.");
      return;
    }
    setSelectedFile(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploadSuccess(null);

    if (!selectedFile) {
      setUploadError("Kies eerst een bestand.");
      return;
    }
    if (!noIdCopy) {
      setUploadError(
        "Bevestig eerst dat het bestand geen kopie van een identiteitsbewijs of BSN bevat."
      );
      return;
    }

    if (!supabaseReady) {
      setVerification({
        status: "pending",
        rejection_reason: null,
        document: {
          original_filename: selectedFile.name,
          created_at: new Date().toISOString(),
        },
        missing_fields: [],
      });
      setShowReplaceForm(false);
      setSelectedFile(null);
      setNoIdCopy(false);
      setUploadSuccess("Bewijsstuk ontvangen (demo-modus).");
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", selectedFile);
      form.append("no_id_copy", "true");

      const res = await fetch("/api/company/verification", {
        method: "POST",
        body: form,
      });

      if (res.status === 401) {
        router.replace("/login?next=/aanmelden/bewijs");
        return;
      }

      const body = (await res.json().catch(() => null)) as {
        status?: string;
        error?: string;
        code?: string;
      } | null;

      if (!res.ok) {
        if (body?.code === "already_verified") {
          await loadVerification();
          return;
        }
        if (body?.code === "profile_incomplete") {
          await loadVerification();
        }
        throw new Error(
          body?.error ?? "Uploaden is mislukt. Probeer het opnieuw."
        );
      }

      setSelectedFile(null);
      setNoIdCopy(false);
      setShowReplaceForm(false);
      setUploadSuccess(
        "Bedrijfsbewijs geüpload. Uw account wordt nu gecontroleerd door EuroDeck."
      );
      await loadVerification();
    } catch (err) {
      setUploadError(
        err instanceof Error
          ? err.message
          : "Uploaden is mislukt. Probeer het opnieuw."
      );
    } finally {
      setUploading(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    // Volledige navigatie: anders blijven pagina's van dit account in de routercache staan.
    window.location.assign("/login");
  };

  const homePath = ROLE_HOME[userRole];
  const hasMissingFields = (verification?.missing_fields.length ?? 0) > 0;
  const shouldShowUploadForm =
    verification !== null &&
    verification.status !== "approved" &&
    !hasMissingFields &&
    (verification.status === "required" ||
      verification.status === "rejected" ||
      showReplaceForm);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center px-4 py-10 relative">
      {/* Top-right utility buttons */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Wissel thema"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={1.75} />
          )}
        </button>
        <button
          type="button"
          onClick={handleSignOut}
          aria-label="Uitloggen"
          title="Uitloggen"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>

      <div className="w-full max-w-[480px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link href={homePath}>
            <EuroDeckLogo />
          </Link>
        </div>

        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-5">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
                Bedrijfsbewijs aanleveren
              </h1>
              <span className="text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                Stap 2 van 2
              </span>
            </div>
            <p className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              Upload een recent KvK-uittreksel of buitenlands equivalent zodat
              EuroDeck uw bedrijf kan goedkeuren.
            </p>
          </div>

          {loading ? (
            <div className="space-y-3 py-4">
              <div className="h-4 w-48 animate-pulse rounded bg-[var(--bg-elevated)]" />
              <div className="h-24 w-full animate-pulse rounded-[8px] bg-[var(--bg-elevated)]" />
            </div>
          ) : loadError ? (
            <div className="space-y-3">
              <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3.5 py-3 text-[13px] text-[var(--status-danger)]">
                {loadError}
              </div>
              <button
                type="button"
                onClick={() => void loadVerification()}
                className="flex min-h-[44px] w-full items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 text-[13px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
              >
                Opnieuw proberen
              </button>
            </div>
          ) : verification?.status === "approved" ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 rounded-[10px] border border-[var(--status-available)]/40 bg-[var(--status-available)]/10 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-available)]" />
                <div className="space-y-1">
                  <div className="text-[14px] font-semibold text-[var(--status-available)]">
                    Uw bedrijf is goedgekeurd
                  </div>
                  <p className="text-[12px] leading-relaxed text-[var(--text-primary)]">
                    Uw account is volledig actief. U kunt nu gebruikmaken van
                    EuroDeck.
                  </p>
                </div>
              </div>

              <Link
                href={homePath}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                Naar EuroDeck
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Ontbrekende verplichte bedrijfsvelden */}
              {hasMissingFields && verification && (
                <div className="rounded-[10px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />
                    <div className="space-y-1 text-[13px]">
                      <div className="font-semibold text-[var(--status-warning)]">
                        Vul eerst uw bedrijfsgegevens aan
                      </div>
                      <p className="text-[12px] leading-relaxed text-[var(--text-primary)]">
                        Voordat u een bedrijfsbewijs kunt uploaden, ontbreken de
                        volgende gegevens in uw profiel:
                      </p>
                      <ul className="list-disc pl-4 pt-1 text-[12px] font-medium text-[var(--text-primary)]">
                        {verification.missing_fields.map((field) => (
                          <li key={field}>{MISSING_FIELD_LABELS[field]}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <Link
                    href="/profile"
                    className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    Bedrijfsgegevens invullen in profiel
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              )}

              {/* Status: In afwachting */}
              {verification?.status === "pending" && (
                <div className="rounded-[10px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--status-warning)]" />
                    <div className="space-y-1">
                      <div className="text-[14px] font-semibold text-[var(--status-warning)]">
                        Uw account wordt gecontroleerd
                      </div>
                      <p className="text-[12px] leading-relaxed text-[var(--text-primary)]">
                        We hebben uw bedrijfsbewijs ontvangen. Zodra EuroDeck uw
                        gegevens heeft goedgekeurd, krijgt u volledige toegang.
                      </p>
                    </div>
                  </div>

                  {verification.document && (
                    <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[12px]">
                      <div className="truncate font-medium text-[var(--text-primary)]">
                        {verification.document.original_filename ??
                          "Geüpload bedrijfsbewijs"}
                      </div>
                      <div className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                        Geüpload op{" "}
                        {formatDateTimeNl(verification.document.created_at)}
                      </div>
                    </div>
                  )}

                  {!showReplaceForm && !hasMissingFields && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowReplaceForm(true);
                        setUploadError(null);
                        setUploadSuccess(null);
                      }}
                      className="text-[12px] font-medium text-[var(--text-primary)] underline underline-offset-2 hover:text-[var(--accent-primary)]"
                    >
                      Ander bestand uploaden (vervangt huidige)
                    </button>
                  )}
                </div>
              )}

              {/* Status: Afgewezen */}
              {verification?.status === "rejected" && (
                <div className="rounded-[10px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-[14px] font-semibold text-[var(--status-danger)]">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Uw bedrijfsbewijs is afgewezen
                  </div>
                  {verification.rejection_reason && (
                    <p className="text-[12px] leading-relaxed text-[var(--text-primary)]">
                      <span className="font-medium">Reden:</span>{" "}
                      {verification.rejection_reason}
                    </p>
                  )}
                  <p className="text-[12px] text-[var(--text-secondary)]">
                    Upload hieronder een nieuw geldig bedrijfsbewijs of pas
                    eerst uw gegevens aan in uw{" "}
                    <Link
                      href="/profile"
                      className="font-medium text-[var(--text-primary)] underline underline-offset-2"
                    >
                      profiel
                    </Link>
                    .
                  </p>
                </div>
              )}

              {uploadSuccess && (
                <div className="rounded-[8px] border border-[var(--status-available)]/40 bg-[var(--status-available)]/10 px-3.5 py-2.5 text-[12px] text-[var(--status-available)]">
                  {uploadSuccess}
                </div>
              )}

              {/* Uploadformulier */}
              {shouldShowUploadForm && (
                <form onSubmit={handleUpload} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="company-proof-file"
                      className="block text-[12px] font-medium text-[var(--text-secondary)]"
                    >
                      KvK-uittreksel of buitenlands equivalent (PDF, JPG of PNG,
                      max. 4 MB)
                    </label>
                    <label
                      htmlFor="company-proof-file"
                      className="flex min-h-[84px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[10px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-4 text-center transition-colors hover:border-[var(--accent-primary)]"
                    >
                      <FileUp
                        className="h-5 w-5 text-[var(--text-secondary)]"
                        strokeWidth={1.75}
                      />
                      <span className="text-[13px] font-medium text-[var(--text-primary)]">
                        {selectedFile
                          ? selectedFile.name
                          : "Kies een bestand om te uploaden"}
                      </span>
                      <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                        {selectedFile
                          ? `${(selectedFile.size / (1024 * 1024)).toFixed(2)} MB`
                          : "PDF, JPG of PNG · maximaal 4 MB"}
                      </span>
                    </label>
                    <input
                      id="company-proof-file"
                      type="file"
                      accept=".pdf,application/pdf,image/jpeg,image/png"
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[12px] leading-relaxed text-[var(--text-primary)]">
                    <input
                      type="checkbox"
                      checked={noIdCopy}
                      onChange={(e) => setNoIdCopy(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[var(--accent-primary)]"
                    />
                    <span>
                      Dit bestand bevat geen kopie van een identiteitsbewijs of
                      BSN
                    </span>
                  </label>

                  {uploadError && (
                    <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2.5 text-[12px] text-[var(--status-danger)]">
                      {uploadError}
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    <button
                      type="submit"
                      disabled={uploading || !selectedFile || !noIdCopy}
                      className="flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {uploading
                        ? "Uploaden..."
                        : verification?.status === "pending"
                        ? "Nieuw bewijs uploaden"
                        : "Bedrijfsbewijs versturen"}
                    </button>

                    {showReplaceForm && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowReplaceForm(false);
                          setSelectedFile(null);
                          setNoIdCopy(false);
                          setUploadError(null);
                        }}
                        className="py-1 text-center text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Annuleren
                      </button>
                    )}
                  </div>
                </form>
              )}

              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4 text-[12px]">
                <Link
                  href="/profile"
                  className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Bedrijfsgegevens bekijken
                </Link>
                <Link
                  href={homePath}
                  className="font-medium text-[var(--text-primary)] hover:text-[var(--accent-primary)]"
                >
                  Naar EuroDeck
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
