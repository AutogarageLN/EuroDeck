"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  LogIn,
  Map,
  Plus,
  Truck,
  UserCircle2,
  ClipboardList,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/map", label: "Europa-kaart", mobileLabel: "Kaart", icon: Map },
  { href: "/driver", label: "Chauffeur", mobileLabel: "Chauffeur", icon: Truck },
  {
    href: "/shipments",
    label: "Ritten",
    mobileLabel: "Ritten",
    icon: ClipboardList,
  },
  {
    href: "/documents",
    label: "Documenten",
    mobileLabel: "Docs",
    icon: FileText,
  },
  {
    href: "/profile",
    label: "Profiel",
    mobileLabel: "Profiel",
    icon: UserCircle2,
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthRoute = pathname?.startsWith("/login");
  const isFullscreenMap = pathname === "/map";

  if (isAuthRoute) {
    return <div className="min-h-screen bg-[#0B1220] text-[#F8FAFC]">{children}</div>;
  }

  return (
    <div className="min-h-screen bg-[#0B1220] text-[#F8FAFC] flex flex-col">
      {/* Top Desktop & Mobile Header */}
      <header className="sticky top-0 z-40 h-16 border-b border-[#263554] bg-[#0B1220]/95 backdrop-blur-md">
        <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between px-4 lg:px-6">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F97316] rounded-[10px]"
              aria-label="EuroDeck home"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/brand/eurodeck-logo.svg"
                alt="EuroDeck"
                className="h-9 w-auto"
              />
            </Link>

            <nav
              className="hidden md:flex items-center gap-1"
              aria-label="Hoofdnavigatie"
            >
              {NAV_ITEMS.slice(0, 4).map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/" && pathname?.startsWith(item.href + "/"));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2 rounded-[10px] px-3.5 py-2 text-sm font-medium transition-colors ${
                      active
                        ? "bg-[#1A2742] text-[#F8FAFC] border border-[#263554]"
                        : "text-[#94A3B8] hover:bg-[#111B2E] hover:text-[#F8FAFC]"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 ${
                        active ? "text-[#F97316]" : "text-[#94A3B8]"
                      }`}
                    />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/shipments/new"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-[10px] bg-[#F97316] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#EA580C]"
            >
              <Plus className="h-4 w-4" />
              Rit aanbieden
            </Link>

            <Link
              href="/profile"
              className={`hidden md:inline-flex items-center gap-2 rounded-[10px] border px-3 py-2 text-sm font-medium transition-colors ${
                pathname === "/profile"
                  ? "border-[#F97316] bg-[#1A2742] text-[#F8FAFC]"
                  : "border-[#263554] bg-[#111B2E] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1A2742]"
              }`}
            >
              <UserCircle2 className="h-4 w-4" />
              <span>Profiel</span>
            </Link>

            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#263554] bg-[#111B2E] px-3 py-2 text-sm font-medium text-[#F8FAFC] transition-colors hover:bg-[#1A2742]"
            >
              <LogIn className="h-4 w-4 text-[#F97316]" />
              <span className="hidden sm:inline">Inloggen</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 ${
          isFullscreenMap
            ? "pb-16 md:pb-0"
            : "pb-24 md:pb-8"
        }`}
      >
        {children}
      </main>

      {/* Mobile Bottom Navigation Bar (min 48px touch targets) */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 border-t border-[#263554] bg-[#0B1220]/95 backdrop-blur-md md:hidden"
        aria-label="Mobiele navigatie"
      >
        <div className="grid grid-cols-5 px-1 py-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname?.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[#1A2742] text-[#F97316]"
                    : "text-[#94A3B8] hover:text-[#F8FAFC]"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
