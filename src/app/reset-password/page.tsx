"use client";

import Link from "next/link";
import { Moon, Sun } from "lucide-react";
import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";
import { EuroDeckLogo } from "@/components/brand/EuroDeckLogo";
import { useTheme } from "@/components/theme/ThemeProvider";
import { PASSWORD_MIN_LENGTH } from "@/lib/validation";

export default function ResetPasswordPage() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] flex flex-col items-center justify-center px-4 py-10 relative">
      {/* Subtle Theme Switcher top-right */}
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Wissel thema"
        className="fixed top-4 right-4 z-20 flex h-10 w-10 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
      >
        {theme === "dark" ? (
          <Sun className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <Moon className="h-4 w-4" strokeWidth={1.75} />
        )}
      </button>

      <div className="w-full max-w-[420px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link href="/map">
            <EuroDeckLogo />
          </Link>
          <p className="mt-2 text-[13px] text-[var(--text-secondary)]">
            Kies een nieuw wachtwoord voor uw EuroDeck-account
          </p>
        </div>

        <div className="rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
          <div>
            <h1 className="text-[16px] font-semibold text-[var(--text-primary)]">
              Nieuw wachtwoord instellen
            </h1>
            <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
              Gebruik minimaal {PASSWORD_MIN_LENGTH} tekens. Andere actieve
              sessies worden automatisch uitgelogd.
            </p>
          </div>

          <ChangePasswordForm showAppLink />
        </div>
      </div>
    </div>
  );
}
