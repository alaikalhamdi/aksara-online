import type { AdminLogItem } from "@/lib/admin-log";
import { formatShortWibDate } from "@/lib/loans-types";
import { formatWibTime, getWibParts } from "@/lib/shifts";
import { EmptyRow } from "@/components/admin/analytics-ui";

const ACTION_LABELS: Readonly<Record<string, string>> = {
  bootstrap_pengurus: "Aktifkan pengurus pertama (CLI)",
  add_club_member: "Tambah anggota klub",
  reactivate_club_member: "Aktifkan kembali anggota klub",
  update_member_nickname: "Ubah nama panggilan",
  change_member_role: "Ubah peran anggota",
  end_club_membership: "Akhiri keanggotaan klub",
  activate_pengurus_account: "Aktifkan akun admin pengurus",
  reset_pengurus_password: "Buat kata sandi sementara pengurus",
  change_password: "Ganti kata sandi sendiri",
  add_resident: "Tambah penghuni",
  edit_resident: "Ubah data penghuni",
  mark_resident_moved_out: "Tandai pascahuni",
  readmit_resident: "Aktifkan kembali penghuni",
  toggle_resident_access: "Ubah izin akses perpustakaan",
  add_staff: "Tambah pegawai / mentor",
  edit_staff: "Ubah data pegawai / mentor",
  deactivate_staff: "Nonaktifkan pegawai / mentor",
  reactivate_staff: "Aktifkan kembali pegawai / mentor",
};

function formatLogSummary(item: AdminLogItem): string {
  const label = ACTION_LABELS[item.action] ?? item.action;
  const details = item.details;
  const name =
    typeof details.full_name === "string"
      ? details.full_name
      : typeof details.name === "string"
        ? details.name
        : null;
  const role = typeof details.role === "string" ? details.role : null;
  const parts = [label];
  if (name) parts.push(name);
  if (role) parts.push(`(${role})`);
  return parts.join(" · ");
}

export function AdminLogList({ items }: { items: AdminLogItem[] }) {
  if (items.length === 0) {
    return <EmptyRow>Belum ada catatan perubahan admin.</EmptyRow>;
  }
  return (
    <ul className="divide-y divide-line-soft">
      {items.map((item) => (
        <li key={item.id} className="px-5 py-3 text-sm">
          <p className="font-medium text-ink">{formatLogSummary(item)}</p>
          <p className="mt-0.5 text-xs tabular-nums text-ink-muted">
            Oleh {item.actorName} · {formatShortWibDate(getWibParts(new Date(item.at)).date)},{" "}
            {formatWibTime(item.at)} WIB
          </p>
        </li>
      ))}
    </ul>
  );
}
