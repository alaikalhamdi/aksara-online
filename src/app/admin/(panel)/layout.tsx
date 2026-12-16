import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { signOutAdmin } from "@/app/admin/auth-actions";
import { AdminShell } from "@/components/admin/admin-shell";
import { getCurrentPengurus } from "@/lib/admin-auth";
import { memberGreetingName } from "@/lib/petugas-types";

async function SidebarProfile() {
  const pengurus = await getCurrentPengurus();
  if (!pengurus) return null;

  const greeting = memberGreetingName({
    full_name: pengurus.fullName,
    nickname: pengurus.nickname,
  });

  return (
    <div className="space-y-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-paper">{greeting}</p>
        <p className="truncate text-xs text-paper/75">{pengurus.email}</p>
      </div>
      <form action={signOutAdmin}>
        <button
          type="submit"
          className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-paper/30 px-3 text-sm font-semibold text-paper transition-colors hover:bg-plum-dark focus-visible:outline-paper"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Keluar
        </button>
      </form>
    </div>
  );
}

function SidebarProfileFallback() {
  return (
    <div className="space-y-2 text-xs text-paper/70">
      <p>Memuat profil…</p>
    </div>
  );
}

export default function AdminPanelLayout({
  children,
}: LayoutProps<"/admin">) {
  return (
    <AdminShell
      footer={
        <Suspense fallback={<SidebarProfileFallback />}>
          <SidebarProfile />
        </Suspense>
      }
    >
      {children}
    </AdminShell>
  );
}
