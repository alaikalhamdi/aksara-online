# Conventions

## Language

- UI text: Bahasa Indonesia.
- Code, identifiers, comments, commit messages, docs: English. Exception: docs meant for the club or the pengasuh (e.g. `docs/to-confirm.md`) are in Bahasa Indonesia.
- Route segments use the Indonesian feature names residents already know (`/berita`, `/absen`, `/logbook`).

## Code

- TypeScript strict. No `any` without a comment explaining why.
- Server Components by default. Add `'use client'` only for real interactivity, and keep client components small and at the leaves.
- Data access goes through `src/lib/` helpers, not inline in pages.
- Validate all input in Server Actions. Never trust the client, including hidden fields.
- One route folder per page under `src/app/`; colocate route-only components there, shared ones in `src/components/`.
- Before adding a dependency, check whether the platform (HTML, CSS, Next.js, Supabase) already does it.

## Performance budget

- Form pages (`/absen`, `/absen/petugas`): usable from the first HTML response; aim for under ~100 KB of JS transferred and LCP under 2.5 s on a mid-range phone over 4G.
- No web fonts (system font stack), no icon fonts, no large images. Inline SVG if an icon is really needed.
- Use `next/image` for any content image, with explicit sizes.
- Check `npm run build` output for route sizes when adding client code.

## Responsive layout

- Design at 360 px wide first, then let it grow. Content column max width `max-w-2xl`.
- Single-column forms. Labels above inputs. Full-width submit button on phones.
- Use the right keyboard: `inputmode="numeric"`, `type="tel"`, `type="email"`, `autocomplete` hints.
- No horizontal scrolling at 320 px.

## Accessibility (WCAG 2.2 AA)

- Every input has a visible `<label>`. Placeholder text is not a label.
- Errors: text next to the field, linked with `aria-describedby`, plus a summary after submit. Don't rely on color alone.
- Success / error messages after submit go in a `role="status"` (or `role="alert"` for errors) region.
- Visible focus (global `:focus-visible` style is in `globals.css`; don't remove outlines).
- Tap targets at least 44 × 44 px. Body text at least 16 px; inputs at least 16 px (prevents iOS zoom).
- Color contrast at least 4.5:1 for text.
- Headings in order, one `<h1>` per page. Use `<main>`, `<nav>`, `<header>` landmarks.
- Respect `prefers-reduced-motion`.

## Database

- Table and column names: English, `snake_case`, plural tables (`visits`, `loans`).
- Every table: `id`, `created_at timestamptz default now()`, RLS enabled.
- One migration per change, named `YYYYMMDDHHMMSS_short_description.sql` (the Supabase CLI does this).

## Git

- `main` is production. Work on short-lived branches; Vercel builds a preview for each.
- Run `npm run check` before committing.
- Never commit `.env.local` or any key.
