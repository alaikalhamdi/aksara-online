"use client";

import { useActionState } from "react";
import { extendLoan, returnLoan, type LoanActionState } from "./actions";

const initialState: LoanActionState = { status: "idle" };

export function LoanCardActions({
  loanId,
  alreadyExtended,
  nextDueLabel,
}: {
  loanId: number;
  alreadyExtended: boolean;
  nextDueLabel: string;
}) {
  const [returnState, returnAction, returnPending] = useActionState(
    returnLoan,
    initialState,
  );
  const [extendState, extendAction, extendPending] = useActionState(
    extendLoan,
    initialState,
  );

  const busy = returnPending || extendPending;
  const errorMessage =
    (returnState.status === "error" && returnState.message) ||
    (extendState.status === "error" && extendState.message) ||
    null;

  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap items-start gap-2">
        <details className="max-w-full">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center justify-center rounded border border-blue-700 bg-blue-700 px-3 text-sm font-semibold text-white select-none">
            Kembalikan
          </summary>
          <div className="mt-2 space-y-2 rounded border border-neutral-300 bg-neutral-50 p-3 text-sm">
            <p>Tandai buku ini sudah dikembalikan hari ini?</p>
            <form action={returnAction}>
              <input type="hidden" name="loan_id" value={loanId} />
              <button
                type="submit"
                disabled={busy}
                className="rounded bg-blue-700 px-3 text-sm font-semibold text-white disabled:opacity-60"
              >
                {returnPending ? "Menyimpan…" : "Ya, sudah kembali"}
              </button>
            </form>
          </div>
        </details>

        {!alreadyExtended && (
          <details className="max-w-full">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center justify-center rounded border border-neutral-400 bg-white px-3 text-sm font-semibold text-neutral-900 select-none">
              Perpanjang (+7 hari)
            </summary>
            <div className="mt-2 space-y-2 rounded border border-neutral-300 bg-neutral-50 p-3 text-sm">
              <p>
                Perpanjang jatuh tempo sampai{" "}
                <strong className="font-semibold">{nextDueLabel}</strong>?
              </p>
              <form action={extendAction}>
                <input type="hidden" name="loan_id" value={loanId} />
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded border border-neutral-500 bg-white px-3 text-sm font-semibold text-neutral-900 disabled:opacity-60"
                >
                  {extendPending ? "Menyimpan…" : "Ya, perpanjang"}
                </button>
              </form>
            </div>
          </details>
        )}
      </div>

      {errorMessage && (
        <p
          role="alert"
          className="rounded border-2 border-red-700 bg-red-50 p-2 text-sm text-red-900"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
