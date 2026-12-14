import type { Metadata } from "next";
import { Suspense } from "react";
import {
  MIN_QUERY_LENGTH,
  describePerson,
  getRememberedPerson,
  searchPeople,
  toNameKey,
  type Person,
} from "@/lib/people";
import { forgetPerson, selectPerson } from "./actions";
import { VISITOR_KINDS } from "./purposes";
import { VisitForm } from "./visit-form";

export const metadata: Metadata = { title: "Absensi Pengunjung" };

// The heading is prerendered into the static shell; everything that reads the
// cookie or the search query streams in behind <Suspense>.
export default function Page({ searchParams }: PageProps<"/absen">) {
  return (
    <>
      <h1 className="mb-4 text-2xl font-bold">Absensi Pengunjung</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <CheckIn searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CheckIn({ searchParams }: Pick<PageProps<"/absen">, "searchParams">) {
  const person = await getRememberedPerson(VISITOR_KINDS);
  if (person) return <ReturningVisitor person={person} />;

  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const pickFailed = params.galat === "nama";
  return <FindName query={q} pickFailed={pickFailed} />;
}

/** "M. Budi Santoso" -> "M. Budi"; "Citra Dewi" -> "Citra". */
function shortName(fullName: string): string {
  const words = fullName.split(" ");
  const first = words[0] ?? fullName;
  return (first.length <= 2 || first.endsWith(".")) && words[1] ? `${first} ${words[1]}` : first;
}

function ReturningVisitor({ person }: { person: Person }) {
  return (
    <>
      <div className="mb-6 rounded border border-neutral-300 p-4">
        <p className="text-lg">
          Halo, <strong>{shortName(person.full_name)}</strong>!
        </p>
        <p className="text-neutral-700">
          {person.full_name} · {describePerson(person)}
        </p>
        <form action={forgetPerson} className="mt-2">
          <button type="submit" className="text-blue-700 underline underline-offset-2">
            Bukan kamu? Ganti nama
          </button>
        </form>
      </div>
      <VisitForm firstName={shortName(person.full_name)} />
    </>
  );
}

async function FindName({ query, pickFailed }: { query: string; pickFailed: boolean }) {
  const tooShort = query !== "" && toNameKey(query).length < MIN_QUERY_LENGTH;
  const results = query && !tooShort ? await searchPeople(query, VISITOR_KINDS) : [];

  return (
    <>
      <p className="mb-4">
        Cari dan pilih nama kamu. Cukup sekali: setelah ini HP kamu akan mengingatnya.
      </p>

      {pickFailed && (
        <p role="alert" className="mb-4 rounded border-2 border-red-700 bg-red-50 p-3 text-red-900">
          Nama tidak bisa dipilih. Cari lagi, atau hubungi petugas.
        </p>
      )}

      {/* Plain GET form: works without JavaScript and keeps the query in the URL. */}
      <form action="/absen" method="get" role="search" className="mb-6">
        <label htmlFor="q" className="mb-1 block font-semibold">
          Nama
        </label>
        <div className="flex gap-2">
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            required
            minLength={MIN_QUERY_LENGTH}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="search"
            aria-describedby="q-hint"
            className="min-w-0 flex-1 rounded border border-neutral-500 px-3"
          />
          <button type="submit" className="rounded bg-blue-700 px-4 font-semibold text-white">
            Cari
          </button>
        </div>
        <p id="q-hint" className="mt-1 text-sm text-neutral-700">
          Minimal {MIN_QUERY_LENGTH} huruf, boleh sebagian nama.
        </p>
      </form>

      {tooShort && <p role="status">Ketik minimal {MIN_QUERY_LENGTH} huruf.</p>}

      {query && !tooShort && results.length === 0 && (
        <p role="status">
          Nama tidak ditemukan. Coba ejaan lain atau sebagian nama saja. Jika tetap tidak ada, hubungi petugas
          perpustakaan.
        </p>
      )}

      {results.length > 0 && (
        <section aria-labelledby="hasil">
          <h2 id="hasil" className="mb-2 font-semibold">
            Pilih nama kamu
          </h2>
          <ul className="space-y-2">
            {results.map((r) => (
              <li key={r.id}>
                <form action={selectPerson}>
                  <input type="hidden" name="person_id" value={r.id} />
                  <button
                    type="submit"
                    className="w-full rounded border border-neutral-400 px-3 py-2 text-left hover:border-blue-700 hover:bg-blue-50"
                  >
                    <span className="block font-semibold">{r.full_name}</span>
                    <span className="block text-sm text-neutral-700">{describePerson(r)}</span>
                  </button>
                </form>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-neutral-700">Tidak ada di daftar? Perjelas nama kamu lalu cari lagi.</p>
        </section>
      )}
    </>
  );
}
