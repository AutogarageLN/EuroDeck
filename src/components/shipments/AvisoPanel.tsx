"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, ExternalLink, Send } from "lucide-react";
import type { DocLang, ShipmentAvisoRow } from "@/types/database";

interface AvisoLocationInfo {
  id: string;
  name: string;
  timezone: string;
  aviso_hours: number | null;
  aviso_email: string | null;
  planning_url: string | null;
  pickup_code_required: boolean;
  pickup_code_hint: string | null;
}

interface AvisoPrefillResponse {
  suggested_recipients: string[];
  location: AvisoLocationInfo | null;
  authorization: {
    document_id: string;
    doc_number: string;
    truck_plate: string | null;
    driver_full_name: string | null;
  } | null;
  avisos: ShipmentAvisoRow[];
}

interface AvisoPanelProps {
  shipmentId: string;
  pickupCountry: string;
  pickupContactEmail?: string | null;
  isDemoMode: boolean;
  defaultOpen?: boolean;
}

function defaultTomorrowLocalInput(): string {
  const d = new Date(Date.now() + 26 * 3600 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00`;
}

function defaultLangForCountry(cc: string): DocLang {
  const u = cc.toUpperCase();
  if (u === "DE" || u === "AT" || u === "CH") return "de";
  if (u === "NL" || u === "BE") return "nl";
  return "en";
}

function formatUtcShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}`;
}

export function AvisoPanel({
  shipmentId,
  pickupCountry,
  pickupContactEmail,
  isDemoMode,
  defaultOpen = false,
}: AvisoPanelProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);

  const [locationInfo, setLocationInfo] = useState<AvisoLocationInfo | null>(
    null
  );
  const [avisos, setAvisos] = useState<ShipmentAvisoRow[]>([]);
  const [planningUrl, setPlanningUrl] = useState<string | null>(null);

  const [plannedPickupLocal, setPlannedPickupLocal] = useState<string>("");
  const [language, setLanguage] = useState<DocLang>(() =>
    defaultLangForCountry(pickupCountry)
  );
  const [recipientsText, setRecipientsText] = useState(
    pickupContactEmail ?? ""
  );
  const [truckPlate, setTruckPlate] = useState("");
  const [driverFullName, setDriverFullName] = useState("");
  const [note, setNote] = useState("");

  const [sending, setSending] = useState(false);
  const [warning409, setWarning409] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    setPlannedPickupLocal(defaultTomorrowLocalInput());
  }, []);

  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  const loadPrefill = useCallback(async () => {
    if (isDemoMode || shipmentId.startsWith("demo-")) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/shipments/${shipmentId}/aviso`);
      if (!res.ok) return;
      const data = (await res.json()) as AvisoPrefillResponse;
      setLocationInfo(data.location ?? null);
      setPlanningUrl(data.location?.planning_url ?? null);
      setAvisos(data.avisos ?? []);
      if (data.suggested_recipients?.length > 0) {
        setRecipientsText((prev) =>
          prev.trim() ? prev : data.suggested_recipients.join(", ")
        );
      }
      if (data.authorization?.truck_plate) {
        setTruckPlate((prev) =>
          prev.trim() ? prev : data.authorization?.truck_plate ?? ""
        );
      }
      if (data.authorization?.driver_full_name) {
        setDriverFullName((prev) =>
          prev.trim() ? prev : data.authorization?.driver_full_name ?? ""
        );
      }
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, shipmentId]);

  useEffect(() => {
    if (open) {
      void loadPrefill();
    }
  }, [open, loadPrefill]);

  const submitAviso = async (force: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!force) setWarning409(null);

    if (!plannedPickupLocal) {
      setErrorMsg("Kies een geplande ophaaldatum en -tijd.");
      return;
    }

    const plannedDate = new Date(plannedPickupLocal);
    if (Number.isNaN(plannedDate.getTime())) {
      setErrorMsg("Ongeldige datum of tijd.");
      return;
    }

    const recipients = recipientsText
      .split(/[,;\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    setSending(true);
    try {
      if (isDemoMode || shipmentId.startsWith("demo-")) {
        const toList =
          recipients.length > 0 ? recipients : ["dispatch@compound-demo.de"];
        const demoRow: ShipmentAvisoRow = {
          id: `demo-aviso-${Date.now()}`,
          shipment_id: shipmentId,
          location_id: null,
          authorization_document_id: null,
          sent_by: "demo-user-0000",
          language,
          recipients: toList,
          planned_pickup_at: plannedDate.toISOString(),
          truck_plate: truckPlate.trim() || null,
          driver_full_name: driverFullName.trim() || null,
          note: note.trim() || null,
          status: "sent",
          provider_message_id: "demo",
          error_message: null,
          created_at: new Date().toISOString(),
        };
        setAvisos((prev) => [demoRow, ...prev]);
        setWarning409(null);
        setSuccessMsg(
          `Aviso verzonden naar ${toList.join(", ")} (demo-modus).`
        );
        return;
      }

      const payload: Record<string, unknown> = {
        planned_pickup_at: plannedDate.toISOString(),
        language,
        force,
      };
      if (recipients.length > 0) payload.recipients = recipients;
      if (truckPlate.trim()) payload.truck_plate = truckPlate.trim().toUpperCase();
      if (driverFullName.trim()) payload.driver_full_name = driverFullName.trim();
      if (note.trim()) payload.note = note.trim();

      const res = await fetch(`/api/shipments/${shipmentId}/aviso`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = (await res.json().catch(() => null)) as {
        aviso_id?: string;
        recipients?: string[];
        planning_url?: string | null;
        error?: string;
        code?: string;
      } | null;

      if (
        res.status === 409 &&
        (body?.code === "aviso_too_late" || body?.code === "location_closed")
      ) {
        setWarning409(
          body.error ??
            "Geplande tijd valt buiten openingstijden of aanmeldtermijn."
        );
        return;
      }

      if (!res.ok) {
        throw new Error(body?.error ?? "Versturen van aviso is mislukt.");
      }

      setWarning409(null);
      if (body?.planning_url) setPlanningUrl(body.planning_url);
      setSuccessMsg(
        `Aviso verzonden naar ${(body?.recipients ?? recipients).join(", ")}.`
      );
      await loadPrefill();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Kon aviso niet versturen."
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Aviso versturen (ophaling aanmelden)
          </h2>
          <p className="text-[12px] text-[var(--text-secondary)]">
            Meld geplande aankomst en chauffeur direct aan bij het ophaalpunt of
            de compound.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-[40px] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
        >
          {open ? "Sluiten" : "Aviso versturen"}
        </button>
      </div>

      {open && (
        <div className="space-y-3.5 border-t border-[var(--border-subtle)] pt-3.5">
          {loading && (
            <div className="text-[12px] text-[var(--text-secondary)]">
              Gegevens ophalen...
            </div>
          )}

          {locationInfo && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[12px]">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  {locationInfo.name}
                </span>
                {locationInfo.aviso_hours != null && (
                  <span className="ml-2 tabular-nums text-[var(--text-secondary)]">
                    · Aanmeldtermijn: {locationInfo.aviso_hours}u vooraf
                  </span>
                )}
              </div>
              {planningUrl && (
                <a
                  href={planningUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
                >
                  Tijdslot boeken <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Geplande ophaaltijd *
              </label>
              <input
                type="datetime-local"
                value={plannedPickupLocal}
                onChange={(e) => {
                  setPlannedPickupLocal(e.target.value);
                  setWarning409(null);
                }}
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Taal e-mail
              </label>
              <div className="grid grid-cols-3 gap-1">
                {(["nl", "de", "en"] as DocLang[]).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    className={`h-10 rounded-[8px] border text-[12px] font-semibold uppercase ${
                      language === lang
                        ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {lang}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Kenteken oprijwagen
              </label>
              <input
                type="text"
                value={truckPlate}
                onChange={(e) => setTruckPlate(e.target.value.toUpperCase())}
                placeholder="V-123-AB"
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] font-semibold tabular-nums uppercase text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Ontvanger(s) e-mail (komma-gescheiden)
              </label>
              <input
                type="text"
                value={recipientsText}
                onChange={(e) => setRecipientsText(e.target.value)}
                placeholder="dispatch@compound.de"
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
                Naam chauffeur
              </label>
              <input
                type="text"
                value={driverFullName}
                onChange={(e) => setDriverFullName(e.target.value)}
                placeholder="Mark van Dijk"
                className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[12px] text-[var(--text-secondary)]">
              Notitie voor ophaalpunt (optioneel)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Bijv. aankomst tussen 10:00 en 11:00"
              className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {/* 409 Timing / Closed Warning with "Toch versturen" (force: true) */}
          {warning409 && (
            <div className="rounded-[8px] border border-[var(--status-warning)]/50 bg-[var(--status-warning)]/10 p-3.5 space-y-2.5">
              <div className="flex items-start gap-2 text-[12px] text-[var(--status-warning)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{warning409}</span>
              </div>
              <button
                type="button"
                disabled={sending}
                onClick={() => void submitAviso(true)}
                className="min-h-[40px] rounded-[8px] bg-[var(--status-warning)] px-4 text-[12px] font-semibold text-[#18181B]"
              >
                {sending ? "Versturen..." : "Toch versturen"}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-[12px] text-[var(--status-danger)]">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--status-available)]/40 bg-[var(--status-available)]/10 px-3 py-2 text-[12px] text-[var(--status-available)]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5" />
                {successMsg}
              </span>
              {planningUrl && (
                <a
                  href={planningUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold underline"
                >
                  Open tijdslot-portaal <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={sending}
            onClick={() => void submitAviso(false)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? "Versturen..." : "Aviso versturen"}
          </button>

          {/* Aviso History */}
          {avisos.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] pt-3 space-y-2">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                Verstuurde aviso&apos;s ({avisos.length})
              </div>
              <div className="divide-y divide-[var(--border-subtle)] rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[12px]">
                {avisos.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                  >
                    <div>
                      <div className="font-medium tabular-nums text-[var(--text-primary)]">
                        Gepland: {formatUtcShort(a.planned_pickup_at)} ·{" "}
                        {a.language.toUpperCase()}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        Naar: {a.recipients.join(", ")}
                      </div>
                    </div>
                    <span
                      className={`rounded-[6px] px-2 py-0.5 text-[11px] font-medium ${
                        a.status === "sent"
                          ? "bg-[var(--status-available)]/15 text-[var(--status-available)]"
                          : "bg-[var(--status-danger)]/15 text-[var(--status-danger)]"
                      }`}
                    >
                      {a.status === "sent" ? "Verzonden" : "Mislukt"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
