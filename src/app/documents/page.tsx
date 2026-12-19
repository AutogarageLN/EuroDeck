import Link from "next/link";
import { FileText, MapPin } from "lucide-react";

export default function DocumentsPlaceholderPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 lg:px-6">
      <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[10px] bg-[#1A2742] text-[#F97316]">
          <FileText className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#F8FAFC]">
          Documentenoverzicht — Afhaalmachtigingen &amp; CMR (Fase 3)
        </h1>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[#94A3B8]">
          Zodra Claude Code de PDF-routes (
          <code className="text-[#F8FAFC]">/api/documents/authorization</code>,{" "}
          <code className="text-[#F8FAFC]">/api/documents/cmr</code>) afrondt,
          verschijnt hier het filterbare overzicht met herverzend-functie per
          e-mail.
        </p>
        <p className="mx-auto mt-4 max-w-xl rounded-[10px] border border-[#263554] bg-[#0B1220] p-3 text-xs text-[#94A3B8]">
          Digitaal gegenereerde CMR / overdrachtsregistratie met tijdstempel en
          foto-audittrail. EuroDeck is in de testfase geen geaccrediteerde
          e-CMR-dienstverlener; voer bij grenscontroles of niet-e-CMR-landen een
          geprint exemplaar mee.
        </p>
        <div className="mt-6">
          <Link
            href="/map"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-sm font-semibold text-white hover:bg-[#EA580C]"
          >
            <MapPin className="h-4 w-4" />
            Terug naar Europa-kaart
          </Link>
        </div>
      </div>
    </div>
  );
}
