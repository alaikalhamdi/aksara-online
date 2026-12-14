"use client";

import { useActionState } from "react";
import { recordVisit, type VisitState } from "./actions";
import { OTHER_MAX_LENGTH, PURPOSES } from "./purposes";

const initialState: VisitState = { status: "idle" };

export function VisitForm({ firstName }: { firstName: string }) {
  const [state, formAction, pending] = useActionState(recordVisit, initialState);

  const kept = state.status === "error" ? state : undefined;

  if (state.status === "ok") {
    return (
      <div role="status" className="rounded border-2 border-green-700 bg-green-50 p-4">
        <p className="text-lg font-semibold text-green-900">
          {state.alreadyRecorded ? "Absensi kamu sudah tercatat." : "Absensi tercatat. Terima kasih!"}
        </p>
        <p className="text-green-900">
          {firstName}, jam datang {state.time} WIB. Selamat berkunjung.
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <fieldset className="group space-y-2" aria-describedby={state.status === "error" ? "visit-error" : undefined}>
        <legend className="mb-2 font-semibold">Tujuan kunjungan</legend>
        {PURPOSES.map((p) => (
          <label
            key={p.code}
            className="flex min-h-11 cursor-pointer items-center gap-3 rounded border border-neutral-300 px-3 py-2 has-checked:border-blue-700 has-checked:bg-blue-50"
          >
            <input
              type="checkbox"
              name="purposes"
              value={p.code}
              id={`p-${p.code}`}
              defaultChecked={kept?.purposes?.includes(p.code)}
              className="size-5 shrink-0 accent-blue-700"
            />
            <span>{p.label}</span>
          </label>
        ))}
        {/* Shown only when "Lainnya" is ticked; CSS :has() works without JavaScript. */}
        <div className="hidden group-has-[#p-lainnya:checked]:block">
          <label htmlFor="purpose_other" className="mb-1 block">
            Tujuan lainnya
          </label>
          <input
            id="purpose_other"
            name="purpose_other"
            type="text"
            maxLength={OTHER_MAX_LENGTH}
            defaultValue={kept?.other}
            autoComplete="off"
            className="w-full rounded border border-neutral-500 px-3"
          />
        </div>
      </fieldset>

      {state.status === "error" && (
        <p id="visit-error" role="alert" className="rounded border-2 border-red-700 bg-red-50 p-3 text-red-900">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Menyimpan…" : "Kirim absensi"}
      </button>
    </form>
  );
}
