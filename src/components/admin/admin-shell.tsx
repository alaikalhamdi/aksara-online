"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import {
  ArrowUpRight,
  BookMarked,
  BookOpen,
  BookPlus,
  Briefcase,
  CalendarClock,
  ClipboardCheck,
  ExternalLink,
  FileUp,
  Footprints,
  History,
  KeyRound,
  LayoutDashboard,
  Menu,
  QrCode,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";

type NavItem = {
  label: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  exact?: boolean;
  externalFeel?: boolean;
};

const NAV_GROUPS: readonly { title: string; items: readonly NavItem[] }[] = [
  {
    title: "Utama",
    items: [
      { label: "Ringkasan", href: "/admin", icon: LayoutDashboard, exact: true },
    ],
  },
  {
    title: "Data Master",
    items: [
      { label: "Penghuni", href: "/admin/penghuni", icon: Users },
      { label: "Sinkron Roster", href: "/admin/roster", icon: FileUp },
      { label: "Anggota Klub", href: "/admin/anggota", icon: ShieldCheck },
      { label: "Pegawai & Mentor", href: "/admin/pegawai", icon: Briefcase },
    ],
  },
  {
    title: "Statistik",
    items: [
      { label: "Kunjungan", href: "/admin/kunjungan", icon: Footprints },
      { label: "Logbook Peminjaman", href: "/admin/logbook", icon: BookMarked },
      { label: "Absensi Petugas", href: "/admin/absensi", icon: CalendarClock },
      { label: "Log Aktivitas", href: "/admin/aktivitas", icon: History },
    ],
  },
  {
    title: "Form Petugas",
    items: [
      {
        label: "Isi Logbook",
        href: "/logbook",
        icon: BookPlus,
        externalFeel: true,
      },
      {
        label: "Isi Absen Jaga",
        href: "/absen/petugas",
        icon: ClipboardCheck,
        externalFeel: true,
      },
      {
        label: "Beranda Publik",
        href: "/",
        icon: ExternalLink,
        exact: true,
        externalFeel: true,
      },
    ],
  },
  {
    title: "Pengaturan",
    items: [
      { label: "Kode QR", href: "/admin/qr", icon: QrCode },
      { label: "Akun Saya", href: "/admin/akun", icon: KeyRound },
    ],
  },
];

function SidebarContent({
  pathname,
  footer,
  onNavigate,
}: {
  pathname: string;
  footer: ReactNode;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col bg-plum text-paper">
      <div className="border-b border-paper/15 px-5 py-5">
        <Link
          href="/admin"
          onClick={onNavigate}
          className="flex items-center gap-3 focus-visible:outline-paper"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-paper text-plum">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-serif text-base font-bold leading-tight text-paper">
              Aksara Garuda
            </span>
            <span className="block text-xs text-paper/75">Panel Pengurus</span>
          </span>
        </Link>
      </div>

      <nav
        aria-label="Menu admin"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-3 text-xs font-semibold text-paper/65">
              {group.title}
            </p>
            <ul className="space-y-1">
              {group.items.map((item) => {
                const isActive = item.exact
                  ? pathname === item.href
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={
                        isActive
                          ? "flex min-h-10 items-center gap-2.5 rounded-lg bg-paper px-3 py-2 text-sm font-semibold text-plum shadow-xs focus-visible:outline-paper"
                          : "flex min-h-10 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-paper/90 transition-colors hover:bg-plum-dark hover:text-paper focus-visible:outline-paper"
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.externalFeel && (
                        <ArrowUpRight
                          className="h-3.5 w-3.5 shrink-0 opacity-70"
                          aria-hidden="true"
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-paper/15 p-4">{footer}</div>
    </div>
  );
}

export function AdminShell({
  footer,
  children,
}: {
  footer: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <div className="admin-shell min-h-screen bg-paper lg:flex print:block print:bg-white">
      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-64 lg:shrink-0 lg:border-r lg:border-plum-dark print:hidden">
        <SidebarContent pathname={pathname} footer={footer} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-plum px-4 py-3 text-paper lg:hidden print:hidden">
          <Link
            href="/admin"
            className="flex items-center gap-2.5 font-serif text-base font-bold text-paper focus-visible:outline-paper"
          >
            <BookOpen className="h-5 w-5" aria-hidden="true" />
            <span>Aksara Garuda · Admin</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Buka menu navigasi"
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-paper/30 px-2.5 text-paper hover:bg-plum-dark focus-visible:outline-paper"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi admin"
          >
            <div
              className="fixed inset-0 bg-ink/50"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <div className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Tutup menu navigasi"
                className="absolute top-4 right-3 z-20 inline-flex min-h-9 items-center justify-center rounded-lg border border-paper/30 px-2 text-paper hover:bg-plum-dark focus-visible:outline-paper"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
              <SidebarContent
                pathname={pathname}
                footer={footer}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
          </div>
        )}

        <main id="konten" className="min-w-0 flex-1">
          <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 print:max-w-none print:p-0">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
