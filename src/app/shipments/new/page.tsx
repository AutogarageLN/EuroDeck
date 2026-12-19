import Link from "next/link";
import { ArrowLeft, CarFront, MapPin } from "lucide-react";

export default function NewShipmentPlaceholderPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 lg:px-6">
      <Link
        href="/map"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-[#94A3B8] hover:text-[#F8FAFC]"
      >
        <ArrowLeft className="h-4 w-4" />
        Terug naar Europa-kaart
      </Link>
      <div className="rounded-[14px] border border-[#263554] bg-[#111B2E] p-8">
        <div className="flex h-12 w-12 items-center justify-center rounded-[10px] bg-[#F97316]/15 text-[#F97316]">
          <CarFront className="h-6 w-6" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#F8FAFC]">
          Nieuwe rit aanbieden — 30-seconden formulier (Fase 3)
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#94A3B8]">
          In Fase 3 koppelen we hier het 30-seconden ritformulier met directe
          NL-kenteken auto-fill via{" "}
          <code className="text-[#F8FAFC]">GET /api/rdw</code>, automatische
          import-fallback voor DE/BE/FR-voertuigen, Mapbox geocoding en vaste
          prijs / bieden.
        </p>
        <div className="mt-6">
          <Link
            href="/map"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#F97316] px-5 text-sm font-semibold text-white hover:bg-[#EA580C]"
          >
            <MapPin className="h-4 w-4" />
            Bekijk beschikbare transporteurs op de kaart
          </Link>
        </div>
      </div>
    </div>
  );
}
