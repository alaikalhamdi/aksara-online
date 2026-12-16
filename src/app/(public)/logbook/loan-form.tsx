"use client";

import { useActionState, useState } from "react";
import { createLoan, type CreateLoanState } from "./actions";
import {
  CALL_NUMBER_MAX_LENGTH,
  LOAN_DAYS,
  NOTE_MAX_LENGTH,
  TITLE_MAX_LENGTH,
  formatShortWibDate,
  getDeweyCategory,
} from "@/lib/loans-types";

const initialState: CreateLoanState = { status: "idle" };

export function LoanForm({
  personId,
  defaultDueLabel,
}: {
  personId: string;
  defaultDueLabel: string;
}) {
  const [state, formAction, pending] = useActionState(createLoan, initialState);

  const formKey = state.status === "ok" ? `ok-${state.loanId}` : "active";
  const initialCallNumber =
    state.status === "error" ? (state.callNumber ?? "") : "";
  const initialTitle = state.status === "error" ? (state.title ?? "") : "";
  const initialNote = state.status === "error" ? (state.note ?? "") : "";

  return (
    <div className="space-y-4">
      {state.status === "ok" && (
        <div
          role="status"
          className="space-y-1 rounded-lg border-2 border-ok-line bg-ok-bg p-4 text-ok"
        >
          <p className="font-semibold">Peminjaman tercatat.</p>
          <p>
            <strong>{state.title}</strong> ({state.callNumber}
            {state.category ? ` · ${state.category}` : ""}) dipinjam oleh{" "}
            {state.borrowerName}. Jatuh tempo{" "}
            <strong>{formatShortWibDate(state.dueOn)}</strong>.
          </p>
          <p className="text-sm">
            Kamu bisa langsung catat buku lain untuk peminjam yang sama.
          </p>
        </div>
      )}

      <LoanFormFields
        key={formKey}
        personId={personId}
        defaultDueLabel={defaultDueLabel}
        formAction={formAction}
        pending={pending}
        errorMessage={state.status === "error" ? state.message : undefined}
        initialCallNumber={initialCallNumber}
        initialTitle={initialTitle}
        initialNote={initialNote}
      />
    </div>
  );
}

function LoanFormFields({
  personId,
  defaultDueLabel,
  formAction,
  pending,
  errorMessage,
  initialCallNumber,
  initialTitle,
  initialNote,
}: {
  personId: string;
  defaultDueLabel: string;
  formAction: (payload: FormData) => void;
  pending: boolean;
  errorMessage?: string;
  initialCallNumber: string;
  initialTitle: string;
  initialNote: string;
}) {
  const [callNumber, setCallNumber] = useState(initialCallNumber);
  const detectedCategory = getDeweyCategory(callNumber);

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="person_id" value={personId} />

      <div>
        <label htmlFor="call_number" className="mb-1 block font-semibold">
          No. panggil buku
        </label>
        <input
          id="call_number"
          name="call_number"
          type="text"
          value={callNumber}
          onChange={(e) => setCallNumber(e.target.value)}
          required
          maxLength={CALL_NUMBER_MAX_LENGTH}
          pattern="[0-9]{3}.*"
          autoComplete="off"
          placeholder="813/Abc/L-1"
          aria-describedby="call_number_hint"
          className="w-full rounded-lg border border-line px-3"
        />
        <p id="call_number_hint" className="mt-1 text-sm text-ink-muted">
          {detectedCategory ? (
            <>
              Kategori:{" "}
              <strong className="font-semibold text-ink">
                {detectedCategory}
              </strong>
            </>
          ) : (
            "Mulai dengan 3 angka Dewey, mis. 813/Abc/L-1."
          )}
        </p>
      </div>

      <div>
        <label htmlFor="title" className="mb-1 block font-semibold">
          Judul buku
        </label>
        <input
          id="title"
          name="title"
          type="text"
          defaultValue={initialTitle}
          required
          maxLength={TITLE_MAX_LENGTH}
          autoComplete="off"
          className="w-full rounded-lg border border-line px-3"
        />
      </div>

      <div>
        <label htmlFor="note" className="mb-1 block font-semibold">
          Keterangan tambahan (opsional)
        </label>
        <input
          id="note"
          name="note"
          type="text"
          defaultValue={initialNote}
          maxLength={NOTE_MAX_LENGTH}
          autoComplete="off"
          className="w-full rounded-lg border border-line px-3"
        />
      </div>

      <p className="text-sm text-ink-muted">
        Jatuh tempo otomatis:{" "}
        <strong className="font-semibold text-ink">
          {defaultDueLabel}
        </strong>{" "}
        ({LOAN_DAYS} hari)
      </p>

      {errorMessage && (
        <p
          role="alert"
          className="rounded-lg border-2 border-err-line bg-err-bg p-3 text-err"
        >
          {errorMessage}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="w-full btn-primary"
      >
        {pending ? "Menyimpan…" : "Catat peminjaman"}
      </button>
    </form>
  );
}
