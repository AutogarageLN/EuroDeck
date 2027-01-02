"use client";

import { Moon, Printer, Sun } from "lucide-react";
import { useTheme } from "@/components/theme/ThemeProvider";

export function LegalPageActions() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex items-center gap-2 print:hidden">
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--bg-elevated)]"
      >
        <Printer className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" strokeWidth={1.75} />
        <span>Afdrukken of opslaan als pdf</span>
      </button>

      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Wissel thema"
        className="flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
      >
        {theme === "dark" ? (
          <Sun className="h-4 w-4" strokeWidth={1.75} />
        ) : (
          <Moon className="h-4 w-4" strokeWidth={1.75} />
        )}
      </button>
    </div>
  );
}
