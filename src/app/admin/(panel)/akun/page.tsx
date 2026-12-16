import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePengurus } from "@/lib/admin-auth";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Akun Pengurus" };

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AG";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <h1 className="page-title">Akun Pengurus</h1>
          <p className="text-sm text-ink-muted">Memuat profil…</p>
        </div>
      }
    >
      <AccountContent />
    </Suspense>
  );
}

async function AccountContent() {
  const pengurus = await requirePengurus();

  return (
    <div className="space-y-6">
      <div className="border-b border-line-soft pb-4">
        <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">
          Akun Pengurus
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Informasi profil admin dan pengaturan kata sandi pribadi Anda.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="heading-profil"
          className="card p-5 lg:col-span-5"
        >
          <div className="flex items-center gap-3.5 border-b border-line-soft pb-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-plum font-serif text-lg font-bold text-paper">
              {initialsFor(pengurus.fullName)}
            </span>
            <div className="min-w-0">
              <h2
                id="heading-profil"
                className="truncate font-serif text-lg font-bold text-ink"
              >
                {pengurus.fullName}
              </h2>
              <span className="mt-0.5 inline-block rounded-md bg-plum px-2 py-0.5 text-xs font-semibold text-paper">
                Pengurus Aktif
              </span>
            </div>
          </div>

          <dl className="mt-4 space-y-3 text-sm">
            {pengurus.nickname && (
              <div>
                <dt className="text-xs font-semibold text-ink-muted">
                  Nama panggilan
                </dt>
                <dd className="mt-0.5 font-medium text-ink">
                  {pengurus.nickname}
                </dd>
              </div>
            )}
            <div>
              <dt className="text-xs font-semibold text-ink-muted">
                Email masuk
              </dt>
              <dd className="mt-0.5 break-all font-medium text-ink">
                {pengurus.email}
              </dd>
            </div>
          </dl>
        </section>

        <section
          aria-labelledby="heading-sandi"
          className="card p-5 lg:col-span-7"
        >
          <h2
            id="heading-sandi"
            className="font-serif text-lg font-bold text-ink"
          >
            Ganti kata sandi
          </h2>
          <p className="mb-4 mt-1 text-sm text-ink-muted">
            Ganti kata sandi sementara dari serah terima di sini agar akun admin
            tetap aman.
          </p>
          <PasswordForm />
        </section>
      </div>
    </div>
  );
}
