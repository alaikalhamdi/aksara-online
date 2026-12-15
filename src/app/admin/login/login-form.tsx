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
          className="w-full rounded-lg border border-line px-3"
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
          className="w-full rounded-lg border border-line px-3"
        />
      </div>

      {state.status === "error" && (
        <p
          id="login-error"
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
        {pending ? "Memeriksa…" : "Masuk"}
      </button>
    </form>
  );
}
