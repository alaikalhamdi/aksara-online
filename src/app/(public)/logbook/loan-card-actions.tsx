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
          <summary className="btn-primary btn-sm list-none select-none">
            Kembalikan
          </summary>
          <div className="mt-2 space-y-2 rounded-lg border border-line-soft bg-card p-3 text-sm">
            <p>Tandai buku ini sudah dikembalikan hari ini?</p>
            <form action={returnAction}>
              <input type="hidden" name="loan_id" value={loanId} />
              <button
                type="submit"
                disabled={busy}
                className="btn-primary btn-sm"
              >
                {returnPending ? "Menyimpan…" : "Ya, sudah kembali"}
              </button>
            </form>
          </div>
        </details>

        {!alreadyExtended && (
          <details className="max-w-full">
            <summary className="btn-secondary btn-sm list-none select-none">
              Perpanjang (+7 hari)
            </summary>
            <div className="mt-2 space-y-2 rounded-lg border border-line-soft bg-card p-3 text-sm">
              <p>
                Perpanjang jatuh tempo sampai{" "}
                <strong className="font-semibold">{nextDueLabel}</strong>?
              </p>
              <form action={extendAction}>
                <input type="hidden" name="loan_id" value={loanId} />
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-quiet btn-sm"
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
          className="rounded-lg border-2 border-err-line bg-err-bg p-2 text-sm text-err"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
