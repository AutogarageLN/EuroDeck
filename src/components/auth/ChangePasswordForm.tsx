"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { getSupabaseBrowserClient } from "@/components/lib/supabase-browser";
import { ROLE_HOME } from "@/lib/roles";
import {
  changePasswordSchema,
  PASSWORD_MIN_LENGTH,
  passwordErrorMessage,
} from "@/lib/validation";

interface ChangePasswordFormProps {
  /** Show a button back into the app after saving (used on /reset-password). */
  showAppLink?: boolean;
  /** Compact spacing for embedded blocks (used on /profile). */
  compact?: boolean;
}

export function ChangePasswordForm({
  showAppLink = false,
  compact = false,
}: ChangePasswordFormProps) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [appDestination, setAppDestination] = useState<string>("/map");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaved(false);

    const parsed = changePasswordSchema.safeParse({ password, confirm });
    if (!parsed.success) {
      setErrorMsg(
        parsed.error.issues[0]?.message ??
          "Controleer het nieuwe wachtwoord en probeer het opnieuw."
      );
      return;
    }

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setPassword("");
      setConfirm("");
      setSaved(true);
      return;
    }

    setSaving(true);
    try {
      const { data, error } = await supabase.auth.updateUser({
        password: parsed.data.password,
      });
      if (error) {
        const code =
          "code" in error && typeof error.code === "string"
            ? error.code
            : undefined;
        setErrorMsg(passwordErrorMessage(code));
        return;
      }

      // Sign out other active sessions cleanly
      await supabase.auth.signOut({ scope: "others" }).catch(() => {
        // Ignore if other-session signout fails
      });

      if (showAppLink && data.user?.id) {
        const { data: prof } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .maybeSingle();
        if (prof?.role === "transporter" || prof?.role === "dealer") {
          setAppDestination(ROLE_HOME[prof.role]);
        }
      }

      setPassword("");
      setConfirm("");
      setSaved(true);
    } catch {
      setErrorMsg(passwordErrorMessage(undefined));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={compact ? "space-y-3" : "space-y-4"}
    >
      <div>
        <label
          htmlFor="new-password"
          className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
        >
          Nieuw wachtwoord
        </label>
        <input
          id="new-password"
          type="password"
          required
          minLength={PASSWORD_MIN_LENGTH}
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={`Minimaal ${PASSWORD_MIN_LENGTH} tekens`}
          className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
        />
      </div>

      <div>
        <label
          htmlFor="confirm-password"
          className="mb-1 block text-[12px] font-medium text-[var(--text-secondary)]"
        >
          Herhaal nieuw wachtwoord
        </label>
        <input
          id="confirm-password"
          type="password"
          required
          minLength={PASSWORD_MIN_LENGTH}
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="Herhaal wachtwoord"
          className="h-10 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
        />
      </div>

      {errorMsg && (
        <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-[12px] text-[var(--status-danger)]">
          {errorMsg}
        </div>
      )}

      {saved && (
        <div className="space-y-3 rounded-[8px] border border-[var(--status-available)]/40 bg-[var(--status-available)]/10 px-3.5 py-2.5 text-[12px] text-[var(--status-available)]">
          <div className="flex items-center gap-1.5 font-medium">
            <Check className="h-4 w-4 shrink-0" />
            Wachtwoord gewijzigd
          </div>
          {showAppLink && (
            <Link
              href={appDestination}
              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)]"
            >
              Naar EuroDeck
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>
      )}

      {(!saved || !showAppLink) && (
        <button
          type="submit"
          disabled={saving}
          className={`flex w-full cursor-pointer items-center justify-center rounded-[8px] bg-[var(--accent-primary)] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50 ${
            compact ? "h-10" : "min-h-[48px]"
          }`}
        >
          {saving ? "Opslaan..." : "Wachtwoord opslaan"}
        </button>
      )}
    </form>
  );
}
