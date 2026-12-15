import Link from "next/link";

const sections = [
  { href: "/berita", title: "Berita", desc: "Kabar dan pengumuman perpustakaan." },
  { href: "/absen", title: "Absensi Pengunjung", desc: "Untuk penghuni asrama yang berkunjung." },
  { href: "/absen/petugas", title: "Absensi Petugas", desc: "Untuk anggota klub yang berjaga." },
  { href: "/logbook", title: "Logbook Peminjaman", desc: "Catatan peminjaman dan pengembalian buku." },
] as const;

export default function Home() {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Perpustakaan Aksara Garuda</h1>
      <p className="mb-6">Asrama Mahasiswa Nusantara. Khusus penghuni terdaftar.</p>
      <ul className="space-y-3">
        {sections.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className="block rounded border border-neutral-300 p-4 no-underline">
              <span className="block font-semibold text-blue-700 underline">{s.title}</span>
              <span className="block text-neutral-700">{s.desc}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-sm text-neutral-700">
        <Link href="/admin">Admin pengurus</Link>
      </p>
    </>
  );
}
