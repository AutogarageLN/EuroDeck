"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type { AdminTransporter } from "@/types/database";

type FilterStatus = "all" | "pending" | "verified";

const STATUS_TABS: Array<{ key: FilterStatus; label: string }> = [
  { key: "all", label: "Alle" },
  { key: "pending", label: "Te controleren" },
  { key: "verified", label: "Geverifieerd" },
];

function formatDateNl(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()}`;
}

export default function AdminTransportersPage() {
  const [statusFilter, setStatusFilter] = useState<FilterStatus>("all");
  const [search, setSearch] = useState("");
  const [transporters, setTransporters] = useState<AdminTransporter[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadTransporters = useCallback(async (filter: FilterStatus) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/admin/transporters?status=${encodeURIComponent(filter)}&limit=100&offset=0`,
        { cache: "no-store" }
      );
      if (res.status === 403) {
        setForbidden(true);
        setTransporters([]);
        setTotal(0);
        return;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error ?? "Kon transporteurs niet laden. Probeer het opnieuw."
        );
      }
      const data = (await res.json()) as {
        transporters?: AdminTransporter[];
        total?: number;
      };
      setForbidden(false);
      setTransporters(data.transporters ?? []);
      setTotal(data.total ?? data.transporters?.length ?? 0);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Kon transporteurs niet laden. Probeer het opnieuw."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTransporters(statusFilter);
  }, [loadTransporters, statusFilter]);

  const handleToggleVerify = async (transporter: AdminTransporter) => {
    const nextVerified = !transporter.is_verified;
    setFeedback(null);
    setBusyId(transporter.id);
    try {
      const res = await fetch(
        `/api/admin/transporters/${encodeURIComponent(transporter.id)}/verify`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ verified: nextVerified }),
        }
      );
      const body = (await res.json().catch(() => null)) as {
        id?: string;
        is_verified?: boolean;
        error?: string;
      } | null;
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      if (!res.ok) {
        throw new Error(
          body?.error ?? "Bijwerken van verificatiestatus is mislukt."
        );
      }

      const resolved = body?.is_verified ?? nextVerified;
      setTransporters((prev) => {
        const updated = prev.map((row) =>
          row.id === transporter.id ? { ...row, is_verified: resolved } : row
        );
        if (statusFilter === "pending") {
          return updated.filter((row) => !row.is_verified);
        }
        if (statusFilter === "verified") {
          return updated.filter((row) => row.is_verified);
        }
        return updated;
      });
      setFeedback({
        type: "success",
        text: resolved
          ? `${transporter.company_name || transporter.email || "Transporteur"} is geverifieerd.`
          : `Verificatie van ${transporter.company_name || transporter.email || "transporteur"} is ingetrokken.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Bijwerken van verificatiestatus is mislukt.",
      });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return transporters;
    return transporters.filter((t) => {
      const hay = `${t.company_name} ${t.contact_name} ${t.email ?? ""} ${
        t.kvk_number ?? ""
      } ${t.vat_number ?? ""} ${t.city ?? ""} ${t.country_code}`.toLowerCase();
      return hay.includes(q);
    });
  }, [transporters, search]);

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
              Terug naar Chauffeurs
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 lg:px-8 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
            <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
              Beheer — Transporteurs verifiëren
            </h1>
          </div>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Alleen geverifieerde transporteurs zien open ritten en kunnen bieden
            of accepteren.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadTransporters(statusFilter)}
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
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
          <span className="ml-2 text-[12px] tabular-nums text-[var(--text-secondary)]">
            {total} totaal
          </span>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Zoek bedrijf, e-mail, KvK of plaats..."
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
            Geen transporteurs gevonden
          </p>
          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
            Er zijn geen transporteurs binnen het gekozen filter.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                  <th className="px-4 py-2.5">Bedrijf &amp; contact</th>
                  <th className="px-4 py-2.5">KvK / BTW</th>
                  <th className="px-4 py-2.5">Locatie</th>
                  <th className="px-4 py-2.5">Aangemeld</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actie</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((t) => {
                  const busy = busyId === t.id;
                  return (
                    <tr
                      key={t.id}
                      className="transition-colors hover:bg-[var(--bg-elevated)]/50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[var(--text-primary)]">
                          {t.company_name || "Onbekend bedrijf"}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          {[t.contact_name, t.email, t.phone]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-[12px] text-[var(--text-secondary)]">
                        {[t.kvk_number, t.vat_number].filter(Boolean).join(" / ") ||
                          "—"}
                      </td>
                      <td className="px-4 py-3 text-[12px] text-[var(--text-primary)]">
                        {t.city
                          ? `${t.city} (${t.country_code})`
                          : t.country_code}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums text-[12px] text-[var(--text-secondary)]">
                        {formatDateNl(t.created_at)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {t.is_verified ? (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--status-available)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-available)]" />
                            Geverifieerd
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--status-warning)]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-warning)]" />
                            Te controleren
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleToggleVerify(t)}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[12px] font-semibold transition-colors disabled:opacity-50 ${
                            t.is_verified
                              ? "border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                              : "bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)]"
                          }`}
                        >
                          {t.is_verified ? (
                            <>
                              <XCircle className="h-3.5 w-3.5" />
                              {busy ? "Bezig..." : "Intrekken"}
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {busy ? "Bezig..." : "Verifiëren"}
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {filtered.map((t) => {
              const busy = busyId === t.id;
              return (
                <div
                  key={t.id}
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                        {t.company_name || "Onbekend bedrijf"}
                      </div>
                      <div className="text-[12px] text-[var(--text-secondary)]">
                        {[t.contact_name, t.email].filter(Boolean).join(" · ")}
                      </div>
                    </div>
                    {t.is_verified ? (
                      <span className="shrink-0 text-[11px] font-medium text-[var(--status-available)]">
                        Geverifieerd
                      </span>
                    ) : (
                      <span className="shrink-0 text-[11px] font-medium text-[var(--status-warning)]">
                        Te controleren
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] tabular-nums text-[var(--text-secondary)]">
                    <span>
                      {t.city
                        ? `${t.city} (${t.country_code})`
                        : t.country_code}
                    </span>
                    {(t.kvk_number || t.vat_number) && (
                      <span>
                        {[t.kvk_number, t.vat_number]
                          .filter(Boolean)
                          .join(" / ")}
                      </span>
                    )}
                    <span>{formatDateNl(t.created_at)}</span>
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleVerify(t)}
                    className={`flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-[8px] px-4 text-[13px] font-semibold transition-colors disabled:opacity-50 ${
                      t.is_verified
                        ? "border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                        : "bg-[var(--accent-primary)] text-white hover:bg-[var(--accent-hover)]"
                    }`}
                  >
                    {t.is_verified
                      ? busy
                        ? "Bezig..."
                        : "Verificatie intrekken"
                      : busy
                      ? "Bezig..."
                      : "Verifiëren"}
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
