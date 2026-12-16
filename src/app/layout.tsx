import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Perpustakaan Aksara Garuda",
    template: "%s · Aksara Garuda",
  },
  description:
    "Absensi dan logbook peminjaman Perpustakaan Aksara Garuda, Asrama Mahasiswa Nusantara.",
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
        {children}
      </body>
    </html>
  );
}
