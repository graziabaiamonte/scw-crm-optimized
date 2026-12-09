<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## What this is

**CRM Scalaweb**, the internal CRM of the Scalaweb digital agency. It covers sales (Vendita/Vendite, preventivi, contratti), production (progetti with sezioni and step, piani mensili/PED, calendario), reports (Google Ads, Meta, monthly PDF reports, redditività) and administration (scadenziario, economia, ordini fornitori). It runs on Next.js 16 (App Router, React 19), Supabase (Postgres, Auth and Realtime), Tailwind v4 and TanStack Query, and is deployed on Vercel (`fra1`, served at `crm.scalaweb.it`).

**Everything is in Italian**: UI, identifiers, file names, code comments, SQL and commit messages. Follow that. Comments are long, plain-language explanations that often carry a date (`(24/09/2026)`) and the reason for the change. Commit messages are one long Italian sentence describing the change from the user's point of view.

## Commands

```bash
npm run dev      # dev server on http://localhost:3002 (not 3000)
npm run build
npm run start    # production server on port 3002
npm run lint     # eslint (flat config, next core-web-vitals + typescript)
npx tsc --noEmit # type check
```

There is no test suite. Check changes with `tsc`, lint and by running the app. `.claude/launch.json` has a second dev config on port 3012 (`crm-anteprima`).

If `node_modules` is missing, run `npm install` before reading the Next docs mentioned above (`node_modules/next/dist/docs/`).

## Architecture

### Local-first stores + sync engine (the core idea)

The browser's `localStorage` is the working copy and Supabase is the shared truth. This takes several files to see:

- **Stores** (`src/lib/*-store.ts`) are plain modules: an in-memory `cache` plus a `listeners` set, exposed through `useSyncExternalStore`. They read and write **only** through `leggiLocale` / `salvaLocale` from `src/lib/storage-sicuro.ts`, never `localStorage` directly. They know nothing about Supabase. `note-store.ts` is a small, typical example to copy.
- **`write()` must call `timbra(prev, next)`** (`src/lib/timbro.ts`). It stamps `aggiornatoAt` on the rows that changed, and the sync engine uses that stamp to decide which copy is fresher. Stores also subscribe with `onScrittaAltrove(KEY, …)` to drop their cache when another tab writes.
- **`src/lib/sincronizzazione.ts`** (~3.5k lines) is the sync engine. `storage-sicuro` has one hook point (`onSalvaLocale`): every local save is pushed row by row to Supabase. On startup it downloads tables in pages of 1000 and **merges** them with the local data (union; the DB wins on the same id; rows that exist only locally are pushed up unless a receipt shows they were deleted elsewhere). Realtime on channel `crm-novita` brings in colleagues' changes.
- **The `TABELLE` array** in `sincronizzazione.ts` maps each store key (`crm-…`) to a table. `colonne` is a list of `[storeField, db_column, fallback?]` and applies in both directions; fields not listed stay local only. Nested archives (a progetto with sezioni and step, a piano with righe, preventivi, contratti…) are split into parent and child tables on push (`figli`) and rebuilt on download (`monta`). Flags: `soloAdmin` (governance tables only the Proprietà pushes), `soloRuoli`, `soloPersone`, `oggetto` (the store holds an object, not a list).
- **Deletions** are tracked through tombstones: `src/lib/lapidi-store.ts` (automatic) and `src/lib/riparazioni.ts` (`CANCELLATE_PER_SEMPRE`, manual fixes). Without one, a deleted row can come back from another browser.
- **Adding a synced field or store** takes three steps: change the store type, add the column mapping in `TABELLE`, and add a new numbered SQL block in `supabase/schema/`.

### Database schema (`supabase/schema/`)

The schema is a sequence of numbered SQL blocks (`01-…` to `165-…`, plus `01b`). Each one is run **by hand** in the Supabase SQL Editor; there is no migration tool. To change the schema, add the next number with a descriptive Italian name. Some blocks are one-off data fixes for specific clients. `00-COME-FUNZIONA.md` explains the two rules: IDs are `text` and keep their current human values (`diletta`, `ceo`, service codes), and the old passwords are not migrated. `67-indietro.sql` only undoes block 67, and `supabase/archivio/` is obsolete (**do not run it**). `scripts/ricostruisci-schema.mjs` replays every block on an **empty** database; `scripts/apri-backup.mjs` and `scripts/carica-backup.mjs` handle the encrypted nightly backups (cron `/api/backup/notte` → SharePoint).

### Auth, roles and access

- **`src/proxy.ts`** is the Next 16 replacement for `middleware.ts`. It refreshes the Supabase session and redirects to `/login` when `NEXT_PUBLIC_AUTH_ATTIVA === "true"`. It also enforces a forced password change (`app_metadata.cambia_password` / `cambia_password_dal`) and MFA (`aal2`, `NEXT_PUBLIC_DUE_PASSAGGI`, see `src/lib/due-passaggi.ts`). Public paths are listed in `APERTE`: a new public page or API route must be added there.
- **API routes** that use server credentials (Brevo, SharePoint, Google, Meta) start with `chiamanteAttivo()` from `src/lib/guardia-api.ts` (logged in, and `utenti.stato = 'attivo'`).
- **Roles** (`src/lib/roles.ts`): `venditore` | `responsabile` (shown as "Amministrazione") | `operativo` | `admin` (shown as "Proprietà"). Users get them through groups, and they also have combinable specializations. Navigation for each role lives in `roles.ts`, and the current role comes from `src/components/role-context.tsx` and `accesso-vero.tsx`.
- Supabase clients: `src/lib/supabase/client.ts` (browser) and `src/lib/supabase/server.ts` (server, cookie-based). Server-only integrations live in `src/lib/*-server.ts` and `src/lib/google/`.

### Layout of the app

- `src/app/(app)/` holds the logged-in sections, all wrapped in `AppShell` (`src/components/app-shell.tsx`).
- Top-level routes outside `(app)` are standalone pages: login and MFA, legal pages, the public client form `piano-cliente/[token]`, and the print views (`stampa-*`).
- `src/app/api/` holds the route handlers for external services: Google OAuth and Ads, Meta, Brevo newsletter, SharePoint/Microsoft Graph archive, bandi (through the Cloudflare worker in `cloudflare/bandi-ponte.js`), PDF generation (`pdf-lib`) and Excel (`exceljs` / `xlsx`).
- `next.config.ts` sets the security headers and, in production only, an **enforced CSP**. A new external origin (fetch, image, websocket) must be added to `fontiFidate`, or the browser blocks it. Violations are logged to the `csp_segnalazioni` table.

### Product context

`docs/Specifica.md` is the original functional spec (zones, roles, data model). `docs/*.pdf` and `docs/*.md` hold later status and handover notes.
