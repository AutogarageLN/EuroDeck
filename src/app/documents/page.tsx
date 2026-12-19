"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileCheck2,
  FileText,
  Mail,
  Search,
  Sparkles,
} from "lucide-react";
import { DEMO_DOCUMENTS } from "@/components/lib/demo-data";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { DocType, TransportDocumentRow } from "@/components/lib/types";
import { EmailDocumentModal } from "@/components/shipments/EmailDocumentModal";
import { CMR_DISCLAIMER_NL } from "@/lib/validation";

type StatusFilter = "all" | "signed" | "draft";

function isDocumentSigned(doc: TransportDocumentRow): boolean {
  if (doc.doc_type === "authorization") {
    return Boolean(doc.pdf_storage_path);
  }
  return Boolean(
    doc.dropoff_consignee_signature_path ||
      (doc.pickup_sender_signature_path && doc.pickup_carrier_signature_path)
  );
}

function getPayloadMeta(doc: TransportDocumentRow): {
  reference?: string;
  vehicle?: string;
  plate?: string;
} {
  if (!doc.payload_json || typeof doc.payload_json !== "object" || Array.isArray(doc.payload_json)) {
    return {};
  }
  const obj = doc.payload_json as Record<string, unknown>;
  return {
    reference:
      typeof obj.reference_code === "string" ? obj.reference_code : undefined,
    vehicle: typeof obj.vehicle === "string" ? obj.vehicle : undefined,
    plate: typeof obj.plate === "string" ? obj.plate : undefined,
  };
}

