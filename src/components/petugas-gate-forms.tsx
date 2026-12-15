"use client";

import { useActionState } from "react";
import {
  choosePetugasMember,
  unlockPetugas,
  type GateFormState,
} from "./petugas-actions";
import {
  formatMemberLabel,
  type ActiveMember,
  type PetugasReturnPath,
} from "@/lib/petugas-types";

const initialState: GateFormState = {};

export function UnlockForm({ returnTo }: { returnTo: PetugasReturnPath }) {
  const [state, formAction, pending] = useActionState(
    unlockPetugas,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="return_to" value={returnTo} />
      <div>
        <label htmlFor="access_code" className="mb-1 block font-semibold">
          Kode petugas
        </label>
        <input
          id="access_code"
          name="access_code"
          type="password"
          required
          autoComplete="off"
          aria-describedby={state.error ? "gate-error" : "gate-hint"}
          className="w-full rounded border border-neutral-500 px-3"
        />
        <p id="gate-hint" className="mt-1 text-sm text-neutral-700">
          Minta kode petugas terbaru di grup klub Aksara Garuda.
        </p>
      </div>

      {state.error && (
        <p
          id="gate-error"
          role="alert"
          className="rounded border-2 border-red-700 bg-red-50 p-3 text-red-900"
        >
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Memeriksa…" : "Masuk"}
      </button>
    </form>
  );
}

export function MemberPickerForm({
  members,
  returnTo,
}: {
  members: ActiveMember[];
  returnTo: PetugasReturnPath;
}) {
  const [state, formAction, pending] = useActionState(
    choosePetugasMember,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="return_to" value={returnTo} />
      <div>
        <label htmlFor="member_id" className="mb-1 block font-semibold">
          Nama petugas
        </label>
        <select
          id="member_id"
          name="member_id"
          required
          defaultValue=""
          aria-describedby={state.error ? "member-error" : undefined}
          className="w-full rounded border border-neutral-500 bg-white px-3"
        >
          <option value="" disabled>
            — Pilih nama kamu —
          </option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {formatMemberLabel(m)}
            </option>
          ))}
        </select>
      </div>

      {state.error && (
        <p
          id="member-error"
          role="alert"
          className="rounded border-2 border-red-700 bg-red-50 p-3 text-red-900"
        >
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Menyimpan…" : "Lanjutkan"}
      </button>
    </form>
  );
}
