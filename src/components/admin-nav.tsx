import Link from "next/link";
import type { PengurusUser } from "@/lib/admin-auth";
import { memberGreetingName } from "@/lib/petugas-types";
import { signOutAdmin } from "@/app/admin/auth-actions";

export type AdminNavSection =
  | "ringkasan"
  | "anggota"
  | "penghuni"
  | "pegawai"
  | "akun";

const NAV_ITEMS: readonly {
  id: AdminNavSection;
  label: string;
  href: string;
}[] = [
  { id: "ringkasan", label: "Ringkasan", href: "/admin" },
  { id: "anggota", label: "Anggota", href: "/admin/anggota" },
  { id: "penghuni", label: "Penghuni", href: "/admin/penghuni" },
  { id: "pegawai", label: "Pegawai", href: "/admin/pegawai" },
  { id: "akun", label: "Akun", href: "/admin/akun" },
];

export function AdminNav({
  pengurus,
  active,
}: {
  pengurus: PengurusUser;
  active: AdminNavSection;
}) {
  const greeting = memberGreetingName({
    full_name: pengurus.fullName,
    nickname: pengurus.nickname,
  });

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded border border-neutral-300 p-4">
        <div className="min-w-0">
          <p className="text-lg">
            Halo, <strong>{greeting}</strong>!
          </p>
          <p className="truncate text-sm text-neutral-700">
            {pengurus.fullName} · {pengurus.email}
          </p>
        </div>
        <form action={signOutAdmin}>
          <button
            type="submit"
            className="rounded border border-neutral-400 px-3 text-sm font-semibold text-neutral-800"
          >
            Keluar
          </button>
        </form>
      </div>

      <nav aria-label="Menu admin" className="mb-6 flex flex-wrap gap-2">
        {NAV_ITEMS.map((item) => {
          const isActive = item.id === active;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={
                isActive
                  ? "inline-flex min-h-11 items-center rounded border border-blue-700 bg-blue-700 px-3 text-sm font-semibold text-white no-underline"
                  : "inline-flex min-h-11 items-center rounded border border-neutral-300 bg-white px-3 text-sm font-semibold text-neutral-900 no-underline hover:border-blue-700"
              }
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
