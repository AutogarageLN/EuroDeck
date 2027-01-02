"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ClipboardList,
  FileText,
  LogOut,
  MapPin,
  Moon,
  ShieldCheck,
  Sun,
  Truck,
  User,
} from "lucide-react";
import { EuroDeckLogo } from "@/components/brand/EuroDeckLogo";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/components/lib/supabase-browser";
import type { UserRole } from "@/components/lib/types";
import { useTheme } from "@/components/theme/ThemeProvider";
import { ROLE_HOME } from "@/lib/roles";

interface NavItem {
  href: string;
  label: string;
  icon: typeof MapPin;
}

const COMMON_NAV: NavItem[] = [
  { href: "/shipments", label: "Ritten", icon: ClipboardList },
  { href: "/documents", label: "Documenten", icon: FileText },
];

function getNavForRole(role: UserRole | null): NavItem[] {
  if (role === "dealer") {
    return [
      { href: "/map", label: "Transporteurs", icon: MapPin },
      ...COMMON_NAV,
    ];
  }
  if (role === "transporter") {
    return [
      { href: "/map", label: "Kaart", icon: MapPin },
      ...COMMON_NAV,
      { href: "/driver", label: "Chauffeur-app", icon: Truck },
    ];
  }
  // Zolang de rol laadt: toon niets rolgebonden
  return COMMON_NAV;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const supabaseReady = isSupabaseConfigured();

  const isStandalone =
    pathname === "/" ||
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/aanmelden") ||
    pathname?.startsWith("/verify") ||
    pathname?.startsWith("/reset-password");
  const isEdgeToEdge = pathname === "/map";
  const [isAdmin, setIsAdmin] = useState(false);
  const [userRole, setUserRole] = useState<UserRole | null>(() =>
    supabaseReady ? null : "dealer"
  );

  useEffect(() => {
    if (isStandalone || !supabaseReady) {
      setIsAdmin(false);
      if (!supabaseReady) setUserRole("dealer");
      return;
    }
    const supabase = getSupabaseBrowserClient();
    if (!supabase) return;

    let cancelled = false;

    const loadSessionMeta = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          if (!cancelled) {
            setUserRole(null);
            setIsAdmin(false);
          }
          return;
        }

        const [profileRes, adminRes] = await Promise.all([
          supabase
            .from("profiles")
            .select("role")
            .eq("id", user.id)
            .maybeSingle(),
          fetch("/api/admin/companies?limit=1", {
            cache: "no-store",
          }).catch(() => null),
        ]);

        if (!cancelled) {
          const role =
            profileRes.data?.role === "transporter"
              ? "transporter"
              : profileRes.data?.role === "dealer"
              ? "dealer"
              : null;
          setUserRole(role);
          setIsAdmin(adminRes?.status === 200);
        }
      } catch {
        if (!cancelled) {
          setIsAdmin(false);
        }
      }
    };

    void loadSessionMeta();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setUserRole(null);
        setIsAdmin(false);
      } else {
        void loadSessionMeta();
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [isStandalone, supabaseReady]);

  const navItems = getNavForRole(userRole);
  const homeHref = userRole ? ROLE_HOME[userRole] : "/map";

  const handleSignOut = async () => {
    const supabase = getSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUserRole(null);
    setIsAdmin(false);
    // Volledige navigatie: anders blijven pagina's van dit account in de routercache staan.
    window.location.assign("/login");
  };

  if (isStandalone) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col md:flex-row">
      {/* Desktop Fixed Left Sidebar (220px) */}
      <aside className="hidden md:flex md:w-[220px] md:shrink-0 md:flex-col md:justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)] sticky top-0 h-screen">
        <div>
          {/* Logo Header */}
          <div className="flex h-14 items-center border-b border-[var(--border-subtle)] px-4">
            <Link
              href={homeHref}
              className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-[8px]"
              aria-label="EuroDeck startpagina"
            >
              <EuroDeckLogo />
            </Link>
          </div>

          {/* Main Navigation Links */}
          <nav className="p-2.5 space-y-0.5" aria-label="Hoofdnavigatie">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname?.startsWith(item.href + "/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex h-9 items-center gap-2.5 rounded-[8px] px-3 text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                      : "text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? "text-[var(--accent-primary)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                    strokeWidth={1.75}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Bottom Utility Section: Admin (if allowed), Profile, Theme Toggle, Sign Out */}
        <div className="border-t border-[var(--border-subtle)] p-2.5 space-y-1">
          {isAdmin && (
            <Link
              href="/admin"
              className={`flex h-9 items-center gap-2.5 rounded-[8px] px-3 text-[13px] font-medium transition-colors ${
                pathname === "/admin"
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                  : "text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
              }`}
            >
              <ShieldCheck
                className={`h-4 w-4 shrink-0 ${
                  pathname === "/admin"
                    ? "text-[var(--accent-primary)]"
                    : "text-[var(--text-secondary)]"
                }`}
                strokeWidth={1.75}
              />
              <span>Beheer</span>
            </Link>
          )}
          <Link
            href="/profile"
            className={`flex h-9 items-center gap-2.5 rounded-[8px] px-3 text-[13px] font-medium transition-colors ${
              pathname === "/profile"
                ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-subtle)]"
                : "text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
            }`}
          >
            <User className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Profiel</span>
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-9 w-full items-center justify-between rounded-[8px] px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
            aria-label="Wissel tussen donker en licht thema"
          >
            <span className="inline-flex items-center gap-2.5">
              {theme === "dark" ? (
                <Sun className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              ) : (
                <Moon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              )}
              <span>{theme === "dark" ? "Licht thema" : "Donker thema"}</span>
            </span>
            <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
              {theme === "dark" ? "Donker" : "Licht"}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="flex h-9 w-full items-center gap-2.5 rounded-[8px] px-3 text-[13px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
          >
            <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Uitloggen</span>
          </button>
        </div>
      </aside>

      {/* Mobile Compact Top Header */}
      <header className="sticky top-0 z-40 flex h-13 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 md:hidden">
        <Link href={homeHref} aria-label="EuroDeck">
          <EuroDeckLogo />
        </Link>
        <div className="flex items-center gap-1.5">
          {isAdmin && (
            <Link
              href="/admin"
              aria-label="Beheer"
              className={`flex h-9 w-9 items-center justify-center rounded-[8px] border ${
                pathname === "/admin"
                  ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
              }`}
            >
              <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            </Link>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Wissel tussen donker en licht thema"
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" strokeWidth={1.75} />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.75} />
            )}
          </button>
          <Link
            href="/profile"
            aria-label="Profiel"
            className={`flex h-9 w-9 items-center justify-center rounded-[8px] border ${
              pathname === "/profile"
                ? "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            <User className="h-4 w-4" strokeWidth={1.75} />
          </Link>
        </div>
      </header>

      {/* Main Content Area */}
      <main
        className={`flex-1 min-w-0 ${
          isEdgeToEdge ? "pb-16 md:pb-0" : "pb-20 md:pb-0"
        }`}
      >
        {children}
      </main>

      {/* Mobile Bottom Navigation (>= 48px touch targets) */}
      <nav
        className="fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] md:hidden"
        aria-label="Mobiele navigatie"
      >
        <div
          className={`grid px-1.5 py-1 ${
            navItems.length === 4
              ? "grid-cols-4"
              : navItems.length === 3
              ? "grid-cols-3"
              : "grid-cols-2"
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname?.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-[8px] text-[11px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--bg-elevated)] text-[var(--accent-primary)]"
                    : "text-[var(--text-secondary)]"
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
