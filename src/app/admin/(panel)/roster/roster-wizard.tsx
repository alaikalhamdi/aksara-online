"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  GitCompareArrows,
  Info,
  RefreshCw,
  Upload,
  UserCheck,
  UserMinus,
  UserPlus,
} from "lucide-react";
import { useMemo, useRef, useState, useTransition } from "react";
import {
  formatWhatsappDisplay,
  identityKey,
  inspectRosterCsv,
  isMassRemoval,
  MASS_REMOVAL_RATIO,
  parseAngkatanValue,
  renamePairKey,
  type ExistingResident,
  type RenameDecision,
  type RosterEntry,
  type RosterInspection,
  type SyncPlan,
} from "@/lib/roster";
import {
  applyRosterSync,
  previewRosterSync,
  type RosterApplySummary,
  type RosterMode,
  type RosterPreviewData,
} from "./actions";

const MAX_CLIENT_CSV_BYTES = 512 * 1024;

type DiffTab = "added" | "leaving" | "renames" | "whatsapp" | "returning" | "notes";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function suggestAngkatanFromFileName(name: string): number | null {
  const aktMatch = /(?:angkatan|akt\.?)[\s._-]*([0-9]{2,4})/i.exec(name);
  if (aktMatch) {
    const parsed = parseAngkatanValue(aktMatch[1]);
    if (parsed !== null) return parsed;
  }
  const yearMatch = /(?:^|[^0-9])(20[0-9]{2})(?:[^0-9]|$)/.exec(name);
  if (yearMatch) {
    return parseAngkatanValue(yearMatch[1]);
  }
  return null;
}

function formatModeLabel(mode: RosterMode, scopedAngkatans: number[]): string {
  if (mode === "add") return "Tambah penghuni baru";
  if (mode === "sync_angkatan") {
    return scopedAngkatans.length > 0
      ? `Sinkronisasi per angkatan (Akt ${scopedAngkatans.join(", ")})`
      : "Sinkronisasi per angkatan";
  }
  return "Sinkronisasi penuh";
}

function formatDelimiterLabel(delimiter: "," | ";" | "\t"): string {
  if (delimiter === ";") return "titik koma (;)";
  if (delimiter === "\t") return "tab";
  return "koma (,)";
}

function buildPartialResolved(
  plan: SyncPlan,
  decisions: Record<string, RenameDecision>,
) {
  const renamed: { entry: RosterEntry; resident: ExistingResident }[] = [];
  const usedResidentIds = new Set<string>();
  const usedEntryKeys = new Set<string>();
  let decidedCount = 0;

  for (const pair of plan.possibleRenames) {
    const key = renamePairKey(pair.resident.id, pair.entry);
    const decision = decisions[key];
    if (decision === "rename" || decision === "separate") {
      decidedCount += 1;
    }
    if (decision === "rename") {
      const entryKey = identityKey(pair.entry);
      if (!usedResidentIds.has(pair.resident.id) && !usedEntryKeys.has(entryKey)) {
        usedResidentIds.add(pair.resident.id);
        usedEntryKeys.add(entryKey);
        renamed.push(pair);
      }
    }
  }

  const spellingUpdates = plan.staying.filter(
    ({ entry, resident }) => entry.full_name !== resident.full_name,
  );
  const whatsappUpdates = plan.staying.filter(
    ({ entry, resident }) => entry.whatsapp !== null && entry.whatsapp !== resident.whatsapp,
  );

  return {
    decidedCount,
    totalPossibleRenames: plan.possibleRenames.length,
    added: plan.added.filter((e) => !usedEntryKeys.has(identityKey(e))),
    leaving: plan.leaving.filter((r) => !usedResidentIds.has(r.id)),
    returning: plan.returning,
    staying: plan.staying,
    renamed,
    spellingUpdates,
    whatsappUpdates,
  };
}

function pickInitialTab(plan: SyncPlan): DiffTab {
  if (plan.added.length > 0) return "added";
  if (plan.leaving.length > 0) return "leaving";
  if (plan.staying.some((s) => s.entry.full_name !== s.resident.full_name)) {
    return "renames";
  }
  if (plan.staying.some((s) => s.entry.whatsapp !== null && s.entry.whatsapp !== s.resident.whatsapp)) {
    return "whatsapp";
  }
  if (plan.returning.length > 0) return "returning";
  if (plan.possibleRenames.length > 0) return "renames";
  return "notes";
}

