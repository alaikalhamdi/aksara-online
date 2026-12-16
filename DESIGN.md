# Design: Aksara Garuda Online

The visual direction for every page. Read it before writing or restyling UI. Performance rules in [CLAUDE.md](CLAUDE.md) still win: if a choice here costs a web font, an image, a client component or a library, drop the choice.

**Design read:** a phone-first library tool for dorm residents and club members, opened by scanning a QR code at the desk. Warm, plain, a little bookish.

**Dial: ENERGY 2 / RHYTHM 1 / MOTION 1**

- ENERGY 2: two brand colors and a serif heading make it feel like *our* library, not a blank form.
- RHYTHM 1: people come to finish one task quickly. Every page uses the same shape so nobody has to relearn it.
- MOTION 1: color changes on hover/press, nothing else. No JS animation, no entrance effects.

## Identity in one line

A cream page with a plum book spine: a solid plum header bar across the top, serif headings with a short plum bookmark ribbon under the page title, and plum buttons for the one thing to do next.

## Color

Two brand colors set by the club, plus a few supporting colors. Contrast ratios were checked with the WCAG formula.

| Token | Hex | Use | Contrast |
|---|---|---|---|
| `paper` | `#FCE6C1` | Page background (Light Yellow) | |
| `plum` | `#75212E` | Header bar, primary buttons, focus ring, title ribbon, selected state | 8.56:1 on `paper` |
| `plum-dark` | `#5A1923` | Hover and pressed state of plum buttons | 10.78:1 with `paper` text |
| `card` | `#FFF6E5` | Cards, inputs, tables: anything raised above the page | |
| `ink` | `#2B1A14` | Body text, headings | 13.67:1 on `paper`, 15.52:1 on `card` |
| `ink-muted` | `#5C4433` | Help text, secondary info, timestamps | 7.39:1 on `paper` |
| `line` | `#8C6B4A` | Input and button borders (must be visible) | 3.99:1 on `paper`, 4.53:1 on `card` |
| `line-soft` | `#DDBF92` | Dividers between rows and around cards (decorative only) | |

Status colors. Always shown with words ("Berhasil", "Gagal", "Terlambat"), never with color alone, because error red sits close to plum:

| Status | Text | Background | Border |
|---|---|---|---|
| Success | `#1E5B38` | `#E3F0DC` | `#2F7A4C` |
| Error | `#8A1C12` | `#FBE0D8` | `#B3261E` |
| Warning (overdue, attention) | `#6B4A00` | `#FFF0B8` | `#6B4A00` |

Rules:

- Plum is the accent. It goes on the header bar, one primary button per screen, the focus ring and the title ribbon. Don't use it for body text, icons or backgrounds of whole sections.
- No blue anywhere. Neutral grays (`neutral-*`) are replaced by the warm tokens above.
- No gradients, glows or shadows, apart from the single `card` shadow below.
- Light theme only. The cream page is the club's chosen identity, and a dark theme would double the CSS and testing for a tool used for 30 seconds at a desk. If dark mode is ever added, it must be complete (both themes checked).
- `themeColor` in the viewport metadata is `plum`, so the phone's status bar matches the header bar.

## Typography

System fonts only: no download, no layout shift.

- **Headings (`h1` to `h3`):** serif stack `ui-serif, Georgia, Cambria, "Times New Roman", serif`. A library is about books, and a serif gives that feel without loading a font.
- **Everything else:** the existing sans stack (`system-ui, …`). It reads well at small sizes and in forms.
- Sizes: `h1` 1.75rem bold, `h2` 1.25rem semibold, `h3` 1.0625rem semibold, body 1rem, help text 0.875rem. Inputs stay at least 16px (stops iOS zoom).
- No all-caps labels, no wide letter-spacing, no monospace except for call numbers (`000.12 ABC`), where fixed width helps line digits up.

## Links look like buttons

The club asked for no blue text links. Every way to go somewhere or do something looks like a button.

- **Navigation stays `<a href>` (`next/link`)** so it works without JS, can open in a new tab, and is announced as a link. Only its look changes.
- **Actions stay `<button>`** inside a `<form>` with a Server Action.
- No inline links in running text. If a sentence needs to point somewhere, end the sentence and put a button after it.
- The base `a` style drops the blue underline: `color: inherit; text-decoration: none`. Links get their look from one of the button classes.

Three button styles, defined once in `globals.css` under `@layer components`:

| Class | Look | When |
|---|---|---|
| `.btn-primary` | `plum` fill, `paper` text, no border | The one main action on the screen: "Catat kunjungan", "Simpan", "Masuk" |
| `.btn-secondary` | `card` fill, `plum` text, 2px `plum` border | Other real actions and navigation: "Ganti nama", "Kembali ke beranda", "Perpanjang" |
| `.btn-quiet` | No fill, `ink` text, 1px `line` border | Minor actions: "Reset pencarian", "Batal", "Keluar" |
| `.btn-danger` | `card` fill, error text, 2px error border | Actions that end something: "Akhiri keanggotaan", "Tandai pindah" |

Shared button rules:

- `min-height: 44px`, padding `0.625rem 1rem`, `font-weight: 600`, radius `0.5rem`.
- Full width on phones (`w-full`), auto width from `sm:` up when several sit in a row.
- Hover and pressed: primary goes to `plum-dark`; secondary and quiet get a `paper` fill. Transition only `background-color` and `border-color`, 120ms.
- Disabled: `opacity: 0.55; cursor: not-allowed`, plus the label changes ("Menyimpan…") when pending.
- `cursor: pointer` on every enabled control, set once in the base layer.
- An arrow (`→`) appears only on the home page menu buttons, where it means "opens another page". Nowhere else.

