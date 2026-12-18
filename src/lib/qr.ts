import QRCode from "qrcode";

export const DEFAULT_PRODUCTION_ORIGIN = "https://aksara-online.vercel.app";

export type QrBaseSource = "custom" | "env" | "request" | "default";

export type QrSvgData = {
  viewBoxSize: number;
  pathData: string;
  svgString: string;
  svgDataUri: string;
};

export type QrPoster = {
  id: "absen" | "petugas" | "logbook";
  path: "/absen" | "/absen/petugas" | "/logbook";
  badge: string;
  title: string;
  subtitle: string;
  filename: string;
  steps: readonly string[];
};

export const QR_POSTERS: readonly QrPoster[] = [
  {
    id: "absen",
    path: "/absen",
    badge: "Untuk Pengunjung · Tempel di Pintu / Meja Depan",
    title: "Absensi Pengunjung",
    subtitle: "Perpustakaan Aksara Garuda",
    filename: "qr-absensi-pengunjung.svg",
    steps: [
      "Buka kamera HP lalu arahkan ke kode QR di atas.",
      "Cari dan pilih nama Anda (cukup sekali di HP yang sama).",
      "Centang keperluan kunjungan, lalu tekan kirim.",
    ],
  },
  {
    id: "petugas",
    path: "/absen/petugas",
    badge: "Khusus Anggota Klub · Meja Petugas",
    title: "Absensi Petugas Jaga",
    subtitle: "Perpustakaan Aksara Garuda",
    filename: "qr-absensi-petugas.svg",
    steps: [
      "Pindai kode QR saat memulai atau menyelesaikan shift jaga.",
      "Masukkan Kode Petugas lalu pilih nama Anda.",
      "Unggah foto kondisi perpustakaan dan audit buku.",
    ],
  },
  {
    id: "logbook",
    path: "/logbook",
    badge: "Khusus Anggota Klub · Meja Peminjaman",
    title: "Logbook Peminjaman Buku",
    subtitle: "Perpustakaan Aksara Garuda",
    filename: "qr-logbook-peminjaman.svg",
    steps: [
      "Pindai kode QR untuk mencatat peminjaman atau pengembalian.",
      "Masukkan Kode Petugas lalu pilih nama Anda.",
      "Cari nama peminjam dan catat buku yang dipinjam.",
    ],
  },
];

export function normalizeBaseUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === "localhost" ||
    lower === "127.0.0.1" ||
    lower === "::1" ||
    lower === "[::1]"
  );
}

export function resolveQrBaseUrl({
  queryBase,
  host,
  proto,
}: {
  queryBase?: string;
  host?: string | null;
  proto?: string | null;
}): {
  baseUrl: string;
  source: QrBaseSource;
  invalidCustom?: boolean;
} {
  let invalidCustom = false;

  if (queryBase !== undefined && queryBase.trim() !== "") {
    const normalized = normalizeBaseUrl(queryBase);
    if (normalized) {
      return { baseUrl: normalized, source: "custom" };
    }
    invalidCustom = true;
  }

  const envUrl = normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL);
  if (envUrl) {
    return {
      baseUrl: envUrl,
      source: "env",
      ...(invalidCustom ? { invalidCustom: true } : {}),
    };
  }

  if (host) {
    const cleanHost = host.split(",")[0]?.trim();
    if (cleanHost) {
      const scheme = proto?.split(",")[0]?.trim() === "http" ? "http" : "https";
      const normalizedHostUrl = normalizeBaseUrl(`${scheme}://${cleanHost}`);
      if (normalizedHostUrl) {
        const parsedHost = new URL(normalizedHostUrl);
        if (!isLocalHostname(parsedHost.hostname)) {
          return {
            baseUrl: normalizedHostUrl,
            source: "request",
            ...(invalidCustom ? { invalidCustom: true } : {}),
          };
        }
      }
    }
  }

  return {
    baseUrl: DEFAULT_PRODUCTION_ORIGIN,
    source: "default",
    ...(invalidCustom ? { invalidCustom: true } : {}),
  };
}

/** Generate a crisp static SVG QR code with a 4-module quiet zone directly from the target URL. */
export function generateQrSvg(url: string): QrSvgData {
  const qr = QRCode.create(url, { errorCorrectionLevel: "Q" });
  const size = qr.modules.size;
  const margin = 4;
  const viewBoxSize = size + margin * 2;

  const segments: string[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (qr.modules.get(row, col)) {
        segments.push(`M${col + margin} ${row + margin}h1v1h-1z`);
      }
    }
  }

  const pathData = segments.join("");
  const svgString = `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewBoxSize} ${viewBoxSize}" shape-rendering="crispEdges"><rect width="${viewBoxSize}" height="${viewBoxSize}" fill="#ffffff"/><path d="${pathData}" fill="#000000"/></svg>`;
  const svgDataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgString)}`;

  return {
    viewBoxSize,
    pathData,
    svgString,
    svgDataUri,
  };
}
