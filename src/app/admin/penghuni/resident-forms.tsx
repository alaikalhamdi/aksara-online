"use client";

import { useActionState, useState } from "react";
import {
  addResident,
  setResidentKeepsAccess,
  setResidentMovedOut,
  updateResident,
  type ResidentActionState,
} from "./actions";

const initialState: ResidentActionState = { status: "idle" };

function Feedback({ state }: { state: ResidentActionState }) {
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

function AddResidentFields({
  state,
  formAction,
  pending,
}: {
  state: ResidentActionState;
  formAction: (payload: FormData) => void;
  pending: boolean;
}) {
  const [fullName, setFullName] = useState("");
  const [kampus, setKampus] = useState("");
  const [angkatan, setAngkatan] = useState("");
  const [nickname, setNickname] = useState("");

  return (
    <form action={formAction} className="space-y-3">
      <div>
        <label htmlFor="res-add-name" className="mb-1 block text-sm font-semibold">
          Nama lengkap
        </label>
        <input
          id="res-add-name"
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="res-add-kampus" className="mb-1 block text-sm font-semibold">
            Kampus
          </label>
          <input
            id="res-add-kampus"
            name="kampus"
            type="text"
            value={kampus}
            onChange={(e) => setKampus(e.target.value)}
            required
            maxLength={40}
            placeholder="ITS / UNAIR / UNESA / UPNVJT"
            autoComplete="off"
            className="w-full rounded border border-neutral-500 px-3"
          />
        </div>

        <div>
          <label htmlFor="res-add-angkatan" className="mb-1 block text-sm font-semibold">
            Angkatan
          </label>
          <input
            id="res-add-angkatan"
            name="angkatan"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{1,2}"
            value={angkatan}
            onChange={(e) => setAngkatan(e.target.value)}
            required
            maxLength={2}
            placeholder="26"
            autoComplete="off"
            className="w-full rounded border border-neutral-500 px-3"
          />
        </div>
      </div>

      <div>
        <label htmlFor="res-add-nick" className="mb-1 block text-sm font-semibold">
          Nama panggilan (opsional)
        </label>
        <input
          id="res-add-nick"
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
        {pending ? "Menyimpan…" : "Tambah penghuni"}
      </button>
    </form>
  );
}

export function AddResidentForm() {
  const [state, formAction, pending] = useActionState(
    addResident,
    initialState,
  );
  const [lastCreatedAt, setLastCreatedAt] = useState(0);

  if (state.status === "ok" && state.createdAt && state.createdAt !== lastCreatedAt) {
    setLastCreatedAt(state.createdAt);
  }

  return (
    <div className="space-y-3">
      {state.status === "ok" && <Feedback state={state} />}
      <AddResidentFields
        key={lastCreatedAt}
        state={state}
        formAction={formAction}
        pending={pending}
      />
    </div>
  );
}

export function EditResidentForm({
  personId,
  fullName,
  kampus,
  angkatan,
  nickname,
}: {
  personId: string;
  fullName: string;
  kampus: string;
  angkatan: number;
  nickname: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateResident,
    initialState,
  );
  const [prevProps, setPrevProps] = useState({
    fullName,
    kampus,
    angkatan,
    nickname,
  });
  const [fullNameVal, setFullNameVal] = useState(fullName);
  const [kampusVal, setKampusVal] = useState(kampus);
  const [angkatanVal, setAngkatanVal] = useState(String(angkatan));
  const [nicknameVal, setNicknameVal] = useState(nickname ?? "");

  if (
    fullName !== prevProps.fullName ||
    kampus !== prevProps.kampus ||
    angkatan !== prevProps.angkatan ||
    nickname !== prevProps.nickname
  ) {
    setPrevProps({ fullName, kampus, angkatan, nickname });
    setFullNameVal(fullName);
    setKampusVal(kampus);
    setAngkatanVal(String(angkatan));
    setNicknameVal(nickname ?? "");
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="person_id" value={personId} />

      <div>
        <label htmlFor={`name-${personId}`} className="mb-1 block text-sm font-semibold">
          Nama lengkap
        </label>
        <input
          id={`name-${personId}`}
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`kampus-${personId}`} className="mb-1 block text-sm font-semibold">
            Kampus
          </label>
          <input
            id={`kampus-${personId}`}
            name="kampus"
            type="text"
            value={kampusVal}
            onChange={(e) => setKampusVal(e.target.value)}
            required
            maxLength={40}
            autoComplete="off"
            className="w-full rounded border border-neutral-500 px-3"
          />
        </div>

        <div>
          <label htmlFor={`ang-${personId}`} className="mb-1 block text-sm font-semibold">
            Angkatan
          </label>
          <input
            id={`ang-${personId}`}
            name="angkatan"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{1,2}"
            value={angkatanVal}
            onChange={(e) => setAngkatanVal(e.target.value)}
            required
            maxLength={2}
            autoComplete="off"
            className="w-full rounded border border-neutral-500 px-3"
          />
        </div>
      </div>

      <div>
        <label htmlFor={`nick-${personId}`} className="mb-1 block text-sm font-semibold">
          Nama panggilan (opsional)
        </label>
        <input
          id={`nick-${personId}`}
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

export function MovedOutForm({
  personId,
  isMovedOut,
}: {
  personId: string;
  isMovedOut: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    setResidentMovedOut,
    initialState,
  );
  const nextMovedOut = !isMovedOut;

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="person_id" value={personId} />
      <input type="hidden" name="moved_out" value={String(nextMovedOut)} />
      <p className="text-sm">
        {nextMovedOut
          ? "Tandai penghuni ini sudah pindah (pascahuni)?"
          : "Aktifkan kembali sebagai penghuni asrama saat ini?"}
      </p>
      <button
        type="submit"
        disabled={pending}
        className={
          nextMovedOut
            ? "rounded border border-red-700 bg-red-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
            : "rounded border border-neutral-500 bg-white px-3 text-sm font-semibold text-neutral-900 disabled:opacity-60"
        }
      >
        {pending
          ? "Menyimpan…"
          : nextMovedOut
            ? "Tandai pindah (pascahuni)"
            : "Aktifkan kembali"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function KeepsAccessForm({
  personId,
  keepsAccess,
}: {
  personId: string;
  keepsAccess: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    setResidentKeepsAccess,
    initialState,
  );
  const nextKeepsAccess = !keepsAccess;

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="person_id" value={personId} />
      <input
        type="hidden"
        name="keeps_access"
        value={String(nextKeepsAccess)}
      />
      <p className="text-sm">
        {nextKeepsAccess
          ? "Izinkan tetap memakai perpustakaan meski berstatus pascahuni?"
          : "Cabut izin akses tetap perpustakaan?"}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-neutral-500 bg-white px-3 text-sm font-semibold text-neutral-900 disabled:opacity-60"
      >
        {pending
          ? "Menyimpan…"
          : nextKeepsAccess
            ? "Berikan akses tetap"
            : "Cabut akses tetap"}
      </button>
      <Feedback state={state} />
    </form>
  );
}
