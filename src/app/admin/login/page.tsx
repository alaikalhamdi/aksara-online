import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentPengurus } from "@/lib/admin-auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk Admin Pengurus" };

export default function Page() {
  return (
    <>
      <h1 className="page-title">Masuk Admin Pengurus</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <LoginGate />
      </Suspense>
    </>
  );
}

async function LoginGate() {
  if (await getCurrentPengurus()) {
    redirect("/admin");
  }

  return (
    <>
      <LoginForm />
    </>
  );
}
