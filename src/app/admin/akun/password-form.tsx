"use client";

import { useActionState, useState } from "react";
import {
  changeOwnPassword,
  type AuthFormState,
} from "@/app/admin/auth-actions";

const initialState: AuthFormState = { status: "idle" };

export function PasswordForm() {
  const [state, formAction, pending] = useActionState(
    changeOwnPassword,
    initialState,
  );
  const [lastChangedAt, setLastChangedAt] = useState(0);

  if (state.status === "ok" && state.changedAt !== lastChangedAt) {
    setLastChangedAt(state.changedAt);
  }

  const errorDescribedBy =
    state.status === "error" ? "password-error" : undefined;

  return (
    <div className="space-y-4">
      {state.status === "ok" && (
        <p
          role="status"
          className="rounded-lg border-2 border-ok-line bg-ok-bg p-3 font-semibold text-ok"
        >
          {state.message}
        </p>
      )}

      <form key={lastChangedAt} action={formAction} className="space-y-4">
        <div>
          <label
            htmlFor="current_password"
            className="mb-1 block font-semibold"
          >
            Kata sandi saat ini
          </label>
          <input
            id="current_password"
            name="current_password"
            type="password"
            required
            autoComplete="current-password"
            aria-describedby={errorDescribedBy}
            className="w-full rounded-lg border border-line px-3"
          />
        </div>

        <div>
          <label htmlFor="new_password" className="mb-1 block font-semibold">
            Kata sandi baru
          </label>
          <input
            id="new_password"
            name="new_password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            aria-describedby={
              state.status === "error"
                ? "new-password-hint password-error"
                : "new-password-hint"
            }
            className="w-full rounded-lg border border-line px-3"
          />
          <p id="new-password-hint" className="mt-1 text-sm text-ink-muted">
            Minimal 8 karakter.
          </p>
        </div>

        <div>
          <label
            htmlFor="confirm_password"
            className="mb-1 block font-semibold"
          >
            Ulangi kata sandi baru
          </label>
          <input
            id="confirm_password"
            name="confirm_password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete="new-password"
            aria-describedby={errorDescribedBy}
            className="w-full rounded-lg border border-line px-3"
          />
        </div>

        {state.status === "error" && (
          <p
            id="password-error"
            role="alert"
            className="rounded-lg border-2 border-err-line bg-err-bg p-3 text-err"
          >
            {state.message}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full btn-primary"
        >
          {pending ? "Menyimpan…" : "Simpan kata sandi baru"}
        </button>
      </form>
    </div>
  );
}
