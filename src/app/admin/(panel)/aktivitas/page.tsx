import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { AdminLogList } from "@/components/admin/admin-log-list";
import { PageFallback, Panel } from "@/components/admin/analytics-ui";
import { getActivityLog } from "@/lib/admin-analytics";
import { requirePengurus } from "@/lib/admin-auth";

export const metadata: Metadata = { title: "Log Aktivitas Admin" };

const TITLE = "Log Aktivitas Admin";
const LIMIT = 100;

export default function Page() {
  return (
    <Suspense fallback={<PageFallback title={TITLE} />}>
      <ActivityContent />
    </Suspense>
  );
}

async function ActivityContent() {
  await requirePengurus();
  const items = await getActivityLog(LIMIT);

  return (
    <div className="space-y-6">
      <div className="border-b border-line-soft pb-4">
        <Link href="/admin" className="btn-quiet admin-btn admin-btn-sm mb-3">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Ringkasan
        </Link>
        <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">{TITLE}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Setiap perubahan di panel pengurus tercatat otomatis.
        </p>
      </div>

      <Panel title="Perubahan terbaru" subtitle={`Maksimal ${LIMIT} catatan terakhir`}>
        <AdminLogList items={items} />
      </Panel>
    </div>
  );
}