export function RosterSyncWizard() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<RosterMode>("sync");
  const [fileName, setFileName] = useState<string>("");
  const [fileBytes, setFileBytes] = useState<number>(0);
  const [csvText, setCsvText] = useState<string>("");
  const [inspection, setInspection] = useState<RosterInspection | null>(null);
  const [defaultAngkatanInput, setDefaultAngkatanInput] = useState<string>("");
  const [isDragging, setIsDragging] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [staleWarning, setStaleWarning] = useState<string | null>(null);
  const [preview, setPreview] = useState<RosterPreviewData | null>(null);
  const [decisions, setDecisions] = useState<Record<string, RenameDecision>>({});
  const [conflictHint, setConflictHint] = useState<string | null>(null);
  const [confirmLargeRemoval, setConfirmLargeRemoval] = useState(false);
  const [activeTab, setActiveTab] = useState<DiffTab>("added");
  const [appliedSummary, setAppliedSummary] = useState<RosterApplySummary | null>(
    null,
  );

  const [isPreviewPending, startPreviewTransition] = useTransition();
  const [isApplyPending, startApplyTransition] = useTransition();

  const parsedDefaultAngkatan = useMemo(() => {
    const trimmed = defaultAngkatanInput.trim();
    if (!trimmed) return null;
    return parseAngkatanValue(trimmed);
  }, [defaultAngkatanInput]);

  const suggestedAngkatan = useMemo(
    () => (fileName ? suggestAngkatanFromFileName(fileName) : null),
    [fileName],
  );

  const resolved = useMemo(() => {
    if (!preview) return null;
    return buildPartialResolved(preview.plan, decisions);
  }, [preview, decisions]);

  async function handleFileSelected(file: File | null | undefined) {
    if (!file) return;
    setErrorMessage(null);
    setStaleWarning(null);
    setAppliedSummary(null);

    if (file.size === 0) {
      setErrorMessage("File CSV kosong.");
      return;
    }
    if (file.size > MAX_CLIENT_CSV_BYTES) {
      setErrorMessage(
        `Ukuran file ${formatFileSize(file.size)} melebihi batas maksimal 512 KB.`,
      );
      return;
    }

    try {
      const text = await file.text();
      if (!text.trim()) {
        setErrorMessage("File CSV tidak berisi teks.");
        return;
      }
      const nextInspection = inspectRosterCsv(text);
      setFileName(file.name);
      setFileBytes(file.size);
      setCsvText(text);
      setInspection(nextInspection);
      setDefaultAngkatanInput("");
      setPreview(null);
      setDecisions({});
      setConflictHint(null);
      setConfirmLargeRemoval(false);
      if (!nextInspection.ok) {
        setErrorMessage(nextInspection.error);
      }
    } catch {
      setErrorMessage("Gagal membaca file CSV dari perangkat.");
    }
  }

  function runPreview(targetMode: RosterMode = mode) {
    if (!csvText.trim()) {
      setErrorMessage("Pilih file CSV terlebih dahulu.");
      return;
    }
    if (inspection && !inspection.ok) {
      setErrorMessage(inspection.error);
      return;
    }
    if (inspection?.ok && inspection.needsDefaultAngkatan && parsedDefaultAngkatan === null) {
      setErrorMessage(
        "Isi angkatan untuk file CSV ini terlebih dahulu (mis. 26 atau 2026).",
      );
      return;
    }
    if (defaultAngkatanInput.trim() && parsedDefaultAngkatan === null) {
      setErrorMessage(
        "Angkatan bawaan harus berupa angka 2 digit (mis. 26) atau 4 digit (mis. 2026).",
      );
      return;
    }

    setErrorMessage(null);
    setStaleWarning(null);
    setAppliedSummary(null);
    setConflictHint(null);

    startPreviewTransition(async () => {
      const res = await previewRosterSync({
        csvText,
        fileName: fileName || "roster.csv",
        mode: targetMode,
        defaultAngkatan: parsedDefaultAngkatan,
      });

      if (res.status === "error") {
        setErrorMessage(res.message);
        return;
      }

      setPreview(res.preview);
      setDecisions({});
      setConfirmLargeRemoval(false);
      setActiveTab(pickInitialTab(res.preview.plan));
    });
  }

  function handleModeChange(nextMode: RosterMode) {
    setMode(nextMode);
    if (preview && csvText) {
      // Re-run preview cleanly when mode switches so the diff matches the chosen mode.
      runPreview(nextMode);
    }
  }

  function handleReset() {
    setFileName("");
    setFileBytes(0);
    setCsvText("");
    setInspection(null);
    setDefaultAngkatanInput("");
    setPreview(null);
    setDecisions({});
    setConflictHint(null);
    setConfirmLargeRemoval(false);
    setErrorMessage(null);
    setStaleWarning(null);
    setAppliedSummary(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function setPairDecision(
    pair: SyncPlan["possibleRenames"][number],
    decision: RenameDecision,
  ) {
    if (!preview) return;
    const key = renamePairKey(pair.resident.id, pair.entry);
    const entryKey = identityKey(pair.entry);

    setDecisions((prev) => {
      const next: Record<string, RenameDecision> = { ...prev, [key]: decision };
      let cleared = 0;

      if (decision === "rename") {
        // Prevent selecting the same DB resident or CSV row in more than one "rename" pair.
        for (const other of preview.plan.possibleRenames) {
          const otherKey = renamePairKey(other.resident.id, other.entry);
          if (otherKey === key) continue;
          if (
            next[otherKey] === "rename" &&
            (other.resident.id === pair.resident.id ||
              identityKey(other.entry) === entryKey)
          ) {
            next[otherKey] = "separate";
            cleared += 1;
          }
        }
      }

      setConflictHint(
        cleared > 0
          ? `${cleared} pasangan lain yang memakai nama/baris yang sama otomatis diubah ke "Orang berbeda".`
          : null,
      );
      return next;
    });
  }

  function handleApply() {
    if (!preview || !resolved) return;
    setErrorMessage(null);
    setStaleWarning(null);

    startApplyTransition(async () => {
      const res = await applyRosterSync({
        csvText,
        fileName: preview.fileName,
        mode: preview.mode,
        defaultAngkatan: preview.defaultAngkatan,
        fingerprint: preview.fingerprint,
        decisions,
        confirmLargeRemoval,
      });

      if (res.status === "stale") {
        setStaleWarning(res.message);
        return;
      }
      if (res.status !== "ok") {
        setErrorMessage(res.message);
        return;
      }

      setAppliedSummary(res.summary);
      setPreview(null);
      setDecisions({});
      setConflictHint(null);
      setConfirmLargeRemoval(false);
      router.refresh();
    });
  }

  const massRemovalTriggered =
    preview && resolved
      ? isMassRemoval(preview.activeInScopeCount, resolved.leaving.length)
      : false;

  const undecidedCount = resolved
    ? resolved.totalPossibleRenames - resolved.decidedCount
    : 0;

  const totalPendingChanges = resolved
    ? resolved.added.length +
      resolved.renamed.length +
      resolved.returning.length +
      resolved.spellingUpdates.length +
      resolved.whatsappUpdates.length +
      resolved.leaving.length
    : 0;

  const canApply =
    Boolean(preview && resolved) &&
    !isApplyPending &&
    !isPreviewPending &&
    undecidedCount === 0 &&
    (!massRemovalTriggered || confirmLargeRemoval) &&
    totalPendingChanges > 0;

  const renameChanges = useMemo(() => {
    if (!resolved) return [];
    return [
      ...resolved.renamed.map((item) => ({
        ...item,
        kindLabel: "Konfirmasi salah ketik",
      })),
      ...resolved.spellingUpdates.map((item) => ({
        ...item,
        kindLabel: "Perapihan kapital/ejaan",
      })),
    ];
  }, [resolved]);

  return (
    <div className="space-y-6">
      {appliedSummary && (
        <section
          role="status"
          className="card border-ok-line bg-ok-bg p-5 text-ink"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-ok"
                aria-hidden="true"
              />
              <div>
                <h2 className="font-serif text-lg font-bold text-ink">
                  Sinkronisasi roster selesai
                </h2>
                <p className="mt-1 text-sm text-ink-muted">
                  File <strong className="text-ink">{appliedSummary.fileName}</strong>{" "}
                  ({formatModeLabel(appliedSummary.mode, appliedSummary.scopedAngkatans)})
                </p>
                <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <li>
                    Baru: <strong className="tabular-nums">{appliedSummary.added}</strong>
                  </li>
                  <li>
                    Ubah nama:{" "}
                    <strong className="tabular-nums">
                      {appliedSummary.renamed + appliedSummary.spellingUpdates}
                    </strong>
                  </li>
                  <li>
                    Perbarui WA:{" "}
                    <strong className="tabular-nums">{appliedSummary.whatsappUpdates}</strong>
                  </li>
                  <li>
                    Masuk kembali:{" "}
                    <strong className="tabular-nums">{appliedSummary.returning}</strong>
                  </li>
                  <li>
                    Pascahuni:{" "}
                    <strong className="tabular-nums">{appliedSummary.leaving}</strong>
                    {appliedSummary.leavingKeepsAccess > 0 && (
                      <span className="text-ink-muted">
                        {" "}
                        ({appliedSummary.leavingKeepsAccess} tetap punya akses)
                      </span>
                    )}
                  </li>
                  <li>
                    Tetap:{" "}
                    <strong className="tabular-nums">{appliedSummary.staying}</strong>
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link href="/admin/penghuni" className="btn-primary admin-btn admin-btn-sm">
                Lihat Data Penghuni
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <button
                type="button"
                onClick={handleReset}
                className="btn-secondary admin-btn admin-btn-sm"
              >
                Unggah CSV Lain
              </button>
            </div>
          </div>
        </section>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-err-line bg-err-bg px-4 py-3 text-sm text-err"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="font-medium">{errorMessage}</p>
        </div>
      )}

      {staleWarning && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-err-line bg-warn-bg px-4 py-3 text-sm text-warn"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p className="font-medium">{staleWarning}</p>
          </div>
          <button
            type="button"
            onClick={() => runPreview()}
            disabled={isPreviewPending}
            className="btn-secondary admin-btn admin-btn-sm"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Periksa ulang CSV
          </button>
        </div>
      )}

      {/* Step 1: Mode selection + CSV file upload */}
      <section className="card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft pb-3">
          <div>
            <h2 className="font-serif text-lg font-bold text-ink">
              1. Pilih Mode &amp; Unggah File CSV
            </h2>
            <p className="text-xs text-ink-muted">
              Pemeriksaan bersifat baca-saja (pratinjau). Belum ada data yang berubah
              sebelum Anda menekan tombol Terapkan.
            </p>
          </div>
          {(csvText || preview) && (
            <button
              type="button"
              onClick={handleReset}
              className="btn-quiet admin-btn admin-btn-sm"
            >
              Mulai Ulang
            </button>
          )}
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink">
            Mode sinkronisasi
          </legend>
          <div className="grid gap-3 lg:grid-cols-3">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                mode === "sync"
                  ? "border-plum bg-plum-tint/50"
                  : "border-line-soft bg-paper/40 hover:bg-paper/70"
              }`}
            >
              <input
                type="radio"
                name="roster-mode"
                value="sync"
                checked={mode === "sync"}
                onChange={() => handleModeChange("sync")}
                className="mt-1 h-4 w-4 shrink-0"
              />
              <div>
                <p className="text-sm font-semibold text-ink">
                  Sinkronisasi penuh (semua angkatan)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  CSV berisi seluruh penghuni aktif lintas angkatan. Penghuni
                  aktif yang tidak ada di CSV akan ditandai pascahuni (riwayat
                  &amp; pegawai tetap aman).
                </p>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                mode === "sync_angkatan"
                  ? "border-plum bg-plum-tint/50"
                  : "border-line-soft bg-paper/40 hover:bg-paper/70"
              }`}
            >
              <input
                type="radio"
                name="roster-mode"
                value="sync_angkatan"
                checked={mode === "sync_angkatan"}
                onChange={() => handleModeChange("sync_angkatan")}
                className="mt-1 h-4 w-4 shrink-0"
              />
              <div>
                <p className="text-sm font-semibold text-ink">
                  Sinkronisasi per angkatan
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  CSV berisi penghuni aktif untuk angkatan tertentu saja (mis.
                  rekap resmi Akt 26). Hanya angkatan di CSV yang disinkronkan;
                  angkatan lain tidak tersentuh.
                </p>
              </div>
            </label>

            <label
              className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                mode === "add"
                  ? "border-plum bg-plum-tint/50"
                  : "border-line-soft bg-paper/40 hover:bg-paper/70"
              }`}
            >
              <input
                type="radio"
                name="roster-mode"
                value="add"
                checked={mode === "add"}
                onChange={() => handleModeChange("add")}
                className="mt-1 h-4 w-4 shrink-0"
              />
              <div>
                <p className="text-sm font-semibold text-ink">
                  Tambah penghuni baru saja
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Untuk penghuni susulan di tengah tahun (mis. Batch 2). Hanya
                  menambah baru atau mengaktifkan kembali; tidak ada yang
                  ditandai pascahuni.
                </p>
              </div>
            </label>
          </div>
        </fieldset>

        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <input
              ref={fileInputRef}
              id="roster-csv-input"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => handleFileSelected(e.target.files?.[0])}
            />
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                void handleFileSelected(e.dataTransfer.files?.[0]);
              }}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-7 text-center transition-colors ${
                isDragging
                  ? "border-plum bg-plum-tint/50"
                  : "border-line bg-paper/35"
              }`}
            >
              <FileSpreadsheet
                className="h-8 w-8 text-plum"
                aria-hidden="true"
              />
              {fileName ? (
                <div className="mt-2 space-y-1">
                  <p className="text-sm font-semibold text-ink">{fileName}</p>
                  <p className="text-xs text-ink-muted">
                    {formatFileSize(fileBytes)} · Siap diperiksa
                  </p>
                </div>
              ) : (
                <div className="mt-2 space-y-1">
                  <p className="text-sm font-semibold text-ink">
                    Tarik file CSV ke sini, atau pilih dari perangkat
                  </p>
                  <p className="text-xs text-ink-muted">
                    Ekspor dari Google Sheets / Excel (.csv, maksimal 512 KB)
                  </p>
                </div>
              )}

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <label
                  htmlFor="roster-csv-input"
                  className="btn-secondary admin-btn admin-btn-sm cursor-pointer"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  {fileName ? "Ganti File CSV" : "Pilih File CSV"}
                </label>

                <button
                  type="button"
                  onClick={() => runPreview()}
                  disabled={
                    !csvText ||
                    (inspection !== null && !inspection.ok) ||
                    isPreviewPending ||
                    isApplyPending
                  }
                  className="btn-primary admin-btn admin-btn-sm"
                >
                  {isPreviewPending
                    ? "Memeriksa CSV…"
                    : preview
                      ? "Periksa Ulang CSV"
                      : "Periksa CSV (Pratinjau)"}
                </button>
              </div>
            </div>

            {inspection?.ok && (
              <div className="mt-3 space-y-3 rounded-xl border border-line-soft bg-paper/45 p-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-ink">
                    Kolom terdeteksi (baris {inspection.columns.headerRow}, pemisah{" "}
                    {formatDelimiterLabel(inspection.columns.delimiter)})
                  </p>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <span className="rounded-md border border-line-soft bg-card px-2 py-0.5 text-ink">
                      Nama: <strong>{inspection.columns.name}</strong>
                    </span>
                    <span className="rounded-md border border-line-soft bg-card px-2 py-0.5 text-ink">
                      Kampus:{" "}
                      <strong>
                        {inspection.columns.kampus ?? inspection.columns.kampusCode}
                      </strong>
                    </span>
                    <span className="rounded-md border border-line-soft bg-card px-2 py-0.5 text-ink">
                      Angkatan:{" "}
                      <strong>
                        {inspection.columns.angkatan ??
                          inspection.columns.nimp ??
                          "tidak ada di CSV"}
                      </strong>
                    </span>
                    {inspection.columns.status && (
                      <span className="rounded-md border border-line-soft bg-card px-2 py-0.5 text-ink">
                        Status: <strong>{inspection.columns.status}</strong> (hanya AKTIF)
                      </span>
                    )}
                    {inspection.columns.whatsapp && (
                      <span className="rounded-md border border-line-soft bg-card px-2 py-0.5 text-ink">
                        WhatsApp: <strong>{inspection.columns.whatsapp}</strong>
                      </span>
                    )}
                  </div>
                </div>

                {inspection.needsDefaultAngkatan && (
                  <div className="space-y-2 border-t border-line-soft pt-3">
                    <div>
                      <label
                        htmlFor="roster-default-angkatan"
                        className="block text-sm font-semibold text-ink"
                      >
                        Angkatan untuk file CSV ini
                      </label>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        File ini tidak memiliki kolom <code className="text-ink">Angkatan</code>,{" "}
                        <code className="text-ink">Tahun Masuk</code>, atau{" "}
                        <code className="text-ink">NIMP</code> (seperti sheet{" "}
                        <code className="text-ink">DATA MENTAH (FINAL)</code>). Masukkan tahun masuknya.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id="roster-default-angkatan"
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={defaultAngkatanInput}
                        onChange={(e) => {
                          setDefaultAngkatanInput(e.target.value);
                          setPreview(null);
                          setErrorMessage(null);
                        }}
                        placeholder="26 atau 2026"
                        className="w-36 rounded-lg border border-line bg-card px-3 text-base text-ink"
                      />
                      {suggestedAngkatan !== null &&
                        parsedDefaultAngkatan !== suggestedAngkatan && (
                          <button
                            type="button"
                            onClick={() => {
                              setDefaultAngkatanInput(String(suggestedAngkatan));
                              setPreview(null);
                              setErrorMessage(null);
                            }}
                            className="btn-secondary admin-btn admin-btn-sm"
                          >
                            Gunakan {suggestedAngkatan} (dari nama file)
                          </button>
                        )}
                    </div>
                    {mode === "sync" && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-ochre-soft/50 px-3 py-2 text-xs text-ink">
                        <span>
                          File satu angkatan? Gunakan mode{" "}
                          <strong>Sinkronisasi per angkatan</strong> agar angkatan lain
                          tidak ditandai pascahuni.
                        </span>
                        <button
                          type="button"
                          onClick={() => handleModeChange("sync_angkatan")}
                          className="btn-secondary admin-btn admin-btn-sm shrink-0"
                        >
                          Pilih Per Angkatan
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <aside className="rounded-xl border border-line-soft bg-paper/50 p-4 text-xs leading-relaxed text-ink-muted">
            <p className="flex items-center gap-1.5 font-semibold text-ink">
              <Info className="h-4 w-4 text-plum" aria-hidden="true" />
              Format kolom CSV yang dibaca
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-4">
              <li>
                <strong className="text-ink">Nama:</strong>{" "}
                <code className="text-ink">Nama Lengkap</code> atau{" "}
                <code className="text-ink">Nama</code> (huruf kapital penuh
                otomatis dirapikan).
              </li>
              <li>
                <strong className="text-ink">Kampus:</strong>{" "}
                <code className="text-ink">Kampus</code>,{" "}
                <code className="text-ink">Universitas</code>, atau{" "}
                <code className="text-ink">Kode Kampus</code>. Nama universitas
                otomatis diringkas ke{" "}
                <code className="text-ink">ITS</code>,{" "}
                <code className="text-ink">UNAIR</code>,{" "}
                <code className="text-ink">UNESA</code>,{" "}
                <code className="text-ink">UPNVJT</code>.
              </li>
              <li>
                <strong className="text-ink">Angkatan:</strong>{" "}
                <code className="text-ink">Angkatan</code>,{" "}
                <code className="text-ink">Tahun Masuk</code>, atau 2 digit awal{" "}
                <code className="text-ink">NIMP</code> (2 atau 4 digit, mis.{" "}
                <code className="text-ink">26</code> /{" "}
                <code className="text-ink">2026</code>). Jika tidak ada di CSV,
                isi kolom Angkatan bawaan setelah memilih file.
              </li>
              <li>
                <strong className="text-ink">Status (opsional):</strong> jika ada{" "}
                <code className="text-ink">Status Penghuni</code>, hanya baris{" "}
                <code className="text-ink">AKTIF</code> (atau kosong) yang
                diproses.
              </li>
              <li>
                <strong className="text-ink">WhatsApp (opsional):</strong>{" "}
                <code className="text-ink">Nomor WhatsApp</code> /{" "}
                <code className="text-ink">WhatsApp</code> (atau{" "}
                <code className="text-ink">No. HP</code> jika kolom WA kosong).
                Disimpan untuk pengingat keterlambatan buku di logbook/admin;
                tidak pernah ditampilkan di <code className="text-ink">/absen</code>.
              </li>
              <li>
                Kolom pribadi lain (<code className="text-ink">Alamat Email</code>,{" "}
                <code className="text-ink">NIK</code>,{" "}
                <code className="text-ink">Prodi</code>, dll.) tetap diabaikan.
                Mendukung pemisah <code className="text-ink">,</code>,{" "}
                <code className="text-ink">;</code>, dan header multi-baris Excel.
              </li>
            </ul>
          </aside>
        </div>
      </section>

      {/* Step 2: Preview & interactive resolution */}
      {preview && resolved && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-bold text-ink">
                2. Pratinjau Perubahan
              </h2>
              <p className="text-xs text-ink-muted">
                Dibaca <strong className="text-ink">{preview.parsedCount}</strong>{" "}
                penghuni unik dari {preview.sourceRows} baris CSV
                {preview.scopedAngkatans.length > 0 && (
                  <>
                    {" "}
                    · Angkatan{" "}
                    <strong className="text-ink tabular-nums">
                      {preview.scopedAngkatans.join(", ")}
                    </strong>
                  </>
                )}
                {preview.skippedInactive > 0 && (
                  <>
                    {" "}
                    ·{" "}
                    <strong className="text-ink tabular-nums">
                      {preview.skippedInactive}
                    </strong>{" "}
                    non-aktif dilewati
                  </>
                )}{" "}
                ·{" "}
                <strong className="text-ink">{resolved.staying.length}</strong>{" "}
                penghuni tetap tidak berubah
              </p>
            </div>
          </div>

          {/* 4 KPI summary cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-4">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs font-medium">Penghuni Baru</span>
                <UserPlus className="h-4 w-4 text-plum" aria-hidden="true" />
              </div>
              <p className="mt-1.5 font-serif text-2xl font-bold tabular-nums text-ink">
                {resolved.added.length}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Akan ditambahkan ke database
              </p>
            </div>

            <div className="card p-4">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs font-medium">Ubah / Rapikan Nama</span>
                <GitCompareArrows
                  className="h-4 w-4 text-plum"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1.5 font-serif text-2xl font-bold tabular-nums text-ink">
                {resolved.renamed.length + resolved.spellingUpdates.length}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {resolved.renamed.length} konfirmasi salah ketik ·{" "}
                {resolved.spellingUpdates.length} ejaan/kapital
              </p>
            </div>

            <div className="card p-4">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs font-medium">Masuk Kembali</span>
                <UserCheck className="h-4 w-4 text-plum" aria-hidden="true" />
              </div>
              <p className="mt-1.5 font-serif text-2xl font-bold tabular-nums text-ink">
                {resolved.returning.length}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                Pascahuni yang kembali aktif
              </p>
            </div>

            <div className="card p-4">
              <div className="flex items-center justify-between text-ink-muted">
                <span className="text-xs font-medium">Ditandai Pascahuni</span>
                <UserMinus className="h-4 w-4 text-plum" aria-hidden="true" />
              </div>
              <p className="mt-1.5 font-serif text-2xl font-bold tabular-nums text-ink">
                {resolved.leaving.length}
              </p>
              <p className="mt-0.5 text-xs text-ink-muted">
                {resolved.leaving.filter((r) => r.keeps_access).length > 0
                  ? `${resolved.leaving.filter((r) => r.keeps_access).length} eks-anggota tetap punya akses`
                  : preview.mode === "add"
                    ? "Mode tambah saja"
                    : "Riwayat kunjungan tetap disimpan"}
              </p>
            </div>
          </div>

          {/* Option B: Interactive typo resolution */}
          {preview.plan.possibleRenames.length > 0 && (
            <section className="card border-ochre bg-card">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft bg-ochre-soft/60 px-5 py-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-5 w-5 shrink-0 text-warn"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-serif text-base font-bold text-ink">
                      Kemungkinan salah ketik ({preview.plan.possibleRenames.length}{" "}
                      pasangan)
                    </h3>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      Nama berikut mirip dengan penghuni yang tidak ada di CSV pada
                      kampus dan angkatan yang sama. Pilih keputusan untuk tiap
                      pasangan sebelum menerapkan perubahan.
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                    undecidedCount === 0
                      ? "border-ok-line bg-ok-bg text-ok"
                      : "border-line bg-warn-bg text-warn"
                  }`}
                >
                  {undecidedCount === 0
                    ? "Semua sudah dipilih"
                    : `${resolved.decidedCount} dari ${resolved.totalPossibleRenames} dipilih`}
                </span>
              </div>

              {conflictHint && (
                <p className="border-b border-line-soft bg-paper/60 px-5 py-2 text-xs text-ink-muted">
                  {conflictHint}
                </p>
              )}

              <div className="overflow-x-auto">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Nama di Database (Pascahuni?)</th>
                      <th>Nama di CSV (Baris)</th>
                      <th>Kampus &amp; Angkatan</th>
                      <th>Keputusan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.plan.possibleRenames.map((pair) => {
                      const key = renamePairKey(pair.resident.id, pair.entry);
                      const decision = decisions[key];
                      return (
                        <tr key={key}>
                          <td className="font-medium text-ink">
                            {pair.resident.full_name}
                          </td>
                          <td className="font-medium text-ink">
                            {pair.entry.full_name}{" "}
                            <span className="text-xs font-normal text-ink-muted">
                              (baris {pair.entry.line})
                            </span>
                          </td>
                          <td className="tabular-nums text-ink-muted">
                            {pair.entry.kampus} {pair.entry.angkatan}
                          </td>
                          <td>
                            <div
                              className="flex flex-wrap gap-2"
                              role="group"
                              aria-label={`Keputusan untuk ${pair.resident.full_name}`}
                            >
                              <button
                                type="button"
                                onClick={() => setPairDecision(pair, "rename")}
                                aria-pressed={decision === "rename"}
                                className={`admin-btn admin-btn-sm border ${
                                  decision === "rename"
                                    ? "border-plum bg-plum text-paper"
                                    : "border-line bg-card text-ink hover:bg-paper"
                                }`}
                              >
                                Orang yang sama (perbarui nama)
                              </button>
                              <button
                                type="button"
                                onClick={() => setPairDecision(pair, "separate")}
                                aria-pressed={decision === "separate"}
                                className={`admin-btn admin-btn-sm border ${
                                  decision === "separate"
                                    ? "border-ink bg-ink text-paper"
                                    : "border-line bg-card text-ink hover:bg-paper"
                                }`}
                              >
                                Orang berbeda
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Mass move-out guardrail (>75%) */}
          {massRemovalTriggered && (
            <section
              role="alert"
              className="rounded-xl border-2 border-err-line bg-err-bg p-5 text-ink"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-err"
                  aria-hidden="true"
                />
                <div className="space-y-3">
                  <div>
                    <h3 className="font-serif text-base font-bold text-err">
                      Peringatan: lebih dari{" "}
                      {Math.round(MASS_REMOVAL_RATIO * 100)}% penghuni aktif akan
                      ditandai pascahuni
                    </h3>
                    <p className="mt-1 text-sm text-ink">
                      Sebanyak{" "}
                      <strong className="tabular-nums">
                        {resolved.leaving.length}
                      </strong>{" "}
                      dari{" "}
                      <strong className="tabular-nums">
                        {preview.activeInScopeCount}
                      </strong>{" "}
                      {preview.mode === "sync_angkatan" &&
                      preview.scopedAngkatans.length > 0 ? (
                        <>
                          penghuni aktif angkatan{" "}
                          <strong className="tabular-nums">
                            {preview.scopedAngkatans.join(", ")}
                          </strong>
                        </>
                      ) : (
                        "penghuni aktif saat ini"
                      )}{" "}
                      tidak ditemukan di CSV. Pastikan file dan mode sudah tepat —
                      jika hanya menambah beberapa orang baru, pilih mode{" "}
                      <strong>Tambah penghuni baru saja</strong>.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-ink">
                    <input
                      type="checkbox"
                      checked={confirmLargeRemoval}
                      onChange={(e) => setConfirmLargeRemoval(e.target.checked)}
                      className="h-4 w-4 rounded border-err-line"
                    />
                    Saya sudah memeriksa daftar pascahuni di bawah dan yakin file
                    ini benar.
                  </label>
                </div>
              </div>
            </section>
          )}

          {/* Tabbed diff inspector */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
              <div className="flex flex-wrap gap-1.5" role="tablist">
                {(
                  [
                    {
                      id: "added",
                      label: "Baru",
                      count: resolved.added.length,
                    },
                    {
                      id: "leaving",
                      label: "Pascahuni",
                      count: resolved.leaving.length,
                    },
                    {
                      id: "renames",
                      label: "Ubah Nama",
                      count: renameChanges.length,
                    },
                    {
                      id: "whatsapp",
                      label: "Nomor WA",
                      count: resolved.whatsappUpdates.length,
                    },
                    {
                      id: "returning",
                      label: "Masuk Kembali",
                      count: resolved.returning.length,
                    },
                    {
                      id: "notes",
                      label: "Catatan CSV",
                      count: preview.notes.length,
                    },
                  ] as const
                ).map((tab) => {
                  const selected = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveTab(tab.id)}
                      className={
                        selected
                          ? "admin-btn admin-btn-sm bg-plum text-paper"
                          : "admin-btn admin-btn-sm text-ink-muted hover:bg-paper/70 hover:text-ink"
                      }
                    >
                      {tab.label}
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-xs tabular-nums ${
                          selected
                            ? "bg-paper/20 text-paper"
                            : "bg-paper text-ink"
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="max-h-[420px] overflow-auto">
              {activeTab === "added" &&
                (resolved.added.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-ink-muted">
                    Tidak ada penghuni baru yang akan ditambahkan.
                  </p>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Baris CSV</th>
                        <th>Nama Lengkap</th>
                        <th>Kampus</th>
                        <th>Angkatan</th>
                        <th>WhatsApp</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resolved.added.map((e) => (
                        <tr key={`${e.line}-${identityKey(e)}`}>
                          <td className="tabular-nums text-ink-muted">
                            {e.line}
                          </td>
                          <td className="font-medium text-ink">
                            {e.full_name}
                          </td>
                          <td>{e.kampus}</td>
                          <td className="tabular-nums">{e.angkatan}</td>
                          <td className="whitespace-nowrap tabular-nums text-ink-muted">
                            {e.whatsapp ? formatWhatsappDisplay(e.whatsapp) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeTab === "leaving" &&
                (resolved.leaving.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-ink-muted">
                    {preview.mode === "add"
                      ? 'Mode "Tambah penghuni baru saja" tidak menandai penghuni sebagai pascahuni.'
                      : "Tidak ada penghuni yang akan ditandai pascahuni."}
                  </p>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Nama Lengkap</th>
                        <th>Kampus</th>
                        <th>Angkatan</th>
                        <th>Izin Perpustakaan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resolved.leaving.map((r) => (
                        <tr key={r.id}>
                          <td className="font-medium text-ink">
                            {r.full_name}
                          </td>
                          <td>{r.kampus}</td>
                          <td className="tabular-nums">{r.angkatan}</td>
                          <td>
                            {r.keeps_access ? (
                              <span className="inline-block rounded-md border border-ok-line bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok">
                                Tetap punya akses (eks-anggota)
                              </span>
                            ) : (
                              <span className="text-xs text-ink-muted">
                                Berakhir
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeTab === "renames" &&
                (renameChanges.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-ink-muted">
                    Belum ada pembaruan nama yang dipilih atau ditemukan.
                  </p>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Nama Lama (Database)</th>
                        <th>Nama Baru (CSV)</th>
                        <th>Kampus &amp; Angkatan</th>
                        <th>Jenis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {renameChanges.map((item) => (
                        <tr key={`${item.resident.id}-${item.entry.line}`}>
                          <td className="text-ink-muted line-through">
                            {item.resident.full_name}
                          </td>
                          <td className="font-medium text-ink">
                            {item.entry.full_name}
                          </td>
                          <td className="tabular-nums">
                            {item.entry.kampus} {item.entry.angkatan}
                          </td>
                          <td>
                            <span className="inline-block rounded-md border border-line-soft bg-paper px-2 py-0.5 text-xs text-ink">
                              {item.kindLabel}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeTab === "whatsapp" &&
                (resolved.whatsappUpdates.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-ink-muted">
                    Tidak ada pembaruan nomor WhatsApp untuk penghuni yang sudah terdaftar.
                  </p>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Nama Lengkap</th>
                        <th>Kampus &amp; Angkatan</th>
                        <th>Nomor Lama</th>
                        <th>Nomor Baru (CSV)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resolved.whatsappUpdates.map(({ entry, resident }) => (
                        <tr key={`${resident.id}-${entry.line}`}>
                          <td className="font-medium text-ink">
                            {entry.full_name}
                          </td>
                          <td className="tabular-nums text-ink-muted">
                            {entry.kampus} {entry.angkatan}
                          </td>
                          <td className="whitespace-nowrap tabular-nums text-ink-muted">
                            {resident.whatsapp ? formatWhatsappDisplay(resident.whatsapp) : "Belum ada"}
                          </td>
                          <td className="whitespace-nowrap font-medium tabular-nums text-ink">
                            {entry.whatsapp ? formatWhatsappDisplay(entry.whatsapp) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeTab === "returning" &&
                (resolved.returning.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-ink-muted">
                    Tidak ada penghuni pascahuni yang masuk kembali.
                  </p>
                ) : (
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Nama Lengkap</th>
                        <th>Kampus</th>
                        <th>Angkatan</th>
                        <th>Baris CSV</th>
                      </tr>
                    </thead>
                    <tbody>
                      {resolved.returning.map(({ entry, resident }) => (
                        <tr key={resident.id}>
                          <td className="font-medium text-ink">
                            {entry.full_name}
                          </td>
                          <td>{entry.kampus}</td>
                          <td className="tabular-nums">{entry.angkatan}</td>
                          <td className="tabular-nums text-ink-muted">
                            {entry.line}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}

              {activeTab === "notes" &&
                (preview.notes.length === 0 ? (
                  <p className="px-5 py-8 text-center text-sm text-ink-muted">
                    Tidak ada duplikat atau baris bermasalah di CSV.
                  </p>
                ) : (
                  <ul className="divide-y divide-line-soft px-5 py-2 text-sm">
                    {preview.notes.map((note, idx) => (
                      <li key={`${idx}-${note}`} className="py-2.5 text-ink">
                        {note}
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          </section>

          {/* Apply bar */}
          <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="space-y-1 text-sm">
              {totalPendingChanges === 0 ? (
                <p className="font-medium text-ink">
                  Tidak ada perubahan — data penghuni di database sudah sesuai
                  dengan CSV ini.
                </p>
              ) : (
                <p className="font-medium text-ink">
                  Siap menerapkan{" "}
                  <strong className="tabular-nums">{totalPendingChanges}</strong>{" "}
                  perubahan ({resolved.added.length} baru,{" "}
                  {resolved.renamed.length + resolved.spellingUpdates.length} ubah
                  nama, {resolved.whatsappUpdates.length} nomor WA,{" "}
                  {resolved.returning.length} masuk kembali,{" "}
                  {resolved.leaving.length} pascahuni).
                </p>
              )}

              {undecidedCount > 0 ? (
                <p className="text-xs text-warn">
                  Pilih keputusan untuk{" "}
                  <strong className="tabular-nums">{undecidedCount}</strong>{" "}
                  pasangan kemungkinan salah ketik di atas terlebih dahulu.
                </p>
              ) : massRemovalTriggered && !confirmLargeRemoval ? (
                <p className="text-xs text-err">
                  Centang kotak konfirmasi peringatan pascahuni massal terlebih
                  dahulu.
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleReset}
                disabled={isApplyPending}
                className="btn-quiet admin-btn"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={!canApply}
                className="btn-primary admin-btn"
              >
                {isApplyPending ? "Menyimpan perubahan…" : "Terapkan Perubahan"}
              </button>
            </div>
          </section>
        </section>
      )}
    </div>
  );
}
