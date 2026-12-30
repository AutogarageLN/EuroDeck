"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Ban, Download, Mail, Printer, QrCode, Search } from "lucide-react";
import { DocumentA4Preview } from "@/components/documents/DocumentA4Preview";
import { DEMO_DOCUMENTS, DEMO_SHIPMENTS } from "@/components/lib/demo-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type {
  DocLang,
  DocType,
  ShipmentRow,
  TransportDocumentRow,
  UserRole,
} from "@/components/lib/types";
import { EmailDocumentModal } from "@/components/shipments/EmailDocumentModal";

type StatusFilter = "all" | "signed" | "draft";

const CMR_COMING_SOON_MSG =
  "Digitale CMR komt in een latere update. Gebruik voor deze rit een papieren CMR.";

function isDocumentSigned(doc: TransportDocumentRow): boolean {
  if (doc.doc_type === "authorization") return Boolean(doc.pdf_storage_path);
  return Boolean(
    doc.dropoff_consignee_signature_path ||
      (doc.pickup_sender_signature_path && doc.pickup_carrier_signature_path)
  );
}

function formatUtcShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}

function DocumentsPageContent() {
  const searchParams = useSearchParams();
  const initialDocParam = searchParams.get("doc");
  const supabaseReady = isSupabaseConfigured();

  const [documents, setDocuments] = useState<TransportDocumentRow[]>(() =>
    supabaseReady ? [] : DEMO_DOCUMENTS
  );
  const [shipmentsById, setShipmentsById] = useState<
    Record<string, ShipmentRow>
  >(() =>
    supabaseReady
      ? {}
      : Object.fromEntries(DEMO_SHIPMENTS.map((s) => [s.id, s]))
  );
  const [isDemoMode, setIsDemoMode] = useState(!supabaseReady);
  const [loading, setLoading] = useState(supabaseReady);

  const [typeFilter, setTypeFilter] = useState<DocType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(
    initialDocParam ?? (supabaseReady ? null : DEMO_DOCUMENTS[0]?.id ?? null)
  );
  const [previewLang, setPreviewLang] = useState<DocLang>("nl");
  const [emailModalDoc, setEmailModalDoc] =
    useState<TransportDocumentRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<UserRole | null>(() =>
    supabaseReady ? null : "dealer"
  );
  const [digitalCmrEnabled, setDigitalCmrEnabled] = useState<boolean>(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [revoking, setRevoking] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setIsDemoMode(true);
      setLoading(false);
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
            setDocuments([]);
            setShipmentsById({});
            setIsDemoMode(false);
            setLoadError("Log opnieuw in om uw documenten te bekijken.");
            setLoading(false);
          }
          return;
        }

        const [docsRes, shipsRes, profRes, cmrFlagRes] = await Promise.all([
          supabase
            .from("transport_documents")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(150),
          supabase.from("shipments").select("*").limit(150),
          supabase.from("profiles").select("role").eq("id", user.id).single(),
          supabase.rpc("digital_cmr_enabled"),
        ]);

        if (!cancelled) {
          if (profRes.data?.role) setUserRole(profRes.data.role);
          setDigitalCmrEnabled(!cmrFlagRes.error && cmrFlagRes.data === true);
          if (!docsRes.error && Array.isArray(docsRes.data)) {
            setDocuments(docsRes.data);
            setIsDemoMode(false);
            setLoadError(null);
            if (docsRes.data.length > 0 && !initialDocParam) {
              setSelectedId(docsRes.data[0].id);
            }
          } else {
            setDocuments([]);
            setIsDemoMode(false);
            setLoadError("Kon documenten niet laden. Probeer het later opnieuw.");
          }
          if (!shipsRes.error && Array.isArray(shipsRes.data)) {
            setShipmentsById(
              Object.fromEntries(shipsRes.data.map((s) => [s.id, s]))
            );
          }
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setDocuments([]);
          setIsDemoMode(false);
          setLoadError("Kon documenten niet laden. Probeer het later opnieuw.");
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialDocParam]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (typeFilter !== "all" && doc.doc_type !== typeFilter) return false;
      const signed = isDocumentSigned(doc);
      if (statusFilter === "signed" && !signed) return false;
      if (statusFilter === "draft" && signed) return false;
      if (q) {
        const ship = shipmentsById[doc.shipment_id];
        const hay = `${doc.doc_number} ${doc.doc_type} ${doc.language} ${
          ship?.reference_code ?? ""
        } ${ship?.make ?? ""} ${ship?.model ?? ""} ${
          ship?.license_plate ?? ""
        } ${doc.auth_driver_full_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, typeFilter, statusFilter, query, shipmentsById]);

  const selectedDoc = useMemo(() => {
    const found = filtered.find((d) => d.id === selectedId);
    return found ?? filtered[0] ?? null;
  }, [filtered, selectedId]);

  useEffect(() => {
    if (selectedDoc) {
      setPreviewLang(selectedDoc.language);
      setConfirmRevokeId(null);
    }
  }, [selectedDoc]);

  const handleRevokeAuthorization = async (doc: TransportDocumentRow) => {
    setRevoking(true);
    setNotice(null);
    try {
      if (isDemoMode || doc.id.startsWith("demo-")) {
        const nowIso = new Date().toISOString();
        setDocuments((prev) =>
          prev.map((d) =>
            d.id === doc.id ? { ...d, revoked_at: nowIso } : d
          )
        );
        setConfirmRevokeId(null);
        setNotice(`Machtiging ${doc.doc_number} ingetrokken (demo-modus).`);
        return;
      }

      const res = await fetch(`/api/documents/${doc.id}/revoke`, {
        method: "POST",
      });
      const body = (await res.json().catch(() => null)) as {
        revoked_at?: string;
        error?: string;
        code?: string;
      } | null;

      if (!res.ok) {
        if (res.status === 409 && body?.code === "already_revoked") {
          const nowIso = new Date().toISOString();
          setDocuments((prev) =>
            prev.map((d) =>
              d.id === doc.id
                ? { ...d, revoked_at: d.revoked_at ?? nowIso }
                : d
            )
          );
        }
        throw new Error(body?.error ?? "Intrekken van machtiging mislukt.");
      }

      const revokedAt = body?.revoked_at ?? new Date().toISOString();
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === doc.id ? { ...d, revoked_at: revokedAt } : d
        )
      );
      setConfirmRevokeId(null);
      setNotice(
        doc.source === "uploaded"
          ? `Volmacht ${doc.doc_number} is ingetrokken.`
          : `Machtiging ${doc.doc_number} is ingetrokken. De QR-verificatie toont nu direct ongeldig.`
      );
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Kon machtiging niet intrekken."
      );
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="flex flex-col lg:flex-row lg:h-screen overflow-hidden bg-[var(--bg-canvas)]">
      {/* Left Document List Column */}
      <aside className="flex w-full lg:w-[360px] shrink-0 flex-col border-b lg:border-b-0 lg:border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-subtle)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Documenten
            </h1>
            <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
              {filtered.length} totaal
            </span>
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Zoek nummer, referentie, auto..."
              className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {/* Type & Status Filters */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(
                [
                  { key: "all", label: "Alle" },
                  {
                    key: "cmr",
                    label: digitalCmrEnabled ? "CMR" : "CMR (Binnenkort)",
                  },
                  { key: "authorization", label: "Machtiging" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tab.key);
                    if (tab.key === "cmr" && !digitalCmrEnabled) {
                      setNotice(CMR_COMING_SOON_MSG);
                    }
                  }}
                  className={`h-8 rounded-[8px] border px-2.5 text-[11px] font-medium ${
                    typeFilter === tab.key
                      ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter op status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              className="h-8 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[11px] font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            >
              <option value="all">Alle status</option>
              <option value="signed">Ondertekend</option>
              <option value="draft">Concept</option>
            </select>
          </div>
        </div>

        {/* Scrollable List */}
        <div className="flex-1 overflow-y-auto max-h-[340px] lg:max-h-none">
          {loading ? (
            <div className="divide-y divide-[var(--border-subtle)]">
              {[1, 2, 3].map((i) => (
                <div key={i} className="p-4 space-y-2">
                  <div className="h-4 w-32 animate-pulse rounded bg-[var(--bg-elevated)]" />
                  <div className="h-3 w-48 animate-pulse rounded bg-[var(--bg-elevated)]" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="p-8 text-center">
              <p className="text-[13px] font-medium text-[var(--status-danger)]">
                {loadError}
              </p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-[13px] font-medium text-[var(--text-primary)]">
                Geen documenten gevonden
              </p>
              <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
                {typeFilter === "cmr" && !digitalCmrEnabled
                  ? CMR_COMING_SOON_MSG
                  : "Maak of upload een afhaalmachtiging vanuit een ritdossier."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((doc) => {
                const active = selectedDoc?.id === doc.id;
                const signed = isDocumentSigned(doc);
                const ship = shipmentsById[doc.shipment_id];

                return (
                  <li key={doc.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(doc.id)}
                      className={`w-full px-4 py-3 text-left transition-colors ${
                        active
                          ? "bg-[var(--bg-elevated)] border-l-2 border-l-[var(--accent-primary)]"
                          : "hover:bg-[var(--bg-elevated)]/60 border-l-2 border-l-transparent"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                          {doc.doc_number}
                        </span>
                        {doc.revoked_at ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--status-danger)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-danger)]" />
                            Ingetrokken
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)]">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                signed
                                  ? "bg-[var(--status-available)]"
                                  : "bg-[var(--status-warning)]"
                              }`}
                            />
                            {signed ? "Ondertekend" : "Concept"}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
                        <span className="truncate">
                          {doc.source === "uploaded"
                            ? doc.original_filename || "Geüploade volmacht (PDF)"
                            : `${
                                doc.doc_type === "cmr" ? "CMR" : "Afhaalmachtiging"
                              } (${doc.language.toUpperCase()})`}
                          {ship ? ` · ${ship.make} ${ship.model}` : ""}
                        </span>
                        <span className="shrink-0 tabular-nums text-[11px]">
                          {formatUtcShort(doc.created_at)}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Right Live Print-Ready White A4 Preview Pane */}
      <section className="flex flex-1 min-w-0 flex-col overflow-hidden bg-[var(--bg-canvas)]">
        {selectedDoc ? (
          <>
            {/* Preview Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                  {selectedDoc.doc_number}
                </span>
                <Link
                  href={`/shipments/${encodeURIComponent(
                    selectedDoc.shipment_id
                  )}`}
                  className="text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-2"
                >
                  Naar ritdossier
                </Link>

                {selectedDoc.doc_type === "authorization" &&
                  selectedDoc.source !== "uploaded" && (
                    <div className="ml-2 flex items-center gap-1 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                      {(["nl", "de", "en"] as DocLang[]).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => setPreviewLang(lang)}
                          className={`h-7 rounded-[6px] px-2 text-[11px] font-semibold uppercase ${
                            previewLang === lang
                              ? "bg-[var(--bg-surface)] text-[var(--text-primary)]"
                              : "text-[var(--text-secondary)]"
                          }`}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                  )}
                {selectedDoc.source === "uploaded" && (
                  <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                    {selectedDoc.original_filename || "Eigen volmacht (PDF)"}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {selectedDoc.doc_type === "authorization" &&
                  selectedDoc.source !== "uploaded" &&
                  selectedDoc.verification_token && (
                    <Link
                      href={`/verify/${encodeURIComponent(
                        selectedDoc.verification_token
                      )}`}
                      target="_blank"
                      className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                    >
                      <QrCode className="h-3.5 w-3.5" />
                      QR-check
                    </Link>
                  )}

                {selectedDoc.doc_type === "authorization" &&
                  !selectedDoc.revoked_at &&
                  (userRole === "dealer" || isDemoMode) && (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmRevokeId(
                          confirmRevokeId === selectedDoc.id
                            ? null
                            : selectedDoc.id
                        )
                      }
                      className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-[12px] font-medium text-[var(--status-danger)] hover:border-[var(--status-danger)]"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Machtiging intrekken
                    </button>
                  )}

                {selectedDoc.source !== "uploaded" && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print A4
                  </button>
                )}

                <a
                  href={
                    isDemoMode
                      ? "#demo-pdf"
                      : `/api/documents/${selectedDoc.id}/download`
                  }
                  onClick={(e) => {
                    if (isDemoMode) {
                      e.preventDefault();
                      setNotice(
                        `PDF-download loopt live via GET /api/documents/${selectedDoc.id}/download.`
                      );
                    }
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download PDF
                </a>

                <button
                  type="button"
                  onClick={() => setEmailModalDoc(selectedDoc)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-3.5 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Mailen
                </button>
              </div>
            </div>

            {confirmRevokeId === selectedDoc.id && (
              <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--status-danger)]/50 bg-[var(--status-danger)]/10 px-3.5 py-2.5 text-[12px]">
                <span className="text-[var(--status-danger)] font-medium">
                  Weet u zeker dat u {selectedDoc.doc_number} wilt intrekken?
                  {selectedDoc.source === "uploaded"
                    ? " De volmacht wordt gemarkeerd als ingetrokken."
                    : " De QR-code wordt direct ongeldig."}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRevokeId(null)}
                    className="h-8 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] text-[var(--text-primary)]"
                  >
                    Annuleren
                  </button>
                  <button
                    type="button"
                    disabled={revoking}
                    onClick={() => void handleRevokeAuthorization(selectedDoc)}
                    className="h-8 rounded-[6px] bg-[var(--status-danger)] px-3 text-[12px] font-semibold text-white disabled:opacity-50"
                  >
                    {revoking ? "Intrekken..." : "Bevestig intrekken"}
                  </button>
                </div>
              </div>
            )}

            {notice && (
              <div className="mx-4 mt-3 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[12px] text-[var(--text-secondary)]">
                {notice}
              </div>
            )}

            {/* Scrollable A4 Paper Stage (or Uploaded PDF Viewer) */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              {selectedDoc.source === "uploaded" ? (
                <div className="mx-auto max-w-[680px] space-y-3">
                  {selectedDoc.revoked_at && (
                    <div className="rounded-[8px] border border-[var(--status-danger)]/50 bg-[var(--status-danger)]/10 px-4 py-2.5 text-center text-[12px] font-semibold uppercase tracking-wider text-[var(--status-danger)]">
                      Ingetrokken — {formatUtcShort(selectedDoc.revoked_at)}
                    </div>
                  )}
                  <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
                    <div className="space-y-1">
                      <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                        Geüploade afhaalmachtiging (PDF)
                      </div>
                      <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                        {selectedDoc.original_filename || "Eigen volmacht (PDF)"}
                      </h2>
                      <p className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                        Documentnummer: {selectedDoc.doc_number} ·{" "}
                        {formatUtcShort(selectedDoc.created_at)}
                      </p>
                    </div>
                    <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
                      Dit is een door het autobedrijf geüploade eigen volmacht.
                      Open of download het PDF-bestand direct hieronder.
                    </p>
                    <div>
                      <a
                        href={
                          isDemoMode
                            ? "#demo-pdf"
                            : `/api/documents/${selectedDoc.id}/download`
                        }
                        target={isDemoMode ? undefined : "_blank"}
                        rel={isDemoMode ? undefined : "noreferrer"}
                        onClick={(e) => {
                          if (isDemoMode) {
                            e.preventDefault();
                            setNotice(
                              `PDF-download loopt live via GET /api/documents/${selectedDoc.id}/download.`
                            );
                          }
                        }}
                        className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                      >
                        <Download className="h-4 w-4" />
                        PDF openen
                      </a>
                    </div>
                  </div>
                </div>
              ) : (
                <DocumentA4Preview
                  document={selectedDoc}
                  shipment={shipmentsById[selectedDoc.shipment_id] ?? null}
                  previewLang={previewLang}
                />
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-[13px] text-[var(--text-secondary)]">
            Selecteer een document voor de A4-preview.
          </div>
        )}
      </section>

      {emailModalDoc && (
        <EmailDocumentModal
          open={Boolean(emailModalDoc)}
          shipmentId={emailModalDoc.shipment_id}
          documentId={emailModalDoc.id}
          docNumber={emailModalDoc.doc_number}
          docTypeLabel={
            emailModalDoc.doc_type === "cmr"
              ? "CMR-vrachtbrief"
              : "Afhaalmachtiging"
          }
          defaultRecipients={emailModalDoc.emailed_to}
          onClose={() => setEmailModalDoc(null)}
          onSent={(recipients) => {
            setDocuments((prev) =>
              prev.map((d) =>
                d.id === emailModalDoc.id
                  ? {
                      ...d,
                      emailed_to: Array.from(
                        new Set([...d.emailed_to, ...recipients])
                      ),
                    }
                  : d
              )
            );
            setNotice(
              `${emailModalDoc.doc_number} gemaild naar ${recipients.join(", ")}.`
            );
          }}
        />
      )}
    </div>
  );
}

export default function DocumentsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-[13px] text-[var(--text-secondary)]">
          Documenten laden...
        </div>
      }
    >
      <DocumentsPageContent />
    </Suspense>
  );
}
