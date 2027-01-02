"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookMarked,
  Check,
  Download,
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { isSupabaseConfigured } from "@/components/lib/supabase-browser";
import {
  ADDRESS_COUNTRY_CODES,
  ADDRESS_IMPORT_ACCEPT,
  ADDRESS_TEMPLATE_CSV,
  AddressImportError,
  parseAddressFile,
  type AddressImportPreview,
} from "@/lib/locations/import-file";
import type { AddressBookEntry } from "@/types/database";

const FIRST_COUNTRIES = ["NL", "DE", "BE", "FR"];
const countryNames = new Intl.DisplayNames(["nl"], { type: "region" });
const COUNTRY_OPTIONS = [
  ...FIRST_COUNTRIES,
  ...ADDRESS_COUNTRY_CODES.filter((c) => !FIRST_COUNTRIES.includes(c)),
].map((code) => ({ code, label: `${countryNames.of(code) ?? code} (${code})` }));

interface EntryFormState {
  name: string;
  address: string;
  postal_code: string;
  city: string;
  country_code: string;
  notes: string;
}

const EMPTY_FORM: EntryFormState = {
  name: "",
  address: "",
  postal_code: "",
  city: "",
  country_code: "NL",
  notes: "",
};

export function AddressBookSection() {
  const supabaseReady = isSupabaseConfigured();

  const [entries, setEntries] = useState<AddressBookEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(supabaseReady);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Toevoegen (enkel adres)
  const [showAddForm, setShowAddForm] = useState(false);
  const [addForm, setAddForm] = useState<EntryFormState>(EMPTY_FORM);
  const [savingAdd, setSavingAdd] = useState(false);

  // Wijzigen (inline)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EntryFormState>(EMPTY_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  // Verwijderen met bevestiging
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Adressen inladen (Excel / CSV)
  const [showImportPanel, setShowImportPanel] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importDefaultCountry, setImportDefaultCountry] = useState("NL");
  const [importPreview, setImportPreview] =
    useState<AddressImportPreview | null>(null);
  const [importParseError, setImportParseError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const loadEntries = useCallback(async () => {
    if (!supabaseReady) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      // Maximaal 1000 per keer; het zoekveld moet ook de rest kunnen vinden.
      const all: AddressBookEntry[] = [];
      let count = 0;
      do {
        const res = await fetch(
          `/api/locations/own?limit=1000&offset=${all.length}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(
            body?.error ?? "Kon adresboek niet laden. Probeer het opnieuw."
          );
        }
        const data = (await res.json()) as {
          entries?: AddressBookEntry[];
          total?: number;
        };
        const page = data.entries ?? [];
        all.push(...page);
        count = data.total ?? all.length;
        if (page.length === 0) break;
      } while (all.length < count);
      setEntries(all);
      setTotal(count);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : "Kon adresboek niet laden. Probeer het opnieuw."
      );
    } finally {
      setLoading(false);
    }
  }, [supabaseReady]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  // Het blok verschijnt pas na het laden van het profiel; de browser is dan al klaar met #adresboek.
  const sectionRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (window.location.hash === "#adresboek") {
      sectionRef.current?.scrollIntoView();
    }
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => {
      const hay = `${e.name} ${e.address} ${e.postal_code ?? ""} ${e.city} ${
        e.country_code
      } ${e.notes ?? ""}`.toLowerCase();
      return hay.includes(q);
    });
  }, [entries, search]);

  const handleAddSingle = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFeedback(null);
    if (!addForm.city.trim()) {
      setFeedback({ type: "error", text: "Vul in elk geval een plaats in." });
      return;
    }
    setSavingAdd(true);
    try {
      const entry = {
        ...(addForm.name.trim() ? { name: addForm.name.trim() } : {}),
        address: addForm.address.trim(),
        ...(addForm.postal_code.trim()
          ? { postal_code: addForm.postal_code.trim() }
          : {}),
        city: addForm.city.trim(),
        country_code: addForm.country_code,
        ...(addForm.notes.trim() ? { notes: addForm.notes.trim() } : {}),
      };

      const res = await fetch("/api/locations/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: [entry] }),
      });
      const body = (await res.json().catch(() => null)) as {
        inserted?: number;
        skipped?: number;
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Adres toevoegen is mislukt.");
      }
      setAddForm(EMPTY_FORM);
      setShowAddForm(false);
      setFeedback({
        type: "success",
        text:
          (body?.inserted ?? 0) > 0
            ? "Adres toegevoegd aan uw adresboek."
            : "Dit adres stond al in uw adresboek.",
      });
      await loadEntries();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Adres toevoegen is mislukt.",
      });
    } finally {
      setSavingAdd(false);
    }
  };

  const startEdit = (entry: AddressBookEntry) => {
    setConfirmDeleteId(null);
    setEditingId(entry.id);
    setEditForm({
      name: entry.name,
      address: entry.address,
      postal_code: entry.postal_code ?? "",
      city: entry.city,
      country_code: entry.country_code,
      notes: entry.notes ?? "",
    });
  };

  const handleSaveEdit = async (entry: AddressBookEntry) => {
    setFeedback(null);
    const patch: Record<string, string | null> = {};
    if (editForm.name.trim() !== entry.name) patch.name = editForm.name.trim();
    if (editForm.address.trim() !== entry.address) {
      patch.address = editForm.address.trim();
    }
    if (editForm.postal_code.trim() !== (entry.postal_code ?? "")) {
      patch.postal_code = editForm.postal_code.trim() || null;
    }
    if (editForm.city.trim() !== entry.city) patch.city = editForm.city.trim();
    if (editForm.country_code !== entry.country_code) {
      patch.country_code = editForm.country_code;
    }
    if (editForm.notes.trim() !== (entry.notes ?? "")) {
      patch.notes = editForm.notes.trim() || null;
    }

    if (Object.keys(patch).length === 0) {
      setEditingId(null);
      return;
    }

    setSavingEdit(true);
    try {
      const res = await fetch(`/api/locations/${encodeURIComponent(entry.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Adres wijzigen is mislukt.");
      }
      setEditingId(null);
      setFeedback({ type: "success", text: "Adres bijgewerkt." });
      await loadEntries();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Adres wijzigen is mislukt.",
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (id: string) => {
    setFeedback(null);
    setDeletingId(id);
    try {
      const res = await fetch(`/api/locations/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Adres verwijderen is mislukt.");
      }
      setConfirmDeleteId(null);
      setFeedback({ type: "success", text: "Adres verwijderd." });
      await loadEntries();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Adres verwijderen is mislukt.",
      });
    } finally {
      setDeletingId(null);
    }
  };

  const runParseImport = async (file: File, country: string) => {
    setImportParseError(null);
    setImportPreview(null);
    try {
      const preview = await parseAddressFile(file, country);
      setImportPreview(preview);
    } catch (err) {
      if (err instanceof AddressImportError) {
        setImportParseError(err.message);
      } else {
        setImportParseError(
          "Dit bestand kon niet worden gelezen. Gebruik een .xlsx of .csv bestand."
        );
      }
    }
  };

  const handleImportFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0] ?? null;
    // Anders doet hetzelfde bestand opnieuw kiezen (na een correctie) niets.
    e.target.value = "";
    setImportFile(file);
    if (!file) {
      setImportPreview(null);
      setImportParseError(null);
      return;
    }
    await runParseImport(file, importDefaultCountry);
  };

  const handleImportCountryChange = async (nextCountry: string) => {
    setImportDefaultCountry(nextCountry);
    if (importFile) {
      await runParseImport(importFile, nextCountry);
    }
  };

  const handleConfirmImport = async () => {
    if (!importPreview || importPreview.entries.length === 0) return;
    setFeedback(null);
    setImporting(true);
    try {
      const res = await fetch("/api/locations/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entries: importPreview.entries }),
      });
      const body = (await res.json().catch(() => null)) as {
        inserted?: number;
        skipped?: number;
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Adressen inladen is mislukt.");
      }
      const inserted = body?.inserted ?? 0;
      const skipped = body?.skipped ?? 0;
      setImportFile(null);
      setImportPreview(null);
      setShowImportPanel(false);
      setFeedback({
        type: "success",
        text:
          skipped > 0
            ? `${inserted} adressen toegevoegd (${skipped} stonden er al in).`
            : `${inserted} adressen toegevoegd aan uw adresboek.`,
      });
      await loadEntries();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Adressen inladen is mislukt.",
      });
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([ADDRESS_TEMPLATE_CSV], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "eurodeck-adresboek-voorbeeld.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      ref={sectionRef}
      id="adresboek"
      className="mt-6 scroll-mt-6 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <BookMarked className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
              Adresboek
            </h2>
            <span className="rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
              {total}
            </span>
          </div>
          <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
            Alleen u ziet deze adressen. Ze staan bovenaan als u een adres
            zoekt.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowImportPanel((v) => !v);
              setShowAddForm(false);
              setImportParseError(null);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            Adressen inladen
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAddForm((v) => !v);
              setShowImportPanel(false);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[var(--accent-primary)] px-3 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            Adres toevoegen
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-[8px] border px-3.5 py-2.5 text-[12px] ${
            feedback.type === "success"
              ? "border-[var(--status-available)]/40 bg-[var(--status-available)]/10 text-[var(--status-available)]"
              : "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Paneel: Adressen inladen (Excel .xlsx / CSV) */}
      {showImportPanel && (
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
                Adressen inladen uit Excel of CSV
              </h3>
              <p className="text-[12px] text-[var(--text-secondary)]">
                Kies een .xlsx of .csv bestand (max. 1.000 adressen per keer).
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--accent-primary)] hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Voorbeeldbestand downloaden
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[12px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]">
              <FileSpreadsheet className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>
                {importFile ? importFile.name : "Kies .xlsx of .csv bestand"}
              </span>
              <input
                type="file"
                accept={ADDRESS_IMPORT_ACCEPT}
                onChange={(e) => void handleImportFileChange(e)}
                className="sr-only"
              />
            </label>
          </div>

          {importParseError && (
            <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-[12px] text-[var(--status-danger)]">
              {importParseError}
            </div>
          )}

          {importPreview && (
            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-3">
              <div className="flex flex-wrap items-center gap-3 text-[12px]">
                <span className="font-semibold tabular-nums text-[var(--status-available)]">
                  {importPreview.entries.length} geldige adressen gevonden
                </span>
                {importPreview.errors.length > 0 && (
                  <span className="font-medium tabular-nums text-[var(--status-warning)]">
                    {importPreview.errors.length} regels overgeslagen
                  </span>
                )}
              </div>

              {importPreview.countryAssumed > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[var(--status-warning)]/40 bg-[var(--status-warning)]/10 px-3 py-2.5 text-[12px]">
                  <span className="text-[var(--text-primary)]">
                    Voor{" "}
                    <strong className="tabular-nums">
                      {importPreview.countryAssumed}
                    </strong>{" "}
                    adressen ontbreekt een land in het bestand. Welk land geldt
                    hiervoor?
                  </span>
                  <select
                    aria-label="Standaardland voor adressen zonder land"
                    value={importDefaultCountry}
                    onChange={(e) =>
                      void handleImportCountryChange(e.target.value)
                    }
                    className="h-8 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[12px] text-[var(--text-primary)]"
                  >
                    {COUNTRY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {importPreview.entries.length > 0 && (
                <div className="overflow-x-auto rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                  <table className="w-full border-collapse text-left text-[12px]">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[11px] text-[var(--text-secondary)]">
                        <th className="px-3 py-1.5">Naam</th>
                        <th className="px-3 py-1.5">Adres</th>
                        <th className="px-3 py-1.5">Plaats</th>
                        <th className="px-3 py-1.5">Land</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {importPreview.entries.slice(0, 5).map((row, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-1.5 font-medium text-[var(--text-primary)]">
                            {row.name}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--text-secondary)]">
                            {[row.address, row.postal_code]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </td>
                          <td className="px-3 py-1.5 text-[var(--text-primary)]">
                            {row.city}
                          </td>
                          <td className="px-3 py-1.5 tabular-nums text-[var(--text-secondary)]">
                            {row.country_code}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {importPreview.entries.length > 5 && (
                    <div className="border-t border-[var(--border-subtle)] px-3 py-1.5 text-[11px] text-[var(--text-secondary)]">
                      En nog {importPreview.entries.length - 5} andere adressen…
                    </div>
                  )}
                </div>
              )}

              {importPreview.errors.length > 0 && (
                <div className="rounded-[8px] border border-[var(--status-warning)]/40 bg-[var(--bg-surface)] p-3 space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--status-warning)]">
                    Overgeslagen regels:
                  </div>
                  <ul className="max-h-28 overflow-y-auto space-y-0.5 text-[11px] tabular-nums text-[var(--text-secondary)]">
                    {importPreview.errors.map((err, idx) => (
                      <li key={idx}>
                        Regel {err.row}: {err.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={importing || importPreview.entries.length === 0}
                  onClick={() => void handleConfirmImport()}
                  className="inline-flex h-9 items-center rounded-[8px] bg-[var(--accent-primary)] px-4 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                >
                  {importing
                    ? "Toevoegen..."
                    : `Toevoegen (${importPreview.entries.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowImportPanel(false);
                    setImportFile(null);
                    setImportPreview(null);
                    setImportParseError(null);
                  }}
                  className="h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Annuleren
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Paneel: Enkel adres toevoegen */}
      {showAddForm && (
        <form
          onSubmit={handleAddSingle}
          className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 space-y-3"
        >
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            Nieuw adres toevoegen
          </h3>
          <div className="grid gap-3 sm:grid-cols-6">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Naam / bedrijf (optioneel)
              </label>
              <input
                type="text"
                value={addForm.name}
                onChange={(e) =>
                  setAddForm({ ...addForm, name: e.target.value })
                }
                placeholder="Bijv. Voorbeeld Autobedrijf"
                className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Straat &amp; huisnummer (optioneel)
              </label>
              <input
                type="text"
                value={addForm.address}
                onChange={(e) =>
                  setAddForm({ ...addForm, address: e.target.value })
                }
                placeholder="Industrieweg 1"
                className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Postcode
              </label>
              <input
                type="text"
                value={addForm.postal_code}
                onChange={(e) =>
                  setAddForm({
                    ...addForm,
                    postal_code: e.target.value.toUpperCase(),
                  })
                }
                placeholder="5928 AB"
                className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Plaats *
              </label>
              <input
                type="text"
                required
                value={addForm.city}
                onChange={(e) =>
                  setAddForm({ ...addForm, city: e.target.value })
                }
                placeholder="Venlo"
                className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Land *
              </label>
              <select
                value={addForm.country_code}
                onChange={(e) =>
                  setAddForm({ ...addForm, country_code: e.target.value })
                }
                className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-6">
              <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">
                Notitie (optioneel)
              </label>
              <input
                type="text"
                value={addForm.notes}
                onChange={(e) =>
                  setAddForm({ ...addForm, notes: e.target.value })
                }
                placeholder="Melden bij de balie"
                className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={savingAdd}
              className="h-9 rounded-[8px] bg-[var(--accent-primary)] px-4 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {savingAdd ? "Toevoegen..." : "Toevoegen"}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setAddForm(EMPTY_FORM);
              }}
              className="h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[12px] font-medium text-[var(--text-secondary)]"
            >
              Annuleren
            </button>
          </div>
        </form>
      )}

      {/* Zoekveld */}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Zoek op naam, adres, postcode of plaats..."
          className="h-9 w-full rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-[12px] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
        />
      </div>

      {/* Lijst */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-12 animate-pulse rounded-[8px] bg-[var(--bg-elevated)]"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-[8px] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 p-3 text-[12px] text-[var(--status-danger)]">
          {loadError}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6 text-center text-[12px] text-[var(--text-secondary)]">
          {search.trim()
            ? "Geen adressen gevonden voor deze zoekopdracht."
            : "Uw adresboek is nog leeg. Voeg een adres toe of laad een lijst in uit Excel of CSV."}
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border-subtle)] rounded-[10px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          {filtered.map((entry) => {
            const isEditing = editingId === entry.id;
            const isConfirmingDelete = confirmDeleteId === entry.id;

            if (isEditing) {
              return (
                <li key={entry.id} className="p-3.5 space-y-2.5 bg-[var(--bg-surface)]">
                  <div className="grid gap-2.5 sm:grid-cols-6">
                    <input
                      type="text"
                      value={editForm.name}
                      onChange={(e) =>
                        setEditForm({ ...editForm, name: e.target.value })
                      }
                      placeholder="Naam"
                      className="sm:col-span-3 h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editForm.address}
                      onChange={(e) =>
                        setEditForm({ ...editForm, address: e.target.value })
                      }
                      placeholder="Adres"
                      className="sm:col-span-3 h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editForm.postal_code}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          postal_code: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="Postcode"
                      className="sm:col-span-2 h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editForm.city}
                      onChange={(e) =>
                        setEditForm({ ...editForm, city: e.target.value })
                      }
                      placeholder="Plaats *"
                      className="sm:col-span-2 h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <select
                      value={editForm.country_code}
                      onChange={(e) =>
                        setEditForm({
                          ...editForm,
                          country_code: e.target.value,
                        })
                      }
                      className="sm:col-span-2 h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    >
                      {COUNTRY_OPTIONS.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editForm.notes}
                      onChange={(e) =>
                        setEditForm({ ...editForm, notes: e.target.value })
                      }
                      placeholder="Notitie"
                      className="sm:col-span-6 h-9 rounded-[8px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-[12px] text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingEdit}
                      onClick={() => void handleSaveEdit(entry)}
                      className="inline-flex h-8 items-center gap-1 rounded-[6px] bg-[var(--accent-primary)] px-3 text-[12px] font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      {savingEdit ? "Opslaan..." : "Opslaan"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex h-8 items-center gap-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-[12px] text-[var(--text-secondary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                      Annuleren
                    </button>
                  </div>
                </li>
              );
            }

            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                    {entry.name}
                  </div>
                  <div className="truncate text-[11px] text-[var(--text-secondary)]">
                    {[entry.address, entry.postal_code, entry.city]
                      .filter(Boolean)
                      .join(", ")}{" "}
                    ({entry.country_code})
                    {entry.notes ? ` · ${entry.notes}` : ""}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  {isConfirmingDelete ? (
                    <>
                      <button
                        type="button"
                        disabled={deletingId === entry.id}
                        onClick={() => void handleDelete(entry.id)}
                        className="h-8 rounded-[6px] bg-[var(--status-danger)] px-2.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        {deletingId === entry.id ? "Bezig..." : "Verwijderen"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11px] text-[var(--text-secondary)]"
                      >
                        Annuleren
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        aria-label={`Wijzig ${entry.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setConfirmDeleteId(entry.id);
                        }}
                        aria-label={`Verwijder ${entry.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--status-danger)] hover:text-[var(--status-danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
