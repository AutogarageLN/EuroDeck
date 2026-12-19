import Link from "next/link";
import { ClipboardList, MapPin, Plus } from "lucide-react";

export default function ShipmentsOverviewPlaceholderPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 lg:px-6">
      <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-[10px] bg-[#1A2742] text-[#F97316]">
          <ClipboardList className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#F8FAFC]">
          Rittenoverzicht (Fase 3)
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#94A3B8]">
          Dit scherm wordt gebouwd in Fase 3 zodra de backend endpoints voor RDW,
          afhaalmachtigingen en digitale CMR&apos;s gemerged zijn op{" "}
          <code className="text-[#F8FAFC]">main</code>.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/map"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-sm font-semibold text-white hover:bg-[#EA580C]"
          >
            <MapPin className="h-4 w-4" />
            Naar Live Europa-kaart
          </Link>
          <Link
            href="/shipments/new"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] border border-[#263554] bg-[#1A2742] px-5 text-sm font-medium text-[#F8FAFC] hover:bg-[#223254]"
          >
            <Plus className="h-4 w-4 text-[#F97316]" />
            Rit aanbieden (preview)
          </Link>
        </div>
      </div>
    </div>
  );
}
