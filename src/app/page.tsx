import Link from "next/link";
import {
  ArrowRight,
  FileCheck2,
  MapPin,
  ShieldCheck,
  Truck,
  UserCircle2,
} from "lucide-react";

const QUICK_ROUTES = [
  {
    href: "/map",
    title: "Live Europa-kaart",
    badge: "Handelaar",
    description:
      "Bekijk direct beschikbare autotransporteurs in heel Europa, filter op plekken, laadgewicht, lier en bestemming.",
    icon: MapPin,
    accent: true,
  },
  {
    href: "/driver",
    title: "Chauffeur Cockpit (PWA)",
    badge: "Transporteur",
    description:
      "Zet je vrije laadplekken met één tik live op de kaart via GPS, stel je route in (van → naar) en zie open ritten langs je corridor.",
    icon: Truck,
    accent: false,
  },
  {
    href: "/profile",
    title: "Bedrijfsprofiel & Handtekening",
    badge: "Beide rollen",
    description:
      "Beheer bedrijfsgegevens (KvK/BTW), adres en sla je standaard digitale handtekening op voor snelle CMR-overdracht.",
    icon: UserCircle2,
    accent: false,
  },
  {
    href: "/login",
    title: "Inloggen / Registreren",
    badge: "Supabase Auth",
    description:
      "Log in met e-mail & wachtwoord of Magic Link, of registreer direct als Autohandelaar of Autotransporteur.",
    icon: ShieldCheck,
    accent: false,
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 lg:px-6 lg:py-16">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[14px] border border-[#263554] bg-[#111B2E] p-6 sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#F97316]/10 blur-3xl" />
        <div className="relative max-w-2xl">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#263554] bg-[#1A2742] px-3 py-1 text-xs font-medium text-[#94A3B8]">
            <span className="h-2 w-2 rounded-full bg-[#10B981]" />
            EuroDeck MVP · B2B Europees Autotransport
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-[#F8FAFC] sm:text-4xl">
            Het Europese laaddek voor{" "}
            <span className="text-[#F97316]">handelaren &amp; autotransporteurs</span>.
          </h1>

          <p className="mt-4 text-base leading-relaxed text-[#94A3B8]">
            Vind direct lege plekken op rijdende autotransporters in NL, DE, BE, FR, PL en IT,
            plaats ritten zonder gedoe en leg elke overdracht vast met 6-foto check en digitale CMR.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/map"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] bg-[#F97316] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#EA580C]"
            >
              Open Live Europa-kaart
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/driver"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[10px] border border-[#263554] bg-[#1A2742] px-5 py-3 text-sm font-semibold text-[#F8FAFC] transition-colors hover:border-[#F97316]/60"
            >
              <Truck className="h-4 w-4 text-[#F97316]" />
              Ik ben chauffeur
            </Link>
          </div>
        </div>
      </section>

      {/* Core MVP Screens */}
      <section className="mt-8 grid gap-4 sm:grid-cols-2">
        {QUICK_ROUTES.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex flex-col justify-between rounded-[14px] border border-[#263554] bg-[#111B2E] p-6 transition-colors hover:border-[#F97316]/70 hover:bg-[#152138]"
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-[10px] ${
                      item.accent
                        ? "bg-[#F97316]/15 text-[#F97316]"
                        : "bg-[#1A2742] text-[#F8FAFC]"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full border border-[#263554] bg-[#0B1220] px-2.5 py-1 text-xs font-medium text-[#94A3B8]">
                    {item.badge}
                  </span>
                </div>
                <h2 className="mt-4 text-lg font-semibold text-[#F8FAFC] group-hover:text-[#F97316] transition-colors">
                  {item.title}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#94A3B8]">
                  {item.description}
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#F97316]">
                Open scherm
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </div>
            </Link>
          );
        })}
      </section>

      {/* MVP Disclaimer Banner */}
      <section className="mt-8 flex items-start gap-3 rounded-[14px] border border-[#263554] bg-[#111B2E]/70 p-4 text-xs text-[#94A3B8]">
        <FileCheck2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
        <p>
          <strong className="text-[#F8FAFC]">EuroDeck MVP Testversie:</strong>{" "}
          Geen online betalingen of ID-kopie-uploads in v1. Digitale CMR&apos;s bevatten
          tijdstempel- en foto-audittrail; voer bij grenscontroles of niet-e-CMR-landen een
          geprint exemplaar mee.
        </p>
      </section>
    </div>
  );
}
