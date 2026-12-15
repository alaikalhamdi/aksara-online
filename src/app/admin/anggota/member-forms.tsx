"use client";

import { useActionState, useState } from "react";
import {
  activatePengurusAccount,
  addClubMember,
  changeMemberRole,
  endClubMembership,
  reactivateClubMember,
  resetPengurusPassword,
  updateMemberNickname,
  type MemberActionState,
} from "./actions";

const initialState: MemberActionState = { status: "idle" };

function ActionFeedback({ state }: { state: MemberActionState }) {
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
    <div
      role="status"
      className="mt-2 space-y-1 rounded border-2 border-green-700 bg-green-50 p-3 text-sm text-green-900"
    >
      <p className="font-semibold">{state.message}</p>
      {state.email && (
        <p>
          Email: <code className="font-mono font-semibold">{state.email}</code>
        </p>
      )}
      {state.tempPassword && (
        <>
          <p>
            Kata sandi sementara:{" "}
            <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold">
              {state.tempPassword}
            </code>
          </p>
          <p>
            Bagikan kata sandi ini ke pengurus terkait dan minta segera ganti di
            menu Akun. Kata sandi ini hanya ditampilkan sekali.
          </p>
        </>
      )}
    </div>
  );
}

export function AddMemberForm({ personId }: { personId: string }) {
  const [state, formAction, pending] = useActionState(
    addClubMember,
    initialState,
  );
  const [role, setRole] = useState("anggota");
  const [nickname, setNickname] = useState("");

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="person_id" value={personId} />

      <div>
        <label htmlFor="add-role" className="mb-1 block font-semibold">
          Peran di klub
        </label>
        <select
          id="add-role"
          name="role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="w-full rounded border border-neutral-500 bg-white px-3"
        >
          <option value="anggota">Anggota</option>
          <option value="pengurus">Pengurus</option>
        </select>
      </div>

      <div>
        <label htmlFor="add-nickname" className="mb-1 block font-semibold">
          Nama panggilan (opsional)
        </label>
        <input
          id="add-nickname"
          name="nickname"
          type="text"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          maxLength={40}
          autoComplete="off"
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      {state.status === "error" && (
        <p
          role="alert"
          className="rounded border-2 border-red-700 bg-red-50 p-3 text-red-900"
        >
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full rounded bg-blue-700 px-4 font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Menyimpan…" : "Tambahkan ke anggota klub"}
      </button>
    </form>
  );
}

export function NicknameForm({
  memberId,
  currentNickname,
}: {
  memberId: string;
  currentNickname: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    updateMemberNickname,
    initialState,
  );
  const [prevPropNickname, setPrevPropNickname] = useState(currentNickname);
  const [nickname, setNickname] = useState(currentNickname ?? "");

  if (currentNickname !== prevPropNickname) {
    setPrevPropNickname(currentNickname);
    setNickname(currentNickname ?? "");
  }

  const inputId = `nick-${memberId}`;

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="member_id" value={memberId} />
      <label htmlFor={inputId} className="block text-sm font-semibold">
        Nama panggilan (opsional)
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={inputId}
          name="nickname"
          type="text"
          maxLength={40}
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
          autoComplete="off"
          placeholder="Kosongkan untuk menghapus"
          className="min-w-0 flex-1 rounded border border-neutral-500 px-3"
        />
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-blue-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? "Menyimpan…" : "Simpan"}
        </button>
      </div>
      <ActionFeedback state={state} />
    </form>
  );
}

export function RoleToggleForm({
  memberId,
  currentRole,
}: {
  memberId: string;
  currentRole: "anggota" | "pengurus";
}) {
  const [state, formAction, pending] = useActionState(
    changeMemberRole,
    initialState,
  );
  const targetRole = currentRole === "pengurus" ? "anggota" : "pengurus";

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="member_id" value={memberId} />
      <input type="hidden" name="role" value={targetRole} />
      <p className="text-sm">
        {targetRole === "pengurus"
          ? "Jadikan anggota ini sebagai pengurus? Pengurus bisa mengelola data di /admin."
          : "Turunkan peran menjadi anggota biasa?"}
      </p>
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-neutral-500 bg-white px-3 text-sm font-semibold text-neutral-900 disabled:opacity-60"
      >
        {pending
          ? "Menyimpan…"
          : targetRole === "pengurus"
            ? "Jadikan pengurus"
            : "Turunkan ke anggota"}
      </button>
      <ActionFeedback state={state} />
    </form>
  );
}

export function PengurusAccountForm({
  memberId,
  hasAccount,
}: {
  memberId: string;
  hasAccount: boolean;
}) {
  const [activateState, activateAction, activatePending] = useActionState(
    activatePengurusAccount,
    initialState,
  );
  const [resetState, resetAction, resetPending] = useActionState(
    resetPengurusPassword,
    initialState,
  );
  const [email, setEmail] = useState("");
  const inputId = `email-${memberId}`;

  return (
    <div className="space-y-3">
      {!hasAccount && (
        <form action={activateAction} className="space-y-2">
          <input type="hidden" name="member_id" value={memberId} />
          <label htmlFor={inputId} className="block text-sm font-semibold">
            Email login pengurus
          </label>
          <input
            id={inputId}
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="off"
            placeholder="nama@contoh.com"
            className="w-full rounded border border-neutral-500 px-3"
          />
          <button
            type="submit"
            disabled={activatePending}
            className="rounded bg-blue-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {activatePending
              ? "Membuat akun…"
              : "Buat akun & kata sandi sementara"}
          </button>
        </form>
      )}

      {activateState.status !== "idle" && resetState.status === "idle" && (
        <ActionFeedback state={activateState} />
      )}

      {hasAccount && (
        <form action={resetAction} className="space-y-2">
          <input type="hidden" name="member_id" value={memberId} />
          <p className="text-sm">
            Buat kata sandi sementara baru jika pengurus ini lupa kata sandi.
          </p>
          <button
            type="submit"
            disabled={resetPending}
            className="rounded border border-neutral-500 bg-white px-3 text-sm font-semibold text-neutral-900 disabled:opacity-60"
          >
            {resetPending ? "Membuat…" : "Reset kata sandi sementara"}
          </button>
          <ActionFeedback state={resetState} />
        </form>
      )}
    </div>
  );
}

export function EndMembershipForm({ memberId }: { memberId: string }) {
  const [state, formAction, pending] = useActionState(
    endClubMembership,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="member_id" value={memberId} />
      <p className="text-sm">
        Akhiri keanggotaan di klub? Riwayat tugas tetap tersimpan dan akses
        perpustakaan tetap aktif.
      </p>
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-red-700 bg-red-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Memproses…" : "Ya, akhiri keanggotaan"}
      </button>
      <ActionFeedback state={state} />
    </form>
  );
}

export function ReactivateMemberForm({ memberId }: { memberId: string }) {
  const [state, formAction, pending] = useActionState(
    reactivateClubMember,
    initialState,
  );

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="member_id" value={memberId} />
      <button
        type="submit"
        disabled={pending}
        className="rounded border border-neutral-500 bg-white px-3 text-sm font-semibold text-neutral-900 disabled:opacity-60"
      >
        {pending ? "Memproses…" : "Aktifkan kembali"}
      </button>
      <ActionFeedback state={state} />
    </form>
  );
}
