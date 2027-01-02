import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EuroDeckLogo } from "@/components/brand/EuroDeckLogo";
import { LegalPageActions } from "@/components/legal/LegalPageActions";
import { COMPANY } from "@/lib/company";

export interface LegalTocItem {
  id: string;
  label: string;
}

interface LegalDocumentLayoutProps {
  activeDoc: "voorwaarden" | "privacy";
  toc: LegalTocItem[];
  children: React.ReactNode;
}

export function LegalDocumentLayout({
  activeDoc,
  toc,
  children,
}: LegalDocumentLayoutProps) {
  const otherDoc =
    activeDoc === "voorwaarden"
      ? { href: "/privacy", label: "Privacyverklaring" }
      : { href: "/voorwaarden", label: "Algemene voorwaarden" };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] print:bg-white print:text-black">
      {/* Top navigatiebalk — verborgen bij afdrukken */}
      <header className="z-20 md:sticky md:top-0 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] print:hidden">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="inline-flex items-center gap-2 focus:outline-none"
              aria-label="Terug naar EuroDeck"
            >
              <EuroDeckLogo />
            </Link>
            <span className="h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Terug naar start</span>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={otherDoc.href}
              className="inline-flex min-h-[38px] items-center rounded-[8px] px-2.5 text-[12px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              {otherDoc.label}
            </Link>
            <LegalPageActions />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10 print:max-w-none print:p-0">
        {/* Compacte inhoudsopgave — werkt met pure HTML-ankers zonder JS, verborgen in print */}
        <nav
          aria-label="Inhoudsopgave"
          className="mb-6 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 print:hidden"
        >
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Inhoud
          </p>
          <ol className="grid gap-x-4 gap-y-1.5 text-[12px] sm:grid-cols-2 lg:grid-cols-3">
            {toc.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className="text-[var(--text-secondary)] transition-colors hover:text-[var(--accent-primary)] hover:underline underline-offset-2"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        {/* Juridische tekst — volledig in SSR HTML */}
        <article className="eurodeck-legal-print rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-6 sm:px-8 sm:py-9 print:rounded-none print:border-0 print:bg-white print:p-0">
          {children}
        </article>

        {/* Voettekst — verborgen bij afdrukken */}
        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-5 text-[12px] text-[var(--text-secondary)] print:hidden">
          <p>
            EuroDeck is een handelsnaam van {COMPANY.legal_name} · KVK{" "}
            <span className="tabular-nums">{COMPANY.kvk_number}</span>
          </p>
          <div className="flex items-center gap-4">
            <Link
              href="/voorwaarden"
              className={`hover:text-[var(--text-primary)] ${
                activeDoc === "voorwaarden"
                  ? "font-medium text-[var(--text-primary)]"
                  : ""
              }`}
            >
              Algemene voorwaarden
            </Link>
            <Link
              href="/privacy"
              className={`hover:text-[var(--text-primary)] ${
                activeDoc === "privacy"
                  ? "font-medium text-[var(--text-primary)]"
                  : ""
              }`}
            >
              Privacyverklaring
            </Link>
            <Link href="/login" className="hover:text-[var(--text-primary)]">
              Inloggen
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
