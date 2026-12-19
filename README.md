# Business Manager

Auto-repair shop management system: vehicles/service records, stock inventory,
standard pricing, invoices (with PDF export), expenses/finance, and admin/audit.

`legacy/` contains the original pre-rewrite app (Express + SQLite + static HTML),
preserved read-only for reference and as the historical data source. It is excluded
from the TypeScript/ESLint build. **Do not extend it.**

## Stack

- Next.js 15 (App Router) + React 19 + TypeScript
- PostgreSQL via Prisma 6 (`DATABASE_URL` pooled, `DIRECT_URL` for migrations)
- Custom DB-backed session auth (`ADMIN` / `USER` roles), bcryptjs passwords
- Zod validation, `@react-pdf/renderer` invoice PDFs, Vitest tests

## Setup

```bash
npm install
cp .env.example .env   # then fill in real values (see Environment)
npm run db:generate    # Prisma client
npm run db:deploy      # apply migrations (production) — or `db:migrate` in dev
npm run db:seed        # creates admin user + shop settings + sample data
npm run dev
```

Seeded admin comes from `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` (password must be
at least 8 characters). Change it immediately after first login in any shared environment.

## Environment

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | Pooled Postgres URL used at runtime (e.g. Neon pooler) |
| `DIRECT_URL` | yes | Direct (unpooled) URL used by Prisma migrations |
| `SESSION_SECRET` | yes | Long random hex, required in all environments (see Phase 5 hardening); generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `ALLOW_INSECURE_DEV_SECRET` | no | Set to `1` only for throwaway local dev without a secret |
| `SEED_ADMIN_USERNAME` | no | Default `admin` |
| `SEED_ADMIN_PASSWORD` | seed only | Required by `npm run db:seed`, min 8 chars |
| `TEST_DATABASE_URL` | tests only | PostgreSQL used by integration tests; must contain `test` in the database name (guarded) |

## Scripts

| Script | What it does |
|---|---|
| `dev` / `build` / `start` | Next.js dev server / production build (`prisma generate && next build`) / start |
| `lint` | ESLint (`src/**`, flat config) |
| `typecheck` | `tsc --noEmit` (strict) |
| `test` | Vitest unit tests (`src/**/*.test.ts`) |
| `db:validate` / `db:generate` / `db:migrate` / `db:deploy` | Prisma schema check / client gen / dev migrations / production migrations |
| `db:seed` | Seed admin + shop settings + samples (`prisma/seed.ts`) |
| `import:legacy` | Optional legacy JSON importer (`scripts/import-legacy.ts`) — see `plans/Architectural-and-Systemic-Fix-Plan.md` Phase 10 |

## Roles

- `ADMIN` — everything: invoices, finance/expenses, pricing mutations, users, shop settings,
  destructive stock/record operations.
- `USER` — day-to-day work: vehicles/service records, timeline entries, read-only stock/pricing.

## Layout

```
src/app/            routes (auth group, dashboard group, api/)
src/components/     client islands (forms/tables)
src/lib/actions/    server actions (auth → zod → service)
src/lib/            auth, audit, errors, format, rate-limit, schemas, pdf
src/services/       business logic + Prisma access (authorization enforced here)
prisma/             schema, migrations, seed
scripts/            one-off importers
plans/              planning docs (historical)
legacy/             archived v1 app — read-only reference
```
