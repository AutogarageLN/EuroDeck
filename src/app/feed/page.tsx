"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileCheck2,
  FileWarning,
  FileX2,
  Gavel,
  Loader2,
  MapPin,
  MapPinOff,
  PackageCheck,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { notifyFeedSeen } from "@/components/lib/feed-events";
import { isSupabaseConfigured } from "@/components/lib/supabase-browser";
import type {
  FeedItem,
  FeedReminder,
  FeedReminderType,
  FeedUpdateType,
} from "@/types/database";

const FEED_LIMIT = 30;
const REFRESH_INTERVAL_MS = 60_000;

const timeFormatter = new Intl.DateTimeFormat("nl-NL", {
  hour: "2-digit",
  minute: "2-digit",
});

const dayKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const dayLabelFormatter = new Intl.DateTimeFormat("nl-NL", {
  weekday: "long",
  day: "numeric",
  month: "long",
});

function getDayGroupLabel(iso: string, now: Date): { key: string; label: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { key: "other", label: "Overig" };

  const key = dayKeyFormatter.format(d);
  const todayKey = dayKeyFormatter.format(now);
  if (key === todayKey) return { key, label: "Vandaag" };

  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (key === dayKeyFormatter.format(yesterday)) {
    return { key, label: "Gisteren" };
  }

  const raw = dayLabelFormatter.format(d);
  return {
    key,
    label: raw.charAt(0).toUpperCase() + raw.slice(1),
  };
}

function formatTimeNl(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return timeFormatter.format(d);
}

const UPDATE_ICONS: Record<FeedUpdateType, LucideIcon> = {
  shipment_accepted: CheckCircle2,
  shipment_loaded: Truck,
  shipment_delivered: PackageCheck,
  offer_received: Gavel,
  driver_available: MapPin,
  offer_accepted: CheckCircle2,
  offer_rejected: XCircle,
  shipment_cancelled: XCircle,
  authorization_ready: FileCheck2,
  authorization_revoked: FileX2,
  shipment_new: Sparkles,
  aviso_sent: CalendarClock,
  company_approved: ShieldCheck,
  company_rejected: ShieldAlert,
};

const REMINDER_ICONS: Record<FeedReminderType, LucideIcon> = {
  offers_waiting: Gavel,
  no_transporter: AlertTriangle,
  authorization_missing: FileWarning,
  aviso_missing: CalendarClock,
  pickup_due: Clock,
  dropoff_due: Clock,
  availability_expired: MapPinOff,
};

function updateToneClass(type: FeedUpdateType): string {
  switch (type) {
    case "shipment_delivered":
    case "offer_accepted":
    case "company_approved":
    case "authorization_ready":
      return "text-[var(--status-available)]";
    case "shipment_cancelled":
    case "authorization_revoked":
    case "company_rejected":
      return "text-[var(--status-danger)]";
    case "offer_received":
    case "shipment_new":
    case "shipment_accepted":
      return "text-[var(--accent-primary)]";
    default:
      return "text-[var(--text-secondary)]";
  }
}

interface FeedResponse {
  updates?: FeedItem[];
  reminders?: FeedReminder[];
  next_cursor?: string | null;
  error?: string;
}

