import Link from "next/link";

// Berita is left out until Phase 6 ships (DESIGN.md: no links to unbuilt pages).
const sections = [
  {
    href: "/absen",
    title: "Absensi Pengunjung",
    desc: "Catat kunjunganmu ke perpustakaan.",
    primary: true,
  },
  {
    href: "/logbook",
    title: "Logbook Peminjaman",
    desc: "Catat buku yang dipinjam dan dikembalikan.",
    primary: false,
  },
  {
    href: "/absen/petugas",
    title: "Absensi Petugas",
    desc: "Untuk anggota klub yang sedang berjaga.",
    primary: false,
  },
] as const;

export default function Home() {
  return (
    <>
      <h1 className="page-title">Perpustakaan Aksara Garuda</h1>
      <p className="mb-6 text-ink-muted">
        Asrama Mahasiswa Nusantara.
      </p>
      <nav aria-label="Menu utama">
        <ul className="space-y-3">
          {sections.map((s) => (
            <li key={s.href}>
              <Link
                href={s.href}
                className={
                  s.primary
                    ? "flex items-center gap-3 rounded-xl border-2 border-plum bg-plum p-4 text-paper transition-colors hover:border-plum-dark hover:bg-plum-dark"
                    : "card flex items-center gap-3 p-4 transition-colors hover:border-plum hover:bg-plum-tint"
                }
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-serif text-lg font-semibold">
                    {s.title}
                  </span>
                  <span
                    className={
                      s.primary ? "block text-paper" : "block text-ink-muted"
                    }
                  >
                    {s.desc}
                  </span>
                </span>
                <span aria-hidden="true" className="text-xl">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-10 border-t border-line-soft pt-4">
        <Link href="/admin" className="btn-quiet btn-sm">
          Masuk sebagai pengurus
        </Link>
      </div>
    </>
  );
}
