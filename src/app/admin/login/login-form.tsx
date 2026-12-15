"use client";

import { useActionState, useState } from "react";
import { signInAdmin, type AuthFormState } from "@/app/admin/auth-actions";

const initialState: AuthFormState = { status: "idle" };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(
    signInAdmin,
    initialState,
  );
  const [email, setEmail] = useState(
    state.status === "error" ? (state.email ?? "") : "",
  );

  return (
    <form action={formAction} className="space-y-4">
      <div>
        <label htmlFor="email" className="mb-1 block font-semibold">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1 block font-semibold">
          Kata sandi
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          aria-describedby={state.status === "error" ? "login-error" : undefined}
          className="w-full rounded border border-neutral-500 px-3"
        />
      </div>

      {state.status === "error" && (
        <p
          id="login-error"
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
        {pending ? "Memeriksa…" : "Masuk"}
      </button>
    </form>
  );
}
