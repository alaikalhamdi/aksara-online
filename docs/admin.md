# Club-run administration (proposal)

**Goal:** each new generation of Aksara Garuda club members runs the system from the website alone. No code, no terminal, no Supabase dashboard, and no need to ask previous members. Status: proposal, see Phase 3 in [roadmap.md](roadmap.md).

## 1. The accounts belong to the club

The most common way a student-built system dies is that it lives in one graduate's personal accounts. So:

- One **club-owned Google account** (e.g. a dedicated Gmail for Aksara Garuda). Its password and recovery details are handed over with the other club inventory each year.
- That account owns the **GitHub organization** (code), the **Supabase organization** (database) and the **Vercel team** (hosting). Free tiers are enough.
- At least **two current pengurus** are also members/owners of each, so losing one person never locks the club out.
- Today the repo, Supabase project and (soon) Vercel live under personal accounts. Moving them is a one-time task: GitHub "transfer repository", Supabase "transfer project", Vercel "transfer project".

## 2. Roles

| Role | Who | Can do |
| --- | --- | --- |
| Penghuni | Current residents (and ex club members with `keeps_access`) | Check in at `/absen`, read Berita |
| Pegawai | Dorm staff and mentors, added by pengurus | Borrow books (recorded by the petugas) |
| Anggota | Club members on duty | Petugas attendance, logbook (lend / return), see today's visitors |
| Pengurus | Club officers | Everything in `/admin`: roster, residents, club members, news, exports |

Club members sign in (Supabase Auth). Residents never sign in.

## 3. Yearly tasks, all in `/admin`

| When | Task | Page |
| --- | --- | --- |
| Start of academic year | Upload the new roster CSV, check the preview (new / moving out / possible typos), confirm | Roster |
| Start of academic year | Add new club members, end old memberships (ex members keep access automatically) | Club members |
| Start of academic year | Hand over pengurus role; new pengurus confirm they can sign in before old ones are removed | Club members |
| Anytime | Add a late resident, fix a name, mark someone moved out | Residents |
| Anytime | Export visits / loans as CSV for reports | Visits, Logbook |

A **"Serah terima" (handover) page** turns this table into a checklist with links, and shows warnings such as "Roster terakhir diperbarui 13 bulan lalu" or "Hanya ada 1 pengurus".

## 4. Guard rails

- There must always be at least one pengurus; the last one cannot remove themselves.
- Roster upload always shows a preview first, and stops on suspicious changes (same rules as `npm run roster`).
- Nothing is hard-deleted from the website; residents are marked moved out, memberships are ended.
- Every admin change is recorded in an `admin_log` table (who, what, when), visible to pengurus.

## 5. What still needs a developer

Only changes to the system itself: new features, new form fields, schema migrations. The README, CLAUDE.md and docs/ are written so that a future member (or an AI coding agent) can pick that up from the repository alone.
