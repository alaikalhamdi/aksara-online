import Link from "next/link";

// Placeholder for routes whose features are not built yet. Delete once every route is real.
export function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <h1 className="page-title">{title}</h1>
      <p className="mb-6">Halaman ini sedang disiapkan.</p>
      <Link href="/" className="btn-secondary">
        Kembali ke beranda
      </Link>
    </>
  );
}
