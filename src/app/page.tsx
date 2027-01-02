import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Check,
  ChevronDown,
  EyeOff,
  Lock,
  Percent,
  ShieldCheck,
} from "lucide-react";
import { EuroDeckLogo } from "@/components/brand/EuroDeckLogo";
import { EuropePreviewSvg } from "@/components/home/EuropePreviewSvg";
import { HomepageThemeToggle } from "@/components/home/HomepageThemeToggle";
import { COMPANY } from "@/lib/company";
import {
  ROLE_HOME,
  SIGNUP_PATHS,
  SUBSCRIPTION_PRICES,
  SUBSCRIPTION_TRIAL_DAYS,
} from "@/lib/roles";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "EuroDeck: autotransport in Europa voor autobedrijven",
  description:
    "Vind rechtstreeks een transporteur voor je auto's in Europa. Vast abonnement, geen commissie per rit. De eerste 30 dagen gratis.",
};

function formatEur(amount: number): string {
  return String(Math.round(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

const STEPS = [
  {
    number: "1",
    title: "Plaats je rit.",
    body: "Vul de auto, het ophaaladres en het afleveradres in. Kies een vaste prijs of laat transporteurs bieden.",
  },
  {
    number: "2",
    title: "Kies je transporteur.",
    body: "Vergelijk de biedingen en accepteer het bod dat past. Bij een vaste prijs neemt een transporteur de rit direct aan.",
  },
  {
    number: "3",
    title: "Laat de auto ophalen.",
    body: "Maak een volmacht met QR-code of upload je eigen volmacht. De transporteur legt laden en afleveren vast met foto's.",
  },
];

const REASONS = [
  {
    icon: EyeOff,
    title: "Andere autobedrijven zien jouw auto's niet.",
    body: "Waar jij inkoopt, blijft van jou.",
  },
  {
    icon: Percent,
    title: "Geen commissie.",
    body: "De ritprijs spreek je onderling af. Daar gaat niets vanaf.",
  },
  {
    icon: ShieldCheck,
    title: "Gecontroleerde bedrijven.",
    body: "Elk bedrijf levert een bewijs aan. Pas na onze controle werkt het account volledig.",
  },
  {
    icon: Lock,
    title: "Adres blijft afgeschermd.",
    body: "Alleen de gekozen transporteur ziet het precieze adres, het kenteken en de contactgegevens.",
  },
];

const FAQS = [
  {
    question: "Wat gebeurt er na de proefperiode?",
    answer:
      "De proef stopt vanzelf. Je betaalt pas als je zelf een abonnement kiest.",
  },
  {
    question: "Wanneer begint mijn proefperiode?",
    answer: "Zodra wij je bedrijf hebben goedgekeurd.",
  },
  {
    question: "Betaal ik commissie over een rit?",
    answer:
      "Nee. Je betaalt alleen het abonnement. De ritprijs regel je rechtstreeks met de ander.",
  },
  {
    question: "Wie kan zich aanmelden?",
    answer:
      "Alleen bedrijven die auto's laten vervoeren of zelf vervoeren. Bij het aanmelden vragen wij een bewijs, zoals een KVK-uittreksel of een vergelijkbaar document uit je eigen land.",
  },
  {
    question: "Wat zien anderen van mijn ritten?",
    answer:
      "Andere autobedrijven zien niets. Gecontroleerde transporteurs zien je bedrijfsnaam, de auto, de prijs, de tijden en de plaatsen van ophalen en afleveren. Het adres en de contactgegevens ziet alleen de gekozen transporteur.",
  },
  {
    question: "Wie is verantwoordelijk voor het vervoer?",
    answer:
      "Het autobedrijf en de transporteur sluiten samen de vervoersovereenkomst. EuroDeck is daarbij geen partij. Controleer dus zelf of een transporteur goed verzekerd is.",
  },
  {
    question: "Hoe zeg ik op?",
    answer:
      "Per e-mail, met een opzegtermijn van één maand. Een jaarabonnement loopt eerst een jaar en is daarna per maand opzegbaar.",
  },
];

export default async function HomePage() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();
      const role: UserRole =
        profile?.role === "transporter" ? "transporter" : "dealer";
      redirect(ROLE_HOME[role]);
    }
  }

  const dealerPrices = SUBSCRIPTION_PRICES.dealer;
  const transporterPrices = SUBSCRIPTION_PRICES.transporter;
  const dealerYearlyPerMonth = dealerPrices.yearly_eur / 12;
  const transporterYearlyPerMonth = transporterPrices.yearly_eur / 12;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Header / Menu */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-6">
          <Link href="/" aria-label="EuroDeck">
            <EuroDeckLogo />
          </Link>

          <nav
            aria-label="Hoofdmenu"
            className="hidden items-center gap-6 text-[13px] font-medium text-[var(--text-secondary)] md:flex"
          >
            <a
              href="#zo-werkt-het"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              Zo werkt het
            </a>
            <a
              href="#prijzen"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              Prijzen
            </a>
            <a
              href="#vragen"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              Vragen
            </a>
            <Link
              href="/login"
              className="transition-colors hover:text-[var(--text-primary)]"
            >
              Inloggen
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            {/* Op heel smalle telefoons weg, anders past de kop niet. */}
            <div className="hidden min-[380px]:block">
              <HomepageThemeToggle />
            </div>
            <a
              href="#prijzen"
              className="inline-flex min-h-[48px] items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-3 text-[13px] sm:px-4 font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] whitespace-nowrap"
            >
              {SUBSCRIPTION_TRIAL_DAYS} dagen gratis proberen
            </a>
          </div>
        </div>

        {/* Mobiel anker- en inlogmenu (werkt zonder JavaScript) */}
        <nav
          aria-label="Mobiel menu"
          className="flex items-center justify-between gap-2 overflow-x-auto border-t border-[var(--border-subtle)] px-4 py-2 text-[12px] font-medium text-[var(--text-secondary)] md:hidden"
        >
          <a href="#zo-werkt-het" className="shrink-0 py-1 hover:text-[var(--text-primary)]">
            Zo werkt het
          </a>
          <a href="#prijzen" className="shrink-0 py-1 hover:text-[var(--text-primary)]">
            Prijzen
          </a>
          <a href="#vragen" className="shrink-0 py-1 hover:text-[var(--text-primary)]">
            Vragen
          </a>
          <Link href="/login" className="shrink-0 py-1 text-[var(--text-primary)]">
            Inloggen
          </Link>
        </nav>
      </header>

      <main>
        {/* 1. Opening */}
        <section className="border-b border-[var(--border-subtle)]">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:py-20 lg:grid-cols-12 lg:items-center">
            <div className="space-y-6 lg:col-span-6">
              <h1 className="text-[32px] font-semibold leading-[1.15] tracking-tight text-[var(--text-primary)] sm:text-[40px]">
                Vind direct een transporteur voor je auto&apos;s in Europa
              </h1>

              <p className="text-[16px] leading-relaxed text-[var(--text-secondary)]">
                EuroDeck brengt autobedrijven en transporteurs rechtstreeks met
                elkaar in contact. Je betaalt een vast abonnement en geen
                commissie per rit.
              </p>

              <div className="space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    href={SIGNUP_PATHS.dealer}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                  >
                    Ik ben autobedrijf
                  </Link>
                  <Link
                    href={SIGNUP_PATHS.transporter}
                    className="inline-flex min-h-[48px] items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 text-[14px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    Ik ben transporteur
                  </Link>
                </div>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {SUBSCRIPTION_TRIAL_DAYS} dagen gratis. De proef stopt
                  vanzelf.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6">
              <EuropePreviewSvg />
            </div>
          </div>
        </section>

        {/* 2. Zo werkt het */}
        <section
          id="zo-werkt-het"
          className="scroll-mt-24 border-b border-[var(--border-subtle)]"
        >
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-16 space-y-8">
            <h2 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
              Zo werkt het
            </h2>

            <ol className="grid gap-4 md:grid-cols-3">
              {STEPS.map((step) => (
                <li
                  key={step.number}
                  className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3"
                >
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {step.number}
                  </span>
                  <div className="space-y-1.5">
                    <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                      {step.title}
                    </h3>
                    <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 3. Waarom EuroDeck */}
        <section className="border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-16 space-y-8">
            <h2 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
              Waarom EuroDeck
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              {REASONS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex items-start gap-3.5"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]">
                      <Icon className="h-4 w-4" strokeWidth={1.75} />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                        {item.title}
                      </h3>
                      <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
                        {item.body}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Voor transporteurs */}
        <section className="border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-16">
            <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-2.5">
                <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  Voor transporteurs
                </p>
                <h2 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
                  Vul je lege plekken
                </h2>
                <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
                  Zet op de kaart waar je bent, waar je heen gaat en hoeveel
                  plekken je vrij hebt. Bekijk open ritten in heel Europa, breng
                  een bod uit of neem een rit direct aan. Je houdt de hele
                  ritprijs zelf.
                </p>
              </div>
              <div className="shrink-0">
                <Link
                  href={SIGNUP_PATHS.transporter}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] sm:w-auto"
                >
                  Aanmelden als transporteur
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Prijzen */}
        <section
          id="prijzen"
          className="scroll-mt-24 border-b border-[var(--border-subtle)]"
        >
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-16 space-y-8">
            <div className="space-y-1.5">
              <p className="text-[12px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Prijzen
              </p>
              <h2 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
                Eén vast bedrag, geen commissie
              </h2>
            </div>

            {/* Vergelijking in 2 strakke kaarten op mobiel + overzichtelijke tabel op desktop */}
            <div className="grid gap-4 md:grid-cols-2">
              {/* Autobedrijf */}
              <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-6">
                <div className="space-y-4">
                  <h3 className="text-[18px] font-semibold text-[var(--text-primary)]">
                    Autobedrijf
                  </h3>
                  <dl className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] text-[14px]">
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="text-[var(--text-secondary)]">Per maand</dt>
                      <dd className="text-[20px] font-semibold tabular-nums text-[var(--text-primary)]">
                        € {formatEur(dealerPrices.monthly_eur)}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="text-[var(--text-secondary)]">Per jaar</dt>
                      <dd className="text-right tabular-nums">
                        <span className="text-[16px] font-semibold text-[var(--text-primary)]">
                          € {formatEur(dealerPrices.yearly_eur)}
                        </span>{" "}
                        <span className="text-[13px] text-[var(--text-secondary)]">
                          (€ {formatEur(dealerYearlyPerMonth)} per maand)
                        </span>
                      </dd>
                    </div>
                  </dl>
                  <ul className="space-y-2 text-[13px] text-[var(--text-secondary)]">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-[var(--status-available)]" />
                      Geen commissie per rit
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-[var(--status-available)]" />
                      De eerste {SUBSCRIPTION_TRIAL_DAYS} dagen gratis
                    </li>
                  </ul>
                </div>

                <Link
                  href={SIGNUP_PATHS.dealer}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  Start als autobedrijf
                </Link>
              </div>

              {/* Transporteur */}
              <div className="flex flex-col justify-between rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-6">
                <div className="space-y-4">
                  <h3 className="text-[18px] font-semibold text-[var(--text-primary)]">
                    Transporteur
                  </h3>
                  <dl className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] text-[14px]">
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="text-[var(--text-secondary)]">Per maand</dt>
                      <dd className="text-[20px] font-semibold tabular-nums text-[var(--text-primary)]">
                        € {formatEur(transporterPrices.monthly_eur)}
                      </dd>
                    </div>
                    <div className="flex items-baseline justify-between gap-4 py-3">
                      <dt className="text-[var(--text-secondary)]">Per jaar</dt>
                      <dd className="text-right tabular-nums">
                        <span className="text-[16px] font-semibold text-[var(--text-primary)]">
                          € {formatEur(transporterPrices.yearly_eur)}
                        </span>{" "}
                        <span className="text-[13px] text-[var(--text-secondary)]">
                          (€ {formatEur(transporterYearlyPerMonth)} per maand)
                        </span>
                      </dd>
                    </div>
                  </dl>
                  <ul className="space-y-2 text-[13px] text-[var(--text-secondary)]">
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-[var(--status-available)]" />
                      Je houdt de hele ritprijs zelf
                    </li>
                    <li className="flex items-center gap-2">
                      <Check className="h-4 w-4 shrink-0 text-[var(--status-available)]" />
                      De eerste {SUBSCRIPTION_TRIAL_DAYS} dagen gratis
                    </li>
                  </ul>
                </div>

                <Link
                  href={SIGNUP_PATHS.transporter}
                  className="inline-flex min-h-[48px] w-full items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-5 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
                >
                  Start als transporteur
                </Link>
              </div>
            </div>

            <p className="text-[13px] text-[var(--text-secondary)]">
              Alle prijzen zijn exclusief btw. De eerste{" "}
              {SUBSCRIPTION_TRIAL_DAYS} dagen zijn gratis.
            </p>
          </div>
        </section>

        {/* 6. Veelgestelde vragen */}
        <section
          id="vragen"
          className="scroll-mt-24 border-b border-[var(--border-subtle)]"
        >
          <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 md:py-16 space-y-8">
            <h2 className="text-[24px] font-semibold tracking-tight text-[var(--text-primary)]">
              Veelgestelde vragen
            </h2>

            <div className="divide-y divide-[var(--border-subtle)] rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
              {FAQS.map((faq) => (
                <details key={faq.question} className="group p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-[var(--text-primary)] [&::-webkit-details-marker]:hidden">
                    <span>{faq.question}</span>
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[var(--text-secondary)] transition-transform group-open:rotate-180"
                      strokeWidth={1.75}
                    />
                  </summary>
                  <p className="mt-3 text-[14px] leading-relaxed text-[var(--text-secondary)]">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 7. Afsluiting */}
        <section className="border-b border-[var(--border-subtle)]">
          <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 md:py-16 text-center space-y-6">
            <h2 className="text-[26px] font-semibold tracking-tight text-[var(--text-primary)] sm:text-[30px]">
              Probeer EuroDeck {SUBSCRIPTION_TRIAL_DAYS} dagen gratis
            </h2>
            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href={SIGNUP_PATHS.dealer}
                className="inline-flex min-h-[48px] items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-6 text-[14px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
              >
                Ik ben autobedrijf
              </Link>
              <Link
                href={SIGNUP_PATHS.transporter}
                className="inline-flex min-h-[48px] items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 text-[14px] font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
              >
                Ik ben transporteur
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* 8. Onderaan de pagina */}
      <footer className="bg-[var(--bg-surface)]">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 space-y-4 text-[13px] text-[var(--text-secondary)]">
          <p>
            EuroDeck is een handelsnaam van {COMPANY.legal_name} ·{" "}
            {COMPANY.street}, {COMPANY.postal_code} {COMPANY.city} · KVK{" "}
            {COMPANY.kvk_number} · btw {COMPANY.vat_number} ·{" "}
            <a
              href={`mailto:${COMPANY.email}`}
              className="underline-offset-2 hover:text-[var(--text-primary)] hover:underline"
            >
              {COMPANY.email}
            </a>
          </p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              href="/voorwaarden"
              className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline"
            >
              Algemene voorwaarden
            </Link>
            <Link
              href="/privacy"
              className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline"
            >
              Privacyverklaring
            </Link>
            <Link
              href="/login"
              className="hover:text-[var(--text-primary)] underline-offset-2 hover:underline"
            >
              Inloggen
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
