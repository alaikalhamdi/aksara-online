"use client";

import { useActionState, useState } from "react";
import {
  addStaff,
  setStaffActive,
  updateStaff,
  type StaffActionState,
} from "./actions";

const initialState: StaffActionState = { status: "idle" };

function Feedback({ state }: { state: StaffActionState }) {
  if (state.status === "idle") return null;
  if (state.status === "error") {
    return (
      <p
        role="alert"
        className="mt-2 rounded border-2 border-red-700 bg-red-50 p-2 text-sm text-red-900"
      >
        {state.message}
      </p>
    );
  }
  return (
    <p
      role="status"
      className="mt-2 rounded border-2 border-green-700 bg-green-50 p-2 text-sm font-semibold text-green-900"
    >
      {state.message}
    </p>
  );
}

function AddStaffFields({
  state,
  formAction,
  pending,
}: {
  state: StaffActionState;
  formAction: (payload: FormData) => void;
  pending: boolean;
}) {
  const [fullName, setFullName] = useState("");
  const [jabatan, setJabatan] = useState("");
  const [nickname, setNickname] = useState("");

  return (
    <form action={formAction} className="space-y-3">
      <div>
        <label
          htmlFor="staff-add-name"
          className="mb-1 block text-sm font-semibold"
        >
          Nama lengkap
        </label>
        <input
          id="staff-add-name"
          name="full_name"
          type="text"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          maxLength={120}
          autoComplete="off"
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      <div>
        <label
          htmlFor="staff-add-jabatan"
          className="mb-1 block text-sm font-semibold"
        >
          Jabatan (opsional)
        </label>
        <input
          id="staff-add-jabatan"
          name="jabatan"
          type="text"
          value={jabatan}
          onChange={(e) => setJabatan(e.target.value)}
          maxLength={60}
          placeholder="Mis. Pengasuh / Mentor / Staf"
          autoComplete="off"
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      <div>
        <label
          htmlFor="staff-add-nick"
          className="mb-1 block text-sm font-semibold"
        >
          Nama panggilan (opsional)
        </label>
        <input
          id="staff-add-nick"
          name="nickname"
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={40}
          autoComplete="off"
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      {state.status === "error" && <Feedback state={state} />}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Menyimpan…" : "Tambah pegawai / mentor"}
      </button>
    </form>
  );
}

export function AddStaffForm() {
  const [state, formAction, pending] = useActionState(addStaff, initialState);
  const [lastCreatedAt, setLastCreatedAt] = useState(0);

  if (state.status === "ok" && state.createdAt && state.createdAt !== lastCreatedAt) {
    setLastCreatedAt(state.createdAt);
  }

  return (
    <div className="space-y-3">
      {state.status === "ok" && <Feedback state={state} />}
      <AddStaffFields
        key={lastCreatedAt}
        state={state}
        formAction={formAction}
        pending={pending}
      />
    </div>
  );
}

export function EditStaffForm({
  personId,
  fullName,
  jabatan,
  nickname,
}: {
  personId: string;
  fullName: string;
  jabatan: string | null;
  nickname: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateStaff,
    initialState,
  );
  const [prevProps, setPrevProps] = useState({ fullName, jabatan, nickname });
  const [fullNameVal, setFullNameVal] = useState(fullName);
  const [jabatanVal, setJabatanVal] = useState(jabatan ?? "");
  const [nicknameVal, setNicknameVal] = useState(nickname ?? "");

  if (
    fullName !== prevProps.fullName ||
    jabatan !== prevProps.jabatan ||
    nickname !== prevProps.nickname
  ) {
    setPrevProps({ fullName, jabatan, nickname });
    setFullNameVal(fullName);
    setJabatanVal(jabatan ?? "");
    setNicknameVal(nickname ?? "");
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="person_id" value={personId} />

      <div>
        <label
          htmlFor={`staff-name-${personId}`}
          className="mb-1 block text-sm font-semibold"
        >
          Nama lengkap
        </label>
        <input
          id={`staff-name-${personId}`}
          name="full_name"
          type="text"
          value={fullNameVal}
          onChange={(e) => setFullNameVal(e.target.value)}
          required
          maxLength={120}
          autoComplete="off"
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      <div>
        <label
          htmlFor={`staff-jab-${personId}`}
          className="mb-1 block text-sm font-semibold"
        >
          Jabatan (opsional)
        </label>
        <input
          id={`staff-jab-${personId}`}
          name="jabatan"
          type="text"
          value={jabatanVal}
          onChange={(e) => setJabatanVal(e.target.value)}
          maxLength={60}
          autoComplete="off"
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      <div>
        <label
          htmlFor={`staff-nick-${personId}`}
          className="mb-1 block text-sm font-semibold"
        >
          Nama panggilan (opsional)
        </label>
        <input
          id={`staff-nick-${personId}`}
          name="nickname"
          type="text"
          value={nicknameVal}
          onChange={(e) => setNicknameVal(e.target.value)}
          maxLength={40}
          autoComplete="off"
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="rounded bg-blue-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Menyimpan…" : "Simpan perubahan"}
      </button>

      <Feedback state={state} />
    </form>
  );
}

export function StaffStatusForm({
  personId,
  isActive,
}: {
  personId: string;
  isActive: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    setStaffActive,
    initialState,
  );
  const nextActive = !isActive;

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="person_id" value={personId} />
      <input type="hidden" name="active" value={String(nextActive)} />
      <p className="text-sm">
        {nextActive
          ? "Aktifkan kembali agar bisa meminjam buku di logbook?"
          : "Nonaktifkan pegawai / mentor ini? Data dan riwayat pinjaman tetap disimpan."}
      </p>
      <button
        type="submit"
        disabled={pending}
        className={
          nextActive
            ? "rounded border border-neutral-500 bg-white px-3 text-sm font-semibold text-neutral-900 disabled:opacity-60"
            : "rounded border border-red-700 bg-red-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
        }
      >
        {pending ? "Menyimpan…" : nextActive ? "Aktifkan kembali" : "Nonaktifkan"}
      </button>
      <Feedback state={state} />
    </form>
  );
}
