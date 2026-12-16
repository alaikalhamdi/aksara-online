import Link from "next/link";

export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="bg-plum text-paper">
        <div className="mx-auto max-w-2xl px-4">
          <Link
            href="/"
            className="inline-flex min-h-14 items-center font-serif text-lg font-semibold focus-visible:outline-paper"
          >
            Perpustakaan Aksara Garuda
          </Link>
        </div>
      </header>
      <main id="konten" className="mx-auto w-full max-w-2xl px-4 py-6">
        {children}
      </main>
    </>
  );
}