## Layout

- One column, `max-w-2xl`, `px-4`. Admin tables may widen to `max-w-4xl`.
- Every page has the same order: header bar → `h1` with ribbon → one short line saying who the page is for → the form or list → secondary actions at the bottom.
- **Header bar:** full-width `plum` band, `paper` text, site name in the serif. It's the only plum surface larger than a button, and it's the "book spine" that makes every page recognizable.
- **Title ribbon:** under each `h1`, a `plum` bar 3rem wide and 4px tall (`h1::after`), with 0.5rem gap above and 1.25rem below. It's the repeated motif: the same mark on every page.
- **Spacing scale:** 0.5rem inside groups, 1rem between fields, 1.5rem between sections, 2.5rem before the bottom actions. Don't use the same gap everywhere: closer means related.
- **Cards** (`card` fill, 1px `line-soft` border, radius 0.75rem, padding 1rem) only for things that are separate objects: a loan, a resident, a home-menu destination. Forms sit on the page, not inside a card.
- **Elevation:** the one shadow is `0 1px 0 #DDBF92` under cards, like a page edge. Nothing floats.
- **Radius:** 0.5rem for buttons and inputs, 0.75rem for cards. No pills.

## Forms

- Inputs: `card` fill, 1px `line` border, radius 0.5rem, 44px tall, label above in `ink` semibold, help text below in `ink-muted` 0.875rem.
- Focus: 3px `plum` outline with a 2px offset, on every focusable element. Never remove it.
- Checkbox and radio choices (visit purpose, photo type) are full-width rows with a 44px tap area. The checked row gets a `plum` 2px border and the native control is tinted with `accent-color: #75212E`.
- One primary button at the end of the form, full width on phones.
- Messages: success and error boxes use the status colors with a 2px border, start with a word ("Berhasil:", "Gagal:"), and use `role="status"` or `role="alert"`.

## Home page

The home page is a menu, not a landing page.

- `h1` "Perpustakaan Aksara Garuda" with ribbon, one line "Asrama Mahasiswa Nusantara. Khusus penghuni terdaftar."
- Destinations as `card`-style buttons, each a whole `<a>`: title in the serif + `ink`, one-line description in `ink-muted`, `→` on the right. Visitor attendance (`/absen`) comes first and is the only one in `btn-primary` colors, because it's what most people who scan the QR want.
- Pages that don't exist yet are left out of the menu. Berita is hidden until Phase 6 ships.
- "Admin pengurus" sits at the bottom as a `.btn-quiet`.

## States

Every list or data view has three states with words, not icons:

- **Empty:** says why it's empty and what to do. "Belum ada pinjaman aktif. Catat peminjaman pertama di atas."
- **Loading:** the existing `<Suspense>` fallback, plain text "Memuat daftar pinjaman…". No spinner, no skeleton.
- **Error:** what failed and what to try. "Gagal memuat data. Muat ulang halaman, atau hubungi pengurus jika berulang."

## Motion

- Only `background-color`, `border-color` and `color` transitions, 120ms, on buttons, inputs and choice rows.
- No entrance animations, no loops, no scroll effects.
- `prefers-reduced-motion` already turns transitions off (in `globals.css`).

## Not used (public QR pages)

On public QR routes (`/`, `/absen`, `/absen/petugas`, `/logbook`, `/berita`), no icon library, no illustrations, no images in the UI, no emoji, no badges except real statuses (Terlambat, Diperpanjang, Pindah), no stats on the home page, no web fonts.

## Desktop-first Admin Dashboard (`/admin`)

The `/admin` area (`src/app/admin/(panel)/`) is designed for pengurus working on a laptop or desktop rather than a phone scanning a QR code, so it prioritizes **utility, density, and data visualization** while keeping the same cream-and-plum palette and system fonts:

- **Route-isolated dependencies:** `recharts` (charts) and `lucide-react` (sidebar/KPI/table icons) are imported strictly inside `/admin` and `src/components/admin/` so public QR routes transfer zero extra JS.
- **App shell:** Full-width layout (`max-w-7xl` content area) with a persistent 256px solid `plum` left sidebar (`#75212E` with `paper` active pill, collapsible drawer on narrow screens) via `src/components/admin/admin-shell.tsx`. `/admin/login` sits outside `(panel)` as a centered card.
- **Visualizations (`/admin`):** Period switcher (`7d`, `30d`, `semester`, `all`), 4-column KPI cards with `tabular-nums`, and interactive `recharts` charts using `plum` (`#75212E`) and warm `ochre` (`#B46B1E`) on `card` surfaces (`#FFF6E5`).
- **Tables & slide-over drawers:** `/admin/penghuni`, `/admin/pegawai`, and `/admin/anggota` use filter toolbars, sticky-header data tables (`.admin-table`), and right slide-over drawers (`src/components/admin/drawer.tsx`) for add/edit/status forms.

## How to apply it

1. Add the color tokens to `@theme` in `src/app/globals.css` (`--color-paper`, `--color-plum`, …) so Tailwind classes like `bg-plum` and `text-ink` exist.
2. Update the base layer: `body` colors, heading font, `a` reset, focus color, `cursor: pointer`, `accent-color`.
3. Add `.btn-primary`, `.btn-secondary`, `.btn-quiet`, `.btn-danger` and the `h1::after` ribbon under `@layer components`.
4. Replace `blue-*`, `neutral-*`, `red-*` and `green-*` classes in pages with the tokens and button classes.
5. Change `themeColor` to `#75212E` and restyle the header in `src/app/layout.tsx`.