function formatUtcDateShort(iso: string): string {
  // Deterministic UTC format (YYYY-MM-DD HH:mm) prevents SSR/client hydration mismatch
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCDate()}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}`;
}

export default function DocumentsPage() {
  const supabaseReady = isSupabaseConfigured();
  const [documents, setDocuments] =
    useState<TransportDocumentRow[]>(DEMO_DOCUMENTS);
  const [isDemoMode, setIsDemoMode] = useState(!supabaseReady);
  const [loading, setLoading] = useState(supabaseReady);

  const [typeFilter, setTypeFilter] = useState<DocType | "all">("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [emailModalDoc, setEmailModalDoc] =
    useState<TransportDocumentRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
            setIsDemoMode(true);
            setLoading(false);
          }
          return;
        }

        const { data, error } = await supabase
          .from("transport_documents")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(150);

        if (!cancelled) {
          if (!error && Array.isArray(data)) {
            setDocuments(data);
            setIsDemoMode(false);
          } else {
            setIsDemoMode(true);
          }
          setLoading(false);
        }
      } catch {
        if (!cancelled) {
          setIsDemoMode(true);
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return documents.filter((doc) => {
      if (typeFilter !== "all" && doc.doc_type !== typeFilter) return false;
      const signed = isDocumentSigned(doc);
      if (statusFilter === "signed" && !signed) return false;
      if (statusFilter === "draft" && signed) return false;
      if (q) {
        const meta = getPayloadMeta(doc);
        const hay = `${doc.doc_number} ${doc.doc_type} ${doc.language} ${
          meta.reference ?? ""
        } ${meta.vehicle ?? ""} ${meta.plate ?? ""} ${
          doc.auth_driver_full_name ?? ""
        } ${doc.auth_truck_plate ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, typeFilter, statusFilter, query]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-6 lg:py-8 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            Transportdocumenten (Machtigingen &amp; CMR)
          </h1>
          <p className="mt-1 text-sm text-[#94A3B8]">
            Archief van alle gegenereerde afhaalmachtigingen (NL/DE/EN) en
            digitale CMR-vrachtbrieven met tijdstempel en herverzend-functie.
          </p>
        </div>

        <Link
          href="/shipments"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-[10px] border border-[#263554] bg-[#111B2E] px-4 text-xs font-semibold text-[#F8FAFC] hover:border-[#F97316]"
        >
          Naar rittenoverzicht
        </Link>
      </div>

      {isDemoMode && (
        <div className="flex items-center gap-2.5 rounded-[10px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#F8FAFC]">
          <Sparkles className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>
            <strong>Demo-archief:</strong> Log in op een gekoppeld
            Supabase-project om je eigen gegenereerde PDF&apos;s uit{" "}
            <code className="text-[#F97316]">transport-docs</code> op te halen.
          </span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2 rounded-[10px] border border-[#10B981]/40 bg-[#10B981]/10 px-4 py-3 text-xs text-[#A7F3D0]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />
          <span>{notice}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-[14px] border border-[#263554] bg-[#111B2E] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: "all", label: "Alle typen" },
              { key: "cmr", label: "Digitale CMR" },
              { key: "authorization", label: "Afhaalmachtiging" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setTypeFilter(tab.key)}
              className={`min-h-[40px] rounded-[10px] border px-3.5 text-xs font-semibold transition-colors ${
                typeFilter === tab.key
                  ? "border-[#F97316] bg-[#F97316]/15 text-[#F97316]"
                  : "border-[#263554] bg-[#0B1220] text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              {tab.label}
            </button>
          ))}

          <select
            aria-label="Filter op ondertekenstatus"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-10 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3 text-xs font-semibold text-[#F8FAFC] focus:border-[#F97316] focus:outline-none"
          >
            <option value="all" className="bg-[#111B2E]">
              Alle statussen
            </option>
            <option value="signed" className="bg-[#111B2E]">
              Ondertekend / Definitief
            </option>
            <option value="draft" className="bg-[#111B2E]">
              Concept
            </option>
          </select>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Zoek docnummer, kenteken, ref..."
            className="h-10 w-full rounded-[10px] border border-[#263554] bg-[#1A2742] pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:border-[#F97316] focus:outline-none"
          />
        </div>
      </div>

      {/* Document List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-[14px] border border-[#263554] bg-[#111B2E]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-10 text-center">
          <FileText className="mx-auto h-10 w-10 text-[#94A3B8]" />
          <h2 className="mt-3 text-base font-semibold text-[#F8FAFC]">
            Geen documenten gevonden
          </h2>
          <p className="mt-1 text-xs text-[#94A3B8]">
            Pas je filters aan of genereer een afhaalmachtiging of CMR vanuit
            een actieve ritpagina.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((doc) => {
            const isCmr = doc.doc_type === "cmr";
            const signed = isDocumentSigned(doc);
            const meta = getPayloadMeta(doc);

            return (
              <article
                key={doc.id}
                className="flex flex-col justify-between gap-4 rounded-[14px] border border-[#263554] bg-[#111B2E] p-5 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] ${
                      isCmr
                        ? "bg-[#F97316]/15 text-[#F97316]"
                        : "bg-[#1A2742] text-[#10B981]"
                    }`}
                  >
                    {isCmr ? (
                      <FileText className="h-5 w-5" />
                    ) : (
                      <FileCheck2 className="h-5 w-5" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold tabular-nums text-[#F8FAFC]">
                        {doc.doc_number}
                      </span>
                      <span className="rounded bg-[#1A2742] px-2 py-0.5 text-[10px] font-bold uppercase text-[#94A3B8]">
                        {isCmr ? "CMR" : "Machtiging"} · {doc.language}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                          signed
                            ? "bg-[#10B981]/15 text-[#10B981]"
                            : "bg-[#F59E0B]/15 text-[#F59E0B]"
                        }`}
                      >
                        {signed ? "Ondertekend" : "Concept"}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#94A3B8]">
                      {meta.vehicle && (
                        <span className="font-medium text-[#CBD5E1]">
                          {meta.vehicle}
                        </span>
                      )}
                      {meta.plate && (
                        <span className="tabular-nums">{meta.plate}</span>
                      )}
                      {meta.reference && (
                        <span className="tabular-nums">
                          Ref: {meta.reference}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3 w-3" />
                        {formatUtcDateShort(doc.created_at)}
                      </span>
                    </div>

                    {doc.reservations_box18 && (
                      <p className="mt-1.5 text-xs text-[#F59E0B]">
                        Vak 18: {doc.reservations_box18}
                      </p>
                    )}

                    {doc.emailed_to.length > 0 && (
                      <p className="mt-1 text-[11px] text-[#94A3B8]">
                        Verzonden naar: {doc.emailed_to.join(", ")}
                      </p>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    href={`/shipments/${encodeURIComponent(doc.shipment_id)}`}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[#263554] bg-[#0B1220] px-3 text-xs font-medium text-[#94A3B8] hover:text-[#F8FAFC]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Rit
                  </Link>

                  <a
                    href={
                      isDemoMode
                        ? "#demo-download"
                        : `/api/documents/${doc.id}/download`
                    }
                    onClick={(e) => {
                      if (isDemoMode) {
                        e.preventDefault();
                        setNotice(
                          `Demo: download van ${doc.doc_number} verloopt live via GET /api/documents/${doc.id}/download (302 signed URL, 300s geldig).`
                        );
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] border border-[#263554] bg-[#1A2742] px-3.5 text-xs font-semibold text-[#F8FAFC] hover:border-[#F97316]"
                  >
                    <Download className="h-4 w-4 text-[#F97316]" />
                    Download PDF
                  </a>

                  <button
                    type="button"
                    onClick={() => setEmailModalDoc(doc)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[10px] bg-[#F97316] px-3.5 text-xs font-semibold text-white hover:bg-[#EA580C]"
                  >
                    <Mail className="h-4 w-4" />
                    Herverzend
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Fixed Digital CMR MVP Disclaimer */}
      <footer className="rounded-[14px] border border-[#263554] bg-[#111B2E]/70 p-4 text-xs leading-relaxed text-[#94A3B8]">
        <strong className="text-[#F8FAFC]">Juridische disclaimer (MVP):</strong>{" "}
        {CMR_DISCLAIMER_NL}
      </footer>

      {emailModalDoc && (
        <EmailDocumentModal
          open={Boolean(emailModalDoc)}
          shipmentId={emailModalDoc.shipment_id}
          documentId={emailModalDoc.id}
          docNumber={emailModalDoc.doc_number}
          docTypeLabel={
            emailModalDoc.doc_type === "cmr"
              ? "Digitale CMR"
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
              `Document ${emailModalDoc.doc_number} opnieuw gemaild naar ${recipients.join(
                ", "
              )}.`
            );
          }}
        />
      )}
    </div>
  );
}
