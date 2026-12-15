import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminNav } from "@/components/admin-nav";
import { requirePengurus } from "@/lib/admin-auth";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Akun Pengurus" };

export default function Page() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Akun Pengurus</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <AccountContent />
      </Suspense>
    </>
  );
}

async function AccountContent() {
  const pengurus = await requirePengurus();

  return (
    <>
      <AdminNav pengurus={pengurus} active="akun" />

      <div className="space-y-6">
        <section
          aria-labelledby="heading-profil"
          className="rounded border border-neutral-300 p-4"
        >
          <h2 id="heading-profil" className="mb-2 text-lg font-semibold">
            Detail akun
          </h2>
          <p>
            <strong>Nama:</strong> {pengurus.fullName}
          </p>
          {pengurus.nickname && (
            <p>
              <strong>Panggilan:</strong> {pengurus.nickname}
            </p>
          )}
          <p>
            <strong>Email masuk:</strong> {pengurus.email}
          </p>
        </section>

        <section aria-labelledby="heading-sandi" className="space-y-3">
          <h2 id="heading-sandi" className="text-lg font-semibold">
            Ganti kata sandi
          </h2>
          <p className="text-sm text-neutral-700">
            Jika baru menerima kata sandi sementara saat serah terima, segera
            ganti di sini dengan kata sandi pribadi kamu.
          </p>
          <PasswordForm />
        </section>
      </div>
    </>
  );
}
