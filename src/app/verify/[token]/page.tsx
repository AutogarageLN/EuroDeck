"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, Moon, ShieldAlert, Sun, XCircle } from "lucide-react";
import { EuroDeckLogo } from "@/components/brand/EuroDeckLogo";
import { formatLicensePlate } from "@/components/lib/format-plate";
import { useTheme } from "@/components/theme/ThemeProvider";
import type {
  AuthorizationVerification,
  AuthorizationVerificationStatus,
  DocLang,
} from "@/types/database";

const COPY: Record<
  DocLang,
  {
    pageTitle: string;
    loading: string;
    statuses: Record<
      AuthorizationVerificationStatus,
      { title: string; subtitle: string }
    >;
    fields: {
      docNumber: string;
      reference: string;
      driver: string;
      truckPlate: string;
      vehicle: string;
      vehiclePlate: string;
      vinLast6: string;
      principal: string;
      carrier: string;
      pickup: string;
      idCheck: string;
      validUntil: string;
      scans: string;
    };
    privacyFooter: string;
  }
> = {
  nl: {
    pageTitle: "Verificatie afhaalmachtiging",
    loading: "Machtiging controleren...",
    statuses: {
      valid: {
        title: "Geldige afhaalmachtiging",
        subtitle: "Chauffeur is gemachtigd om dit voertuig op te halen.",
      },
      expired: {
        title: "Machtiging verlopen",
        subtitle: "De geldigheidsdatum van deze machtiging is verstreken.",
      },
      revoked: {
        title: "Machtiging ingetrokken",
        subtitle:
          "De opdrachtgever heeft deze afhaalmachtiging ongeldig verklaard.",
      },
      cancelled: {
        title: "Rit geannuleerd",
        subtitle: "De onderliggende transportopdracht is geannuleerd.",
      },
      already_collected: {
        title: "Voertuig al opgehaald",
        subtitle: "Dit voertuig is al als geladen of afgeleverd geregistreerd.",
      },
      invalid: {
        title: "Ongeldige code",
        subtitle: "Deze verificatiecode is niet geldig.",
      },
      not_found: {
        title: "Machtiging niet gevonden",
        subtitle: "Er bestaat geen afhaalmachtiging voor deze QR-code.",
      },
    },
    fields: {
      docNumber: "Documentnummer",
      reference: "Ritreferentie",
      driver: "Chauffeur",
      truckPlate: "Kenteken oprijwagen",
      vehicle: "Voertuig",
      vehiclePlate: "Kenteken voertuig",
      vinLast6: "VIN (laatste 6)",
      principal: "Opdrachtgever",
      carrier: "Vervoerder",
      pickup: "Ophaallocatie",
      idCheck: "ID-controle",
      validUntil: "Geldig tot",
      scans: "Aantal controles",
    },
    privacyFooter:
      "Controleer het rijbewijs of identiteitsbewijs van de chauffeur ter plaatse. EuroDeck slaat geen ID-kopieën op.",
  },
  de: {
    pageTitle: "Prüfung Abholvollmacht",
    loading: "Vollmacht wird geprüft...",
    statuses: {
      valid: {
        title: "Gültige Abholvollmacht",
        subtitle: "Der Fahrer ist zur Übernahme dieses Fahrzeugs berechtigt.",
      },
      expired: {
        title: "Vollmacht abgelaufen",
        subtitle: "Die Gültigkeitsdauer dieser Vollmacht ist abgelaufen.",
      },
      revoked: {
        title: "Vollmacht widerrufen",
        subtitle: "Der Auftraggeber hat diese Abholvollmacht widerrufen.",
      },
      cancelled: {
        title: "Auftrag storniert",
        subtitle: "Der zugrunde liegende Transportauftrag wurde storniert.",
      },
      already_collected: {
        title: "Fahrzeug bereits abgeholt",
        subtitle:
          "Dieses Fahrzeug wurde bereits als verladen oder geliefert erfasst.",
      },
      invalid: {
        title: "Ungültiger Code",
        subtitle: "Dieser Prüfcode ist ungültig.",
      },
      not_found: {
        title: "Vollmacht nicht gefunden",
        subtitle: "Für diesen QR-Code existiert keine Abholvollmacht.",
      },
    },
    fields: {
      docNumber: "Dokumentnummer",
      reference: "Auftragsreferenz",
      driver: "Fahrer",
      truckPlate: "Kennzeichen Transporter",
      vehicle: "Fahrzeug",
      vehiclePlate: "Fahrzeugkennzeichen",
      vinLast6: "FIN (letzte 6)",
      principal: "Auftraggeber",
      carrier: "Frachtführer",
      pickup: "Abholort",
      idCheck: "Ausweisprüfung",
      validUntil: "Gültig bis",
      scans: "Prüfungen",
    },
    privacyFooter:
      "Bitte prüfen Sie den Ausweis bzw. Führerschein des Fahrers vor Ort. EuroDeck speichert keine Ausweiskopien.",
  },
  en: {
    pageTitle: "Pickup authorization check",
    loading: "Verifying authorization...",
    statuses: {
      valid: {
        title: "Valid pickup authorization",
        subtitle: "The driver is authorized to collect this vehicle.",
      },
      expired: {
        title: "Authorization expired",
        subtitle: "The validity period of this authorization has ended.",
      },
      revoked: {
        title: "Authorization revoked",
        subtitle: "The principal has revoked this pickup authorization.",
      },
      cancelled: {
        title: "Shipment cancelled",
        subtitle: "The underlying transport order has been cancelled.",
      },
      already_collected: {
        title: "Vehicle already collected",
        subtitle: "This vehicle is already marked as loaded or delivered.",
      },
      invalid: {
        title: "Invalid code",
        subtitle: "This verification code is not valid.",
      },
      not_found: {
        title: "Authorization not found",
        subtitle: "No pickup authorization matches this QR code.",
      },
    },
    fields: {
      docNumber: "Document number",
      reference: "Shipment reference",
      driver: "Driver",
      truckPlate: "Carrier truck plate",
      vehicle: "Vehicle",
      vehiclePlate: "Vehicle plate",
      vinLast6: "VIN (last 6)",
      principal: "Principal",
      carrier: "Carrier",
      pickup: "Pickup location",
      idCheck: "ID verification",
      validUntil: "Valid until",
      scans: "Verification count",
    },
    privacyFooter:
      "Verify the driver's ID or driver's license on site. EuroDeck does not store ID copies.",
  },
};

