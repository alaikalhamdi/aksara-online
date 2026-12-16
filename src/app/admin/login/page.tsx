import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentPengurus } from "@/lib/admin-auth";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk Admin Pengurus" };

export default function Page() {
  return (
    <main
      id="konten"
      className="flex min-h-screen flex-col items-center justify-center px-4 py-10"
    >
      <div className="w-full max-w-md space-y-4">
        <div className="card overflow-hidden">
          <div className="bg-plum px-6 py-5 text-paper">
            <p className="text-xs font-semibold uppercase tracking-wider text-paper/80">
              Perpustakaan Aksara Garuda
            </p>
            <h1 className="mt-1 font-serif text-2xl font-bold text-paper">
              Masuk Admin Pengurus
            </h1>
          </div>
          <div className="p-6 sm:p-7">
            <Suspense fallback={<p>Memuat…</p>}>
              <LoginGate />
            </Suspense>
          </div>
        </div>

        <div className="flex justify-center">
          <Link href="/" className="btn-quiet btn-sm">
            Kembali ke beranda
          </Link>
        </div>
      </div>
    </main>
  );
}

async function LoginGate() {
  if (await getCurrentPengurus()) {
    redirect("/admin");
  }

  return <LoginForm />;
}
