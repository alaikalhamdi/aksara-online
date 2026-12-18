import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { Download, ExternalLink, QrCode } from "lucide-react";
import { PageFallback } from "@/components/admin/analytics-ui";
import { requirePengurus } from "@/lib/admin-auth";
import {
  DEFAULT_PRODUCTION_ORIGIN,
  QR_POSTERS,
  generateQrSvg,
  resolveQrBaseUrl,
  type QrBaseSource,
} from "@/lib/qr";
import { QrPrintButton } from "./qr-print-button";

export const metadata: Metadata = { title: "Kode QR" };

function describeBaseSource(source: QrBaseSource, baseUrl: string): string {
  switch (source) {
    case "custom":
      return `Menggunakan alamat khusus: ${baseUrl}`;
    case "env":
      return `Menggunakan pengaturan NEXT_PUBLIC_SITE_URL: ${baseUrl}`;
    case "request":
      return `Menggunakan domain situs yang sedang diakses: ${baseUrl}`;
    case "default":
      return `Mode lokal terdeteksi — otomatis memakai alamat produksi bawaan (${DEFAULT_PRODUCTION_ORIGIN}) agar tidak tercetak tautan localhost.`;
  }
}

export default function Page(props: PageProps<"/admin/qr">) {
  return (
    <Suspense fallback={<PageFallback title="Kode QR Cetak" />}>
      <QrContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function QrContent({
  searchParams,
}: {
  searchParams: PageProps<"/admin/qr">["searchParams"];
}) {
  await requirePengurus();
  const [sp, hdrs] = await Promise.all([searchParams, headers()]);

  const queryBase = typeof sp.base === "string" ? sp.base : undefined;
  const { baseUrl, source, invalidCustom } = resolveQrBaseUrl({
    queryBase,
    host: hdrs.get("x-forwarded-host") ?? hdrs.get("host"),
    proto: hdrs.get("x-forwarded-proto"),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-4 print:hidden">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">
            Kode QR Cetak
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Kode QR dibuat langsung sebagai gambar vektor di sistem ini dan
            mengarah ke alamat situs tanpa perantara pihak ketiga, tanpa iklan,
            dan tidak pernah kedaluwarsa.
          </p>
        </div>

        <QrPrintButton label="Cetak semua poster" variant="secondary" />
      </div>

      <section
        aria-labelledby="heading-qr-url"
        className="card p-4 print:hidden sm:p-5"
      >
        <div className="flex flex-wrap items-center gap-2">
          <QrCode className="h-4 w-4 text-plum" aria-hidden="true" />
          <h2
            id="heading-qr-url"
            className="font-serif text-base font-bold text-ink"
          >
            Alamat tujuan kode QR
          </h2>
        </div>
        <p className="mt-1 text-xs text-ink-muted">
          {describeBaseSource(source, baseUrl)}
        </p>

        {invalidCustom && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-err-line bg-err-bg px-3 py-2 text-xs font-medium text-err"
          >
            Alamat URL khusus tidak valid. Gunakan format lengkap dengan{" "}
            <code>https://</code> atau <code>http://</code>.
          </p>
        )}

        <form
          action="/admin/qr"
          method="get"
          className="mt-3 flex flex-wrap items-end gap-2"
        >
          <div className="min-w-60 flex-1">
            <label
              htmlFor="qr-base-url"
              className="mb-1 block text-xs font-semibold text-ink"
            >
              Ubah alamat domain (opsional, misalnya saat pindah ke domain
              resmi)
            </label>
            <input
              id="qr-base-url"
              name="base"
              type="url"
              defaultValue={baseUrl}
              placeholder={DEFAULT_PRODUCTION_ORIGIN}
              required
              className="admin-input w-full font-mono"
            />
          </div>
          <button type="submit" className="btn-primary admin-btn">
            Terapkan URL
          </button>
          {source === "custom" && (
            <Link href="/admin/qr" className="btn-quiet admin-btn">
              Reset ke bawaan
            </Link>
          )}
        </form>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3 print:block">
        {QR_POSTERS.map((poster) => {
          const fullUrl = `${baseUrl}${poster.path}`;
          const qr = generateQrSvg(fullUrl);

          return (
            <article
              key={poster.id}
              data-qr-id={poster.id}
              className="qr-poster-card card flex flex-col justify-between p-5"
            >
              <div className="space-y-4">
                <div className="border-b-2 border-plum pb-3 text-center">
                  <p className="text-xs font-semibold tracking-wide text-plum uppercase">
                    {poster.subtitle}
                  </p>
                  <h2 className="mt-1 font-serif text-xl font-bold text-ink">
                    {poster.title}
                  </h2>
                  <p className="mt-1 text-xs text-ink-muted">{poster.badge}</p>
                </div>

                <div className="mx-auto w-full max-w-[260px] rounded-xl border-2 border-plum bg-white p-3">
                  <svg
                    viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`}
                    role="img"
                    aria-label={`Kode QR ${poster.title}: ${fullUrl}`}
                    shapeRendering="crispEdges"
                    className="block h-auto w-full"
                  >
                    <rect
                      width={qr.viewBoxSize}
                      height={qr.viewBoxSize}
                      fill="#ffffff"
                    />
                    <path d={qr.pathData} fill="#000000" />
                  </svg>
                </div>

                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink">
                  {poster.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>

                <div className="rounded-lg border border-line-soft bg-paper/55 px-3 py-2 text-center">
                  <p className="text-[11px] font-semibold text-ink-muted">
                    Tautan langsung (jika kamera tidak memindai):
                  </p>
                  <p className="mt-0.5 break-all font-mono text-xs font-semibold text-ink">
                    {fullUrl}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line-soft pt-4 print:hidden">
                <QrPrintButton
                  posterId={poster.id}
                  label="Cetak poster"
                  variant="primary"
                />
                <a
                  href={qr.svgDataUri}
                  download={poster.filename}
                  className="btn-secondary admin-btn"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Unduh SVG</span>
                </a>
                <a
                  href={fullUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-quiet admin-btn"
                >
                  <ExternalLink
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Buka</span>
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