function formatUtc(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())} UTC`;
}

export default function VerifyAuthorizationPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? "";
  const { theme, toggleTheme } = useTheme();

  const [lang, setLang] = useState<DocLang>("nl");
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AuthorizationVerification | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setFetchError(null);
      try {
        const res = await fetch(`/api/verify/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const body = (await res.json().catch(() => null)) as
          | AuthorizationVerification
          | { error?: string; code?: string }
          | null;

        if (!cancelled) {
          if (res.status === 400) {
            setData({
              status: "invalid",
              doc_number: null,
              reference_code: null,
              issued_at: null,
              valid_until: null,
              revoked_at: null,
              principal_company: null,
              carrier_company: null,
              driver_full_name: null,
              truck_plate: null,
              vehicle_make: null,
              vehicle_model: null,
              vehicle_plate: null,
              vehicle_vin_last6: null,
              pickup_company: null,
              pickup_city: null,
              pickup_country: null,
              verified_count: null,
            });
          } else if (!res.ok) {
            setFetchError(
              (body && "error" in body && body.error) ||
                "Verificatie mislukt."
            );
          } else if (body && "status" in body) {
            setData(body);
          }
        }
      } catch {
        if (!cancelled) setFetchError("Kan verificatieserver niet bereiken.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const t = COPY[lang];
  const status: AuthorizationVerificationStatus = data?.status ?? "not_found";
  const isValid = status === "valid";
  const isWarn = status === "already_collected" || status === "expired";

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-6 flex flex-col items-center">
      <div className="w-full max-w-md space-y-4">
        {/* Top Header with Logo, NL/DE/EN switcher, Theme toggle */}
        <header className="flex items-center justify-between gap-2">
          <EuroDeckLogo />
          <div className="flex items-center gap-1.5">
            <div className="flex items-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
              {(["nl", "de", "en"] as DocLang[]).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`h-8 rounded-[6px] px-2 text-[11px] font-semibold uppercase ${
                    lang === l
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Wissel thema"
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        <div className="text-[12px] font-medium text-[var(--text-secondary)]">
          {t.pageTitle}
        </div>

        {loading ? (
          <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-[13px] text-[var(--text-secondary)]">
            {t.loading}
          </div>
        ) : fetchError ? (
          <div className="rounded-[12px] border border-[var(--status-danger)]/50 bg-[var(--status-danger)]/10 p-6 text-center text-[13px] text-[var(--status-danger)]">
            {fetchError}
          </div>
        ) : (
          <>
            {/* Large Gate Status Banner */}
            <div
              className={`rounded-[12px] border p-6 text-center space-y-2 ${
                isValid
                  ? "border-[var(--status-available)] bg-[var(--status-available)]/12"
                  : isWarn
                  ? "border-[var(--status-warning)] bg-[var(--status-warning)]/12"
                  : "border-[var(--status-danger)] bg-[var(--status-danger)]/12"
              }`}
            >
              <div className="flex justify-center">
                {isValid ? (
                  <CheckCircle2 className="h-12 w-12 text-[var(--status-available)]" />
                ) : isWarn ? (
                  <ShieldAlert className="h-12 w-12 text-[var(--status-warning)]" />
                ) : (
                  <XCircle className="h-12 w-12 text-[var(--status-danger)]" />
                )}
              </div>
              <h1
                className={`text-[20px] font-bold ${
                  isValid
                    ? "text-[var(--status-available)]"
                    : isWarn
                    ? "text-[var(--status-warning)]"
                    : "text-[var(--status-danger)]"
                }`}
              >
                {t.statuses[status].title}
              </h1>
              <p className="text-[13px] text-[var(--text-primary)]">
                {t.statuses[status].subtitle}
              </p>
            </div>

            {/* Authorization Details Table */}
            {data && data.doc_number && (
              <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] text-[13px]">
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.driver}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)] text-right">
                    {data.driver_full_name || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.truckPlate}
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {data.truck_plate
                      ? formatLicensePlate(data.truck_plate)
                      : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.vehicle}
                  </span>
                  <span className="font-semibold text-[var(--text-primary)] text-right">
                    {[data.vehicle_make, data.vehicle_model]
                      .filter(Boolean)
                      .join(" ") || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.vehiclePlate}
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {data.vehicle_plate
                      ? formatLicensePlate(data.vehicle_plate)
                      : "—"}
                  </span>
                </div>
                {data.vehicle_vin_last6 && (
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[var(--text-secondary)]">
                      {t.fields.vinLast6}
                    </span>
                    <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                      …{data.vehicle_vin_last6}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.principal}
                  </span>
                  <span className="text-[var(--text-primary)] text-right">
                    {data.principal_company || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.carrier}
                  </span>
                  <span className="text-[var(--text-primary)] text-right">
                    {data.carrier_company || "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.pickup}
                  </span>
                  <span className="text-[var(--text-primary)] text-right">
                    {[data.pickup_company, data.pickup_city, data.pickup_country]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </span>
                </div>
                {data.auth_id_note && (
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="text-[var(--text-secondary)]">
                      {t.fields.idCheck}
                    </span>
                    <span className="text-[var(--text-primary)] text-right">
                      {data.auth_id_note}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.validUntil}
                  </span>
                  <span className="tabular-nums text-[var(--text-primary)]">
                    {formatUtc(data.valid_until)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 px-4 py-3 text-[12px]">
                  <span className="text-[var(--text-secondary)]">
                    {t.fields.docNumber} · {t.fields.reference}
                  </span>
                  <span className="tabular-nums text-[var(--text-secondary)]">
                    {data.doc_number} · {data.reference_code || "—"}
                  </span>
                </div>
                {data.verified_count != null && (
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 text-[11px] text-[var(--text-secondary)]">
                    <span>{t.fields.scans}</span>
                    <span className="tabular-nums">{data.verified_count}</span>
                  </div>
                )}
              </div>
            )}

            <p className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
              {t.privacyFooter}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
