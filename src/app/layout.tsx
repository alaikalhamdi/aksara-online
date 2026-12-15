import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Perpustakaan Aksara Garuda",
    template: "%s · Aksara Garuda",
  },
  description: "Absensi dan logbook peminjaman Perpustakaan Aksara Garuda, Asrama Mahasiswa Nusantara.",
  // Internal tool for residents: keep it out of search engines.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#75212e",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id">
      <body>
        <a href="#konten" className="skip-link">
          Lewati ke konten
        </a>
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
      </body>
    </html>
  );
}
