"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import {
  MAX_PHOTOS_PER_KIND,
  MIN_PHOTOS_PER_KIND,
  PHOTO_KINDS,
  SHIFTS,
  formatWibDateLabel,
  type PhotoKind,
  type ShiftNumber,
} from "@/lib/shifts";
import {
  cleanupShiftUploads,
  requestShiftUploadUrls,
  submitShiftCheckin,
} from "./actions";
import { compressShiftPhoto, type CompressedPhoto } from "./compress-image";

export type RecentCheckin = {
  shift: ShiftNumber;
  shiftDate: string;
  submittedTime: string;
};

type SelectedPhotos = Record<PhotoKind, CompressedPhoto[]>;

type SubmitOutcome = {
  shift: ShiftNumber;
  shiftDate: string;
  submittedTime: string;
  alreadyRecorded: boolean;
};

const SHIFT_NUMBERS: readonly ShiftNumber[] = [1, 2, 3];

export function ShiftForm({
  memberGreeting,
  defaultShift,
  shiftDates,
  todayLabel,
  shift3YesterdayNote,
  recentCheckins,
}: {
  memberGreeting: string;
  defaultShift: ShiftNumber;
  shiftDates: Record<ShiftNumber, string>;
  todayLabel: string;
  shift3YesterdayNote: boolean;
  recentCheckins: RecentCheckin[];
}) {
  const [selectedShift, setSelectedShift] = useState<ShiftNumber>(defaultShift);
  const [photos, setPhotos] = useState<SelectedPhotos>({
    kondisi: [],
    audit: [],
  });
  const [recorded, setRecorded] = useState<RecentCheckin[]>(recentCheckins);
  const [compressingKind, setCompressingKind] = useState<PhotoKind | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [progressText, setProgressText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<SubmitOutcome | null>(null);

  const previewUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  function revokeUrl(url: string) {
    if (previewUrlsRef.current.has(url)) {
      previewUrlsRef.current.delete(url);
      URL.revokeObjectURL(url);
    }
  }

  function clearAllPhotos() {
    setPhotos((prev) => {
      for (const item of [...prev.kondisi, ...prev.audit]) {
        revokeUrl(item.previewUrl);
      }
      return { kondisi: [], audit: [] };
    });
  }

  async function handleFileChange(
    kind: PhotoKind,
    event: React.ChangeEvent<HTMLInputElement>,
  ) {
    const fileList = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (fileList.length === 0) return;

    const remaining = MAX_PHOTOS_PER_KIND - photos[kind].length;
    if (remaining <= 0) {
      setErrorMessage(
        `Maksimal ${MAX_PHOTOS_PER_KIND} foto untuk bagian ini.`,
      );
      return;
    }

    const chosen = fileList.slice(0, remaining);
    const truncated = fileList.length > remaining;

    setErrorMessage(null);
    setCompressingKind(kind);

    try {
      const compressed: CompressedPhoto[] = [];
      for (const file of chosen) {
        const result = await compressShiftPhoto(file);
        previewUrlsRef.current.add(result.previewUrl);
        compressed.push(result);
      }

      setPhotos((prev) => {
        const openSlots = MAX_PHOTOS_PER_KIND - prev[kind].length;
        const accepted = compressed.slice(0, Math.max(0, openSlots));
        const dropped = compressed.slice(accepted.length);
        for (const d of dropped) revokeUrl(d.previewUrl);
        return {
          ...prev,
          [kind]: [...prev[kind], ...accepted],
        };
      });

      if (truncated) {
        setErrorMessage(
          `Maksimal ${MAX_PHOTOS_PER_KIND} foto per bagian. Foto berlebih tidak ditambahkan.`,
        );
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Gagal memproses foto.",
      );
    } finally {
      setCompressingKind(null);
    }
  }

  function handleRemovePhoto(kind: PhotoKind, id: string) {
    setErrorMessage(null);
    setPhotos((prev) => {
      const target = prev[kind].find((p) => p.id === id);
      if (target) revokeUrl(target.previewUrl);
      return {
        ...prev,
        [kind]: prev[kind].filter((p) => p.id !== id),
      };
    });
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting || compressingKind) return;

    setErrorMessage(null);

    if (
      photos.kondisi.length < MIN_PHOTOS_PER_KIND ||
      photos.audit.length < MIN_PHOTOS_PER_KIND
    ) {
      setErrorMessage(
        "Unggah minimal 1 foto kondisi perpustakaan dan 1 foto bukti audit buku.",
      );
      return;
    }

    setSubmitting(true);
    const uploadedPaths: string[] = [];

    try {
      setProgressText("Menyiapkan unggahan foto…");

      const orderedPhotos: { kind: PhotoKind; photo: CompressedPhoto }[] = [
        ...photos.kondisi.map((photo) => ({
          kind: "kondisi" as const,
          photo,
        })),
        ...photos.audit.map((photo) => ({ kind: "audit" as const, photo })),
      ];

      const plan = await requestShiftUploadUrls({
        shift: selectedShift,
        photos: orderedPhotos.map(({ kind, photo }) => ({
          kind,
          contentType: photo.contentType,
        })),
      });

      if (plan.status === "error") {
        setErrorMessage(plan.message);
        return;
      }

      if (plan.status === "already_checked_in") {
        clearAllPhotos();
        setOutcome({
          shift: plan.shift,
          shiftDate: plan.shiftDate,
          submittedTime: plan.submittedTime,
          alreadyRecorded: true,
        });
        return;
      }

      for (let i = 0; i < plan.uploads.length; i += 1) {
        const upload = plan.uploads[i];
        const source = orderedPhotos[i]?.photo;
        if (!source) {
          throw new Error("Daftar foto berubah saat mengunggah.");
        }

        setProgressText(
          `Mengunggah foto (${i + 1}/${plan.uploads.length})…`,
        );

        const response = await fetch(upload.signedUrl, {
          method: "PUT",
          headers: { "Content-Type": upload.contentType },
          body: source.blob,
        });

        if (!response.ok) {
          throw new Error(
            "Gagal mengunggah foto. Periksa koneksi internet lalu coba kirim lagi.",
          );
        }

        uploadedPaths.push(upload.path);
      }

      setProgressText("Menyimpan absen jaga…");

      const result = await submitShiftCheckin({
        shift: plan.shift,
        shiftDate: plan.shiftDate,
        photos: plan.uploads.map((u) => ({ kind: u.kind, path: u.path })),
      });

      if (result.status === "error") {
        await cleanupShiftUploads(uploadedPaths);
        setErrorMessage(result.message);
        return;
      }

      clearAllPhotos();
      if (!result.alreadyRecorded) {
        setRecorded((prev) => {
          const exists = prev.some(
            (c) => c.shift === result.shift && c.shiftDate === result.shiftDate,
          );
          if (exists) return prev;
          return [
            ...prev,
            {
              shift: result.shift,
              shiftDate: result.shiftDate,
              submittedTime: result.submittedTime,
            },
          ];
        });
      }

      setOutcome({
        shift: result.shift,
        shiftDate: result.shiftDate,
        submittedTime: result.submittedTime,
        alreadyRecorded: result.alreadyRecorded,
      });
    } catch (err) {
      await cleanupShiftUploads(uploadedPaths);
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Gagal mengirim absen jaga. Coba lagi.",
      );
    } finally {
      setSubmitting(false);
      setProgressText(null);
    }
  }

  if (outcome) {
    const shiftInfo = SHIFTS[outcome.shift];
    return (
      <div
        role="status"
        className="space-y-3 rounded border-2 border-green-700 bg-green-50 p-4"
      >
        <p className="text-lg font-semibold text-green-900">
          {outcome.alreadyRecorded
            ? "Absen jaga untuk shift ini sudah tercatat."
            : "Absen jaga tercatat. Terima kasih!"}
        </p>
        <p className="text-green-900">
          {memberGreeting}, {shiftInfo.label} ({shiftInfo.hours}) ·{" "}
          {formatWibDateLabel(outcome.shiftDate)}, pukul {outcome.submittedTime}{" "}
          WIB.
        </p>
        <button
          type="button"
          onClick={() => {
            setOutcome(null);
            setErrorMessage(null);
          }}
          className="rounded border border-green-800 bg-white px-4 font-semibold text-green-900"
        >
          Kirim shift lain
        </button>
      </div>
    );
  }

  const busy = submitting || compressingKind !== null;

  return (
    <div className="space-y-6">
      <noscript>
        <p
          role="alert"
          className="rounded border-2 border-amber-700 bg-amber-50 p-3 text-amber-950"
        >
          Halaman ini memerlukan JavaScript untuk mengompres dan mengunggah
          foto bukti jaga.
        </p>
      </noscript>

      {recorded.length > 0 && (
        <div
          role="status"
          className="rounded border border-neutral-300 bg-neutral-50 p-3 text-sm"
        >
          <p className="font-semibold">
            Absen shift kamu yang sudah tercatat ({todayLabel}):
          </p>
          <ul className="mt-1 list-disc pl-5">
            {recorded.map((c) => (
              <li key={`${c.shiftDate}-${c.shift}`}>
                {SHIFTS[c.shift].label} ({formatWibDateLabel(c.shiftDate)},{" "}
                {c.submittedTime} WIB)
              </li>
            ))}
          </ul>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <fieldset className="space-y-2">
          <legend className="mb-2 font-semibold">Pilih shift</legend>
          {SHIFT_NUMBERS.map((num) => {
            const shift = SHIFTS[num];
            const alreadyDone = recorded.some(
              (c) => c.shift === num && c.shiftDate === shiftDates[num],
            );
            return (
              <label
                key={num}
                className="flex min-h-11 cursor-pointer items-center gap-3 rounded border border-neutral-300 px-3 py-2 has-checked:border-blue-700 has-checked:bg-blue-50"
              >
                <input
                  type="radio"
                  name="shift"
                  value={num}
                  checked={selectedShift === num}
                  disabled={busy}
                  onChange={() => {
                    setSelectedShift(num);
                    setErrorMessage(null);
                  }}
                  className="size-5 shrink-0 accent-blue-700"
                />
                <span className="flex-1">
                  <span className="font-semibold">{shift.label}</span>{" "}
                  <span className="text-neutral-700">({shift.hours})</span>
                  {alreadyDone && (
                    <span className="ml-2 inline-block text-sm font-semibold text-green-800">
                      (Sudah absen)
                    </span>
                  )}
                </span>
              </label>
            );
          })}
          <p className="pt-1 text-sm text-neutral-700">
            Tanggal shift:{" "}
            <strong className="font-semibold text-neutral-900">
              {formatWibDateLabel(shiftDates[selectedShift])}
            </strong>
            {selectedShift === 3 &&
              shift3YesterdayNote &&
              " (Lewat tengah malam: dicatat sebagai Shift III kemarin.)"}
          </p>
        </fieldset>

        {PHOTO_KINDS.map((section) => {
          const items = photos[section.kind];
          const inputId = `photos-${section.kind}`;
          const hintId = `hint-${section.kind}`;
          const atLimit = items.length >= MAX_PHOTOS_PER_KIND;
          const isCompressingThis = compressingKind === section.kind;

          return (
            <div key={section.kind} className="space-y-2">
              <label htmlFor={inputId} className="block font-semibold">
                {section.label}
              </label>
              <p id={hintId} className="text-sm text-neutral-700">
                {section.hint} Foto dikompres otomatis di HP ({items.length}/
                {MAX_PHOTOS_PER_KIND}).
              </p>

              <input
                id={inputId}
                type="file"
                accept="image/*"
                multiple
                disabled={busy || atLimit}
                aria-describedby={hintId}
                onChange={(e) => handleFileChange(section.kind, e)}
                className="block w-full rounded border border-neutral-400 px-3 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-neutral-200 file:px-3 file:py-1.5 file:font-semibold file:text-neutral-900 disabled:opacity-60"
              />

              {isCompressingThis && (
                <p role="status" className="text-sm text-neutral-700">
                  Mengompres foto…
                </p>
              )}

              {items.length > 0 && (
                <ul className="space-y-2 pt-1">
                  {items.map((item, idx) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-3 rounded border border-neutral-300 p-2"
                    >
                      <Image
                        src={item.previewUrl}
                        alt={`${section.label} ${idx + 1}`}
                        width={64}
                        height={64}
                        unoptimized
                        className="size-16 shrink-0 rounded border border-neutral-300 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">
                          {item.originalName || `Foto ${idx + 1}`}
                        </p>
                        <p className="text-sm text-neutral-700">
                          {Math.max(1, Math.round(item.sizeBytes / 1024))} KB
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleRemovePhoto(section.kind, item.id)
                        }
                        className="rounded border border-neutral-400 px-3 text-sm font-semibold text-neutral-800 disabled:opacity-60"
                      >
                        Hapus
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}

        {progressText && (
          <p
            role="status"
            className="rounded border border-blue-700 bg-blue-50 p-3 text-blue-950"
          >
            {progressText}
          </p>
        )}

        {errorMessage && (
          <p
            role="alert"
            className="rounded border-2 border-red-700 bg-red-50 p-3 text-red-900"
          >
            {errorMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-60"
        >
          {submitting ? "Mengirim…" : "Kirim absen jaga"}
        </button>
      </form>
    </div>
  );
}