export default function FeedPage() {
  const supabaseReady = isSupabaseConfigured();

  const [reminders, setReminders] = useState<FeedReminder[]>([]);
  const [updates, setUpdates] = useState<FeedItem[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(supabaseReady);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Bewaar welke updates tijdens dit paginabezoek `is_new` waren, zodat de stippen
  // blijven staan tot de pagina opnieuw wordt geopend.
  const initialNewIdsRef = useRef<Set<string>>(new Set());
  const lastMarkedSeenAtRef = useRef<string | null>(null);
  const hasLoadedRef = useRef(false);
  const fetchingFirstRef = useRef(false);

  const markSeen = useCallback(async (seenAt: string) => {
    if (!seenAt || lastMarkedSeenAtRef.current === seenAt) return;
    lastMarkedSeenAtRef.current = seenAt;
    try {
      const res = await fetch("/api/feed/seen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seen_at: seenAt }),
      });
      if (res.ok) {
        notifyFeedSeen();
      } else {
        lastMarkedSeenAtRef.current = null;
      }
    } catch {
      lastMarkedSeenAtRef.current = null;
    }
  }, []);

  const fetchFirstPage = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!supabaseReady) {
        setLoading(false);
        return;
      }
      if (fetchingFirstRef.current) return;
      fetchingFirstRef.current = true;

      const silent = Boolean(opts?.silent && hasLoadedRef.current);
      if (!silent) {
        if (hasLoadedRef.current) setRefreshing(true);
        else setLoading(true);
      }

      try {
        const res = await fetch(`/api/feed?limit=${FEED_LIMIT}`, {
          cache: "no-store",
        });
        const data = (await res.json().catch(() => null)) as FeedResponse | null;
        if (!res.ok) {
          throw new Error(
            data?.error ?? "Kon updates niet laden. Probeer het opnieuw."
          );
        }

        const freshUpdates = Array.isArray(data?.updates) ? data.updates : [];
        const freshReminders = Array.isArray(data?.reminders)
          ? data.reminders
          : [];
        const freshCursor = data?.next_cursor ?? null;

        // Bewaar nieuwe ID's voor dit bezoek zodat stippen niet direct verdwijnen
        for (const item of freshUpdates) {
          if (item.is_new) initialNewIdsRef.current.add(item.id);
        }

        const decoratedFresh = freshUpdates.map((item) => ({
          ...item,
          is_new: item.is_new || initialNewIdsRef.current.has(item.id),
        }));

        setReminders(freshReminders);
        setUpdates((prev) => {
          if (!hasLoadedRef.current || prev.length <= FEED_LIMIT) {
            setNextCursor(freshCursor);
            return decoratedFresh;
          }
          // Gebruiker heeft al "Meer laden" gebruikt: voeg nieuwste pagina samen met oudere pagina's
          const seen = new Set(decoratedFresh.map((u) => u.id));
          const older = prev.filter((u) => !seen.has(u.id));
          return [...decoratedFresh, ...older];
        });
        setErrorMsg(null);
        hasLoadedRef.current = true;

        // Markeer nieuwste bericht als gezien (niet bij een lege lijst)
        if (freshUpdates.length > 0 && freshUpdates[0]?.at) {
          void markSeen(freshUpdates[0].at);
        }
      } catch (err) {
        if (!silent) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Kon updates niet laden. Probeer het opnieuw."
          );
        }
      } finally {
        fetchingFirstRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [supabaseReady, markSeen]
  );

  // Eerste keer laden
  useEffect(() => {
    void fetchFirstPage();
  }, [fetchFirstPage]);

  // Ververs bij terugkeer naar het tabblad én elke 60 seconden zolang zichtbaar
  useEffect(() => {
    if (!supabaseReady) return;

    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") {
        void fetchFirstPage({ silent: true });
      }
    };

    const interval = setInterval(refreshIfVisible, REFRESH_INTERVAL_MS);
    window.addEventListener("focus", refreshIfVisible);
    document.addEventListener("visibilitychange", refreshIfVisible);

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", refreshIfVisible);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [supabaseReady, fetchFirstPage]);

  const handleLoadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/feed?limit=${FEED_LIMIT}&cursor=${encodeURIComponent(nextCursor)}`,
        { cache: "no-store" }
      );
      const data = (await res.json().catch(() => null)) as FeedResponse | null;
      if (!res.ok) {
        throw new Error(
          data?.error ?? "Kon oudere berichten niet laden. Probeer het opnieuw."
        );
      }

      const more = Array.isArray(data?.updates) ? data.updates : [];
      for (const item of more) {
        if (item.is_new) initialNewIdsRef.current.add(item.id);
      }

      setUpdates((prev) => {
        const existing = new Set(prev.map((u) => u.id));
        const unique = more
          .filter((u) => !existing.has(u.id))
          .map((item) => ({
            ...item,
            is_new: item.is_new || initialNewIdsRef.current.has(item.id),
          }));
        return [...prev, ...unique];
      });
      setNextCursor(data?.next_cursor ?? null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Kon oudere berichten niet laden. Probeer het opnieuw."
      );
    } finally {
      setLoadingMore(false);
    }
  };

  const groupedUpdates = useMemo(() => {
    const now = new Date();
    const groups: Array<{ key: string; label: string; items: FeedItem[] }> = [];
    const byKey = new Map<
      string,
      { key: string; label: string; items: FeedItem[] }
    >();

    for (const item of updates) {
      const { key, label } = getDayGroupLabel(item.at, now);
      let group = byKey.get(key);
      if (!group) {
        group = { key, label, items: [] };
        byKey.set(key, group);
        groups.push(group);
      }
      group.items.push(item);
    }
    return groups;
  }, [updates]);

  const isEmpty = reminders.length === 0 && updates.length === 0;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-[18px] font-semibold text-[var(--text-primary)]">
            Updates
          </h1>
          <p className="mt-0.5 text-[13px] text-[var(--text-secondary)]">
            Automatische updates en herinneringen over je ritten en account.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchFirstPage()}
          disabled={loading || refreshing}
          className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[var(--text-secondary)] ${
              loading || refreshing ? "animate-spin" : ""
            }`}
          />
          Vernieuwen
        </button>
      </div>

      {errorMsg && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-4 py-3 text-[13px] text-[var(--status-danger)]">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => void fetchFirstPage()}
            className="h-8 rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
          >
            Opnieuw proberen
          </button>
        </div>
      )}

      {loading ? (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-start gap-3 p-4">
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-[8px] bg-[var(--bg-elevated)]" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-56 animate-pulse rounded bg-[var(--bg-elevated)]" />
                <div className="h-3 w-72 animate-pulse rounded bg-[var(--bg-elevated)]" />
              </div>
            </div>
          ))}
        </div>
      ) : isEmpty && !errorMsg ? (
        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
            <Bell className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <p className="text-[14px] font-medium text-[var(--text-primary)]">
            Nog geen berichten. Updates over je ritten verschijnen hier vanzelf.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Herinneringen */}
          {reminders.length > 0 && (
            <section className="space-y-2.5" aria-label="Herinneringen">
              <div className="flex items-center justify-between">
                <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Herinneringen
                </h2>
                <span className="text-[12px] tabular-nums text-[var(--text-secondary)]">
                  {reminders.length}
                </span>
              </div>

              <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                {reminders.map((rem) => {
                  const Icon = REMINDER_ICONS[rem.type] ?? Clock;
                  const rowInner = (
                    <div
                      className={`flex items-start gap-3.5 px-4 py-3.5 ${
                        rem.is_late
                          ? "border-l-2 border-l-[var(--status-warning)] bg-[var(--status-warning)]/[0.06]"
                          : "border-l-2 border-l-transparent"
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border ${
                          rem.is_late
                            ? "border-[var(--status-warning)]/40 bg-[var(--status-warning)]/15 text-[var(--status-warning)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                        }`}
                      >
                        <Icon className="h-4 w-4" strokeWidth={1.75} />
                      </div>

                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                            {rem.title}
                          </span>
                          {rem.is_late && (
                            <span className="rounded-[5px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-warning)]">
                              Te laat
                            </span>
                          )}
                        </div>
                        {rem.body && (
                          <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
                            {rem.body}
                          </p>
                        )}
                      </div>

                      {rem.href && (
                        <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                      )}
                    </div>
                  );

                  return (
                    <li key={rem.id}>
                      {rem.href ? (
                        <Link
                          href={rem.href}
                          className="block transition-colors hover:bg-[var(--bg-elevated)]/60"
                        >
                          {rowInner}
                        </Link>
                      ) : (
                        <div>{rowInner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Updates per dag */}
          {updates.length > 0 && (
            <section className="space-y-4" aria-label="Updates">
              <h2 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Updates
              </h2>

              <div className="space-y-4">
                {groupedUpdates.map((group) => (
                  <div key={group.key} className="space-y-2">
                    <h3 className="text-[12px] font-medium text-[var(--text-secondary)]">
                      {group.label}
                    </h3>

                    <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                      {group.items.map((item) => {
                        const Icon = UPDATE_ICONS[item.type] ?? Bell;
                        const rowInner = (
                          <div className="flex items-start gap-3.5 px-4 py-3.5">
                            <div
                              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] ${updateToneClass(
                                item.type
                              )}`}
                            >
                              <Icon className="h-4 w-4" strokeWidth={1.75} />
                            </div>

                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2">
                                {item.is_new && (
                                  <span
                                    aria-label="Nieuw bericht"
                                    className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)]"
                                  />
                                )}
                                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                                  {item.title}
                                </span>
                              </div>
                              {item.body && (
                                <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
                                  {item.body}
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-2 pt-0.5">
                              <span className="text-[11px] tabular-nums text-[var(--text-secondary)]">
                                {formatTimeNl(item.at)}
                              </span>
                              {item.href && (
                                <ChevronRight className="h-4 w-4 text-[var(--text-secondary)]" />
                              )}
                            </div>
                          </div>
                        );

                        return (
                          <li key={item.id}>
                            {item.href ? (
                              <Link
                                href={item.href}
                                className="block transition-colors hover:bg-[var(--bg-elevated)]/60"
                              >
                                {rowInner}
                              </Link>
                            ) : (
                              <div>{rowInner}</div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>

              {nextCursor && (
                <div className="pt-1 text-center">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void handleLoadMore()}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-50"
                  >
                    {loadingMore && (
                      <Loader2 className="h-4 w-4 animate-spin text-[var(--text-secondary)]" />
                    )}
                    {loadingMore ? "Laden..." : "Meer laden"}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
