"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import { ROLE_LABELS } from "@/lib/roles";
import type { AdminCompany, UserRole } from "@/types/database";

type FilterStatus = "all" | "pending" | "verified";
type FilterRole = "all" | UserRole;

type ReviewModalState =
  | { kind: "approve_doc"; company: AdminCompany }
  | { kind: "approve_no_doc"; company: AdminCompany }
  | { kind: "reject_or_revoke"; company: AdminCompany; mode: "reject" | "revoke" };

const STATUS_TABS: Array<{ key: FilterStatus; label: string }> = [
  { key: "all", label: "Alle" },
  { key: "pending", label: "Te controleren" },
  { key: "verified", label: "Goedgekeurd" },
];

const ROLE_TABS: Array<{ key: FilterRole; label: string }> = [
  { key: "all", label: "Alle rollen" },
  { key: "dealer", label: "Autobedrijven" },
  { key: "transporter", label: "Transporteurs" },
];

const TRANSPORTER_WARNING =
  "Controleer of dit echt een transportbedrijf is: na goedkeuring ziet dit account waar autobedrijven auto's laten ophalen.";

function formatDateNl(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}

export default function AdminCompaniesPage() {
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");
  const [roleFilter, setRoleFilter] = useState<FilterRole>("all");
  const [search, setSearch] = useState("");
  const [companies, setCompanies] = useState<AdminCompany[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Modal state voor goedkeuren / afwijzen / intrekken
  const [modal, setModal] = useState<ReviewModalState | null>(null);
  const [reason, setReason] = useState("");
  const [confirmNoDoc, setConfirmNoDoc] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const loadCompanies = useCallback(
    async (status: FilterStatus, role: FilterRole) => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams({
          status,
          limit: "100",
          offset: "0",
        });
        if (role !== "all") params.set("role", role);

        const res = await fetch(`/api/admin/companies?${params.toString()}`, {
          cache: "no-store",
        });
        if (res.status === 403) {
          setForbidden(true);
          setCompanies([]);
          setTotal(0);
          return;
        }
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(
            body?.error ?? "Kon bedrijven niet laden. Probeer het opnieuw."
          );
        }
        const data = (await res.json()) as {
          companies?: AdminCompany[];
          total?: number;
        };
        setForbidden(false);
        setCompanies(data.companies ?? []);
        setTotal(data.total ?? data.companies?.length ?? 0);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Kon bedrijven niet laden. Probeer het opnieuw."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadCompanies(statusFilter, roleFilter);
  }, [loadCompanies, statusFilter, roleFilter]);

  const openApproveModal = (company: AdminCompany) => {
    setModalError(null);
    setConfirmNoDoc(false);
    setReason("");
    if (company.document && company.document.status === "pending") {
      setModal({ kind: "approve_doc", company });
    } else {
      setModal({ kind: "approve_no_doc", company });
    }
  };

  const openRejectOrRevokeModal = (
    company: AdminCompany,
    mode: "reject" | "revoke"
  ) => {
    setModalError(null);
    setReason("");
    setConfirmNoDoc(false);
    setModal({ kind: "reject_or_revoke", company, mode });
  };

  const closeModal = () => {
    if (submitting) return;
    setModal(null);
    setModalError(null);
    setReason("");
    setConfirmNoDoc(false);
  };

  const handleConfirmReview = async () => {
    if (!modal) return;
    setModalError(null);
    setFeedback(null);

    const { company } = modal;
    let payload:
      | { verified: true; document_id: string }
      | { verified: true; without_document: true }
      | { verified: false; reason: string; document_id?: string };

    if (modal.kind === "approve_doc") {
      if (!company.document) {
        setModalError("Bewijsstuk ontbreekt. Ververs de lijst.");
        return;
      }
      payload = { verified: true, document_id: company.document.id };
    } else if (modal.kind === "approve_no_doc") {
      if (!confirmNoDoc) {
        setModalError(
          "Bevestig eerst dat u dit bedrijf zonder bewijsstuk wilt goedkeuren."
        );
        return;
      }
      payload = { verified: true, without_document: true };
    } else {
      const trimmedReason = reason.trim();
      if (!trimmedReason) {
        setModalError("Vul een reden in voor de afwijzing of intrekking.");
        return;
      }
      payload = {
        verified: false,
        reason: trimmedReason,
        ...(company.document?.status === "pending"
          ? { document_id: company.document.id }
          : {}),
      };
    }

    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/admin/companies/${encodeURIComponent(company.id)}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const body = (await res.json().catch(() => null)) as {
        id?: string;
        is_verified?: boolean;
        error?: string;
        code?: string;
      } | null;

      if (res.status === 403 && body?.code === "admin_only") {
        setForbidden(true);
        setModal(null);
        return;
      }

      if (res.status === 409 || body?.code === "document_changed") {
        setModal(null);
        setFeedback({
          type: "error",
          text:
            body?.error ??
            "Dit bewijsstuk is intussen vervangen of al beoordeeld. De lijst is ververst.",
        });
        await loadCompanies(statusFilter, roleFilter);
        return;
      }

      if (!res.ok) {
        throw new Error(
          body?.error ?? "Bijwerken van verificatiestatus is mislukt."
        );
      }

      const displayName =
        company.company_name || company.email || ROLE_LABELS[company.role];
      setModal(null);
      setFeedback({
        type: "success",
        text:
          modal.kind === "reject_or_revoke"
            ? modal.mode === "revoke"
              ? `Goedkeuring van ${displayName} is ingetrokken.`
              : `Aanvraag van ${displayName} is afgewezen.`
            : `${displayName} is goedgekeurd.`,
      });
      await loadCompanies(statusFilter, roleFilter);
    } catch (err) {
      setModalError(
        err instanceof Error
          ? err.message
          : "Bijwerken van verificatiestatus is mislukt."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter((c) => {
      const hay = `${c.company_name} ${c.contact_name} ${c.email ?? ""} ${
        c.kvk_number ?? ""
      } ${c.vat_number ?? ""} ${c.city ?? ""} ${c.country_code} ${
        ROLE_LABELS[c.role]
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [companies, search]);

  if (forbidden) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 lg:px-8">
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[10px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
            Geen toegang
          </h1>
          <p className="text-[13px] text-[var(--text-secondary)]">
            Deze beheerpagina is alleen toegankelijk voor EuroDeck-beheerders.
          </p>
          <div className="pt-2">
            <Link
              href="/map"
              className="inline-flex h-10 items-center rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Terug naar kaart
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 lg:px-8 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
            <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
              Beheer — Bedrijven controleren
            </h1>
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Controleer bedrijfsgegevens en bewijsstukken van autobedrijven en
            transporteurs vóór goedkeuring.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadCompanies(statusFilter, roleFilter)}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[var(--text-secondary)] ${
              loading ? "animate-spin" : ""
            }`}
          />
          Vernieuwen
        </button>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {/* Status filter */}
          <div className="flex items-center gap-1">
            {STATUS_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setStatusFilter(t.key)}
                className={`h-8 shrink-0 rounded-[8px] border px-3 text-[12px] font-medium transition-colors ${
                  statusFilter === t.key
                    ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <span className="hidden h-4 w-px bg-[var(--border-subtle)] sm:inline-block" />

          {/* Role filter */}
          <div className="flex items-center gap-1">
            {ROLE_TABS.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRoleFilter(r.key)}
                className={`h-8 shrink-0 rounded-[8px] border px-3 text-[12px] font-medium transition-colors ${
                  roleFilter === r.key
                    ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
            {total} totaal
          </span>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Zoek bedrijf, e-mail, KvK, btw of land..."
            className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-[8px] border px-3.5 py-2.5 text-[13px] ${
            feedback.type === "success"
              ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
              : "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3.5 py-2.5 text-[13px] text-[var(--status-danger)]">
          {errorMsg}
        </div>
      )}

      {/* List */}
      {loading ? (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center justify-between p-4">
              <div className="h-4 w-56 animate-pulse rounded bg-[var(--bg-elevated)]" />
              <div className="h-8 w-28 animate-pulse rounded bg-[var(--bg-elevated)]" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
          <p className="text-[14px] font-medium text-[var(--text-primary)]">
            Geen bedrijven gevonden
          </p>
          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
            Er zijn geen bedrijven binnen de gekozen filters.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">Bedrijf &amp; rol</th>
                  <th className="px-4 py-2.5">KvK / Btw / Land</th>
                  <th className="px-4 py-2.5">Bewijsstuk</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Acties</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((c) => {
                  const RoleIcon = c.role === "transporter" ? Truck : Building2;
                  const doc = c.document;
                  return (
                    <tr
                      key={c.id}
                      className="align-top transition-colors hover:bg-[var(--bg-elevated)]/40"
                    >
                      <td className="px-4 py-3.5 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {c.company_name || "Onbekend bedrijf"}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                            <RoleIcon className="h-3 w-3" strokeWidth={1.75} />
                            {ROLE_LABELS[c.role]}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {[c.contact_name, c.email, c.phone]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </div>
                        <div className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                          Aangemeld: {formatDateNl(c.created_at)}
                        </div>
                        {c.role === "transporter" && !c.is_verified && (
                          <div className="mt-1.5 flex items-start gap-1.5 rounded-[6px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-2.5 py-1.5 text-[11px] leading-snug text-[var(--status-warning)] max-w-md">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <span>{TRANSPORTER_WARNING}</span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-[12px] space-y-0.5">
                        <div className="tabular-nums text-[var(--text-primary)]">
                          <span className="text-[var(--text-secondary)]">
                            KvK:{" "}
                          </span>
                          {c.kvk_number || "—"}
                        </div>
                        <div className="tabular-nums text-[var(--text-primary)]">
                          <span className="text-[var(--text-secondary)]">
                            Btw:{" "}
                          </span>
                          {c.vat_number || "—"}
                        </div>
                        <div className="text-[var(--text-secondary)]">
                          {c.city
                            ? `${c.city} (${c.country_code})`
                            : c.country_code}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-[12px] space-y-1.5">
                        {doc ? (
                          <>
                            <div className="max-w-[200px] truncate font-medium text-[var(--text-primary)]">
                              {doc.original_filename ?? "Bewijsstuk"}
                            </div>
                            <div className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                              {formatDateNl(doc.created_at)} ·{" "}
                              {doc.status === "pending"
                                ? "Nieuw / openstaand"
                                : doc.status === "approved"
                                ? "Goedgekeurd"
                                : "Afgewezen"}
                            </div>
                            {doc.status === "rejected" && doc.rejection_reason && (
                              <div className="max-w-[220px] text-[11px] text-[var(--status-danger)]">
                                Reden: {doc.rejection_reason}
                              </div>
                            )}
                            {doc.file_available ? (
                              <a
                                href={`/api/admin/companies/${encodeURIComponent(
                                  c.id
                                )}/document`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                              >
                                Bewijs bekijken
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span className="block text-[11px] text-[var(--text-secondary)]">
                                Bestand niet meer beschikbaar
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[var(--text-secondary)]">
                            Geen bewijsstuk
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {c.is_verified ? (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--status-available)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-available)]" />
                            Goedgekeurd
                          </span>
                        ) : doc?.status === "rejected" ? (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--status-danger)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-danger)]" />
                            Afgewezen
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--status-warning)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-warning)]" />
                            Te controleren
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {c.is_verified ? (
                            <button
                              type="button"
                              onClick={() => openRejectOrRevokeModal(c, "revoke")}
                              className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-[12px] font-semibold text-[var(--text-secondary)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Intrekken
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => openApproveModal(c)}
                                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-3 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Goedkeuren
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openRejectOrRevokeModal(c, "reject")
                                }
                                className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-[12px] font-semibold text-[var(--text-secondary)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Afwijzen
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Cards */}
          <div className="space-y-3 lg:hidden">
            {filtered.map((c) => {
              const RoleIcon = c.role === "transporter" ? Truck : Building2;
              const doc = c.document;
              return (
                <div
                  key={c.id}
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                          {c.company_name || "Onbekend bedrijf"}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-[5px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          <RoleIcon className="h-3 w-3" />
                          {ROLE_LABELS[c.role]}
                        </span>
                      </div>
                      <div className="text-[12px] text-[var(--text-secondary)]">
                        {[c.contact_name, c.email].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    {c.is_verified ? (
                      <span className="shrink-0 text-[11px] font-medium text-[var(--status-available)]">
                        Goedgekeurd
                      </span>
                    ) : doc?.status === "rejected" ? (
                      <span className="shrink-0 text-[11px] font-medium text-[var(--status-danger)]">
                        Afgewezen
                      </span>
                    ) : (
                      <span className="shrink-0 text-[11px] font-medium text-[var(--status-warning)]">
                        Te controleren
                      </span>
                    )}
                  </div>

                  {c.role === "transporter" && !c.is_verified && (
                    <div className="flex items-start gap-1.5 rounded-[8px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-3 py-2 text-[11px] leading-snug text-[var(--status-warning)]">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{TRANSPORTER_WARNING}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-[11px] tabular-nums">
                    <div>
                      <span className="text-[var(--text-secondary)]">KvK: </span>
                      <span className="text-[var(--text-primary)]">
                        {c.kvk_number || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">Btw: </span>
                      <span className="text-[var(--text-primary)]">
                        {c.vat_number || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">
                        Land:{" "}
                      </span>
                      <span className="text-[var(--text-primary)]">
                        {c.city
                          ? `${c.city} (${c.country_code})`
                          : c.country_code}
                      </span>
                    </div>
                    <div>
                      <span className="text-[var(--text-secondary)]">
                        Datum:{" "}
                      </span>
                      <span className="text-[var(--text-primary)]">
                        {formatDateNl(c.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[12px]">
                    <span className="truncate text-[var(--text-secondary)]">
                      {doc
                        ? doc.original_filename ?? "Geüpload bewijsstuk"
                        : "Geen bewijsstuk"}
                    </span>
                    {doc?.file_available && (
                      <a
                        href={`/api/admin/companies/${encodeURIComponent(
                          c.id
                        )}/document`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                      >
                        Bewijs bekijken
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  {c.is_verified ? (
                    <button
                      type="button"
                      onClick={() => openRejectOrRevokeModal(c, "revoke")}
                      className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 text-[13px] font-semibold text-[var(--text-secondary)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                    >
                      <XCircle className="h-4 w-4" />
                      Intrekken
                    </button>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openApproveModal(c)}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-3 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)]"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Goedkeuren
                      </button>
                      <button
                        type="button"
                        onClick={() => openRejectOrRevokeModal(c, "reject")}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-[13px] font-semibold text-[var(--text-secondary)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                      >
                        <XCircle className="h-4 w-4" />
                        Afwijzen
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Confirmation / Review Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-[460px] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                  {modal.kind === "approve_doc"
                    ? "Bedrijf goedkeuren"
                    : modal.kind === "approve_no_doc"
                    ? "Goedkeuren zonder bewijsstuk"
                    : modal.mode === "revoke"
                    ? "Goedkeuring intrekken"
                    : "Bedrijf afwijzen"}
                </h2>
                <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                  {modal.company.company_name || modal.company.email} ·{" "}
                  {ROLE_LABELS[modal.company.role]} ({modal.company.country_code})
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Sluiten"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-[12px] space-y-1 tabular-nums">
              <div>
                <span className="text-[var(--text-secondary)]">KvK: </span>
                <span className="text-[var(--text-primary)]">
                  {modal.company.kvk_number || "—"}
                </span>
              </div>
              <div>
                <span className="text-[var(--text-secondary)]">Btw: </span>
                <span className="text-[var(--text-primary)]">
                  {modal.company.vat_number || "—"}
                </span>
              </div>
              {modal.company.document && (
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="truncate text-[var(--text-secondary)]">
                    Bewijs:{" "}
                    <span className="text-[var(--text-primary)]">
                      {modal.company.document.original_filename ?? "Bestand"}
                    </span>
                  </span>
                  {modal.company.document.file_available && (
                    <a
                      href={`/api/admin/companies/${encodeURIComponent(
                        modal.company.id
                      )}/document`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      Bewijs bekijken
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {modal.company.role === "transporter" &&
              (modal.kind === "approve_doc" ||
                modal.kind === "approve_no_doc") && (
                <div className="flex items-start gap-2 rounded-[8px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 p-3 text-[12px] leading-relaxed text-[var(--status-warning)]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{TRANSPORTER_WARNING}</span>
                </div>
              )}

            {modal.kind === "approve_no_doc" && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-[8px] border border-[var(--status-warning)]/40 bg-[var(--bg-canvas)] p-3 text-[12px] leading-relaxed text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={confirmNoDoc}
                  onChange={(e) => setConfirmNoDoc(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent-primary)]"
                />
                <span>
                  Er is geen openstaand bewijsstuk beschikbaar. Ik bevestig dat
                  ik dit bedrijf bewust zonder document wil goedkeuren.
                </span>
              </label>
            )}

            {modal.kind === "reject_or_revoke" && (
              <div>
                <label
                  htmlFor="admin-reject-reason"
                  className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
                >
                  Reden (verplicht — zichtbaar voor het bedrijf) *
                </label>
                <textarea
                  id="admin-reject-reason"
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Bijv. KvK-uittreksel is onleesbaar of komt niet overeen met de bedrijfsgegevens."
                  className="w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
            )}

            {modalError && (
              <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-[12px] text-[var(--status-danger)]">
                {modalError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={closeModal}
                className="h-10 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50"
              >
                Annuleren
              </button>
              <button
                type="button"
                disabled={
                  submitting ||
                  (modal.kind === "approve_no_doc" && !confirmNoDoc) ||
                  (modal.kind === "reject_or_revoke" && !reason.trim())
                }
                onClick={() => void handleConfirmReview()}
                className={`h-10 rounded-[8px] px-4 text-[13px] font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                  modal.kind === "reject_or_revoke"
                    ? "bg-[var(--status-danger)] hover:opacity-90"
                    : "bg-[var(--accent-primary)] hover:bg-[var(--accent-hover)]"
                }`}
              >
                {submitting
                  ? "Bezig..."
                  : modal.kind === "approve_doc"
                  ? "Goedkeuren"
                  : modal.kind === "approve_no_doc"
                  ? "Goedkeuren zonder bewijs"
                  : modal.mode === "revoke"
                  ? "Goedkeuring intrekken"
                  : "Afwijzen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
