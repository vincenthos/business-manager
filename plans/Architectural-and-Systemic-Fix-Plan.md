# Architectural and Systemic Fix Plan — Business Manager (v2 / Next.js rewrite)

| Field | Value |
|---|---|
| Status | **PLAN ONLY — no code changed yet. Awaiting approval per phase.** |
| Date | 2026-12-19 |
| Scope | `src/**`, `prisma/**`, `scripts/**`, config. `legacy/` is read-only reference; not fixed in place. |
| Source | Full read-only study of this repo (backend, frontend, legacy, plans, schema), verified: `npm test` 10/10 ✅, `tsc --noEmit` clean ✅, `eslint src` clean ✅. Build not run. |
| Guideline | `agents.md` — no sabotage, no overcomplication. Every phase below is the smallest change that fixes the systemic root cause, not a rewrite of a rewrite. |

---

## 1. Executive summary

The v2 app is well-layered (pages → server actions → services → Prisma/PostgreSQL) and its
core money/stock math is mostly correct. The bugs found are **systemic**, i.e. a small number of
missing cross-cutting mechanisms cause many symptoms:

| # | Root cause (systemic) | Symptoms it produces |
|---|---|---|
| S1 | **No authorization context inside services** — services take a bare `userId: string`, guards live only in actions/pages | Any `USER` can delete stock/service records and forge adjustments; one forgotten guard = open door; no per-action audit identity guarantees |
| S2 | **No domain error taxonomy** — `getErrorMessage` returns raw `Error.message`, status codes discarded (`src/lib/errors.ts:13`) | Prisma errors (P2002/P2025/FK/connection) leak to UI; services skip existence checks and rely on leaks; clients cannot distinguish 401/403/404/409 |
| S3 | **Lifecycle operations not transactional / not state-checked atomically** | Invoice status races, stock loss on record delete, invoice PART sales never deduct stock, plate-race unique violations, customer overwrite on plate reuse |
| S4 | **No single source of truth for time / money / settings** — `format.ts` hardcodes `id-ID`/IDR/`Asia/Jakarta`, finance uses UTC, invoice year uses server-local year; 4 shop settings stored but never read | Off-by-one default dates before 07:00 WIB, finance period ≠ displayed dates, `laborCostPerMin`/`itemMarkupPct`/`timezone`/`currency` are dead configuration |
| S5 | **Forms/lists have no shared client contract** — per-component ad-hoc `busy`/`error` state, `useState` initialized once from props, no pagination contract | Stale form data across records, double-submit on destructive buttons, off-screen errors, unbounded full-table renders |
| S6 | **Homemade auth primitives + split enforcement points** — SHA256(token.secret) instead of HMAC, dev-secret fallback, timing-skipped bcrypt, case mismatch, no middleware, duplicated page/layout guards | Username enumeration, `Admin` vs `admin` distinct accounts, `/stock` page relying solely on layout, double DB lookups per request |
| S7 | **Best-effort audit/rate-limit outside the transaction, IP never propagated** | Silent audit loss on crash, `ip=NULL` on almost all rows, rate-limit bursts >5, unaudited PDF downloads, expired rows never purged |
| S8 | **Validation boundaries inconsistent with DB** — Zod maxes ≠ `Decimal` precision, unbounded id arrays, string dates validated late, `z.coerce.number("") → 0` | Value passes Zod then fails at DB (`itemMarkupPct=1000`), huge bulk-delete payloads accepted, empty prices silently become 0 |
| S9 | **Whole v2 rewrite is uncommitted/untracked**, single squashed migration, no README/CI/backups | Highest single risk to the project: loss of all v2 work; no reproducible setup for anyone else |

**Fix strategy:** introduce the missing cross-cutting mechanisms once (S1–S8), then fix each
bug as a consumer of those mechanisms. Phases are ordered so each is independently shippable
and verifiable. No phase changes behavior silently — §10 lists the decisions only the shop
owner can make.

---

## 2. Principles & non-goals

**Principles**

1. *Fix the mechanism, not the symptom.* E.g. don't patch one delete button — fix guard,
   transaction, error mapping, and audit together per domain.
2. *Server is source of truth* for totals, stock, status transitions, and authorization.
   Client state is display-only.
3. *Fail closed.* Unknown actor, unknown error, missing secret → deny/error, never allow.
4. *Every mutation is atomic + audited.* If it changes stock/money/status, it happens in one
   Prisma transaction and writes its audit row in the same transaction (or a durable outbox —
   see Phase 5 decision).
5. *No silent fallbacks.* Invalid IDs → 404, bad dates → 400, stale forms → refetch. Nothing
   quietly opens a blank record or coerces `NaN → Rp0`.
6. *Characterize before changing.* Add a failing regression test first for each high bug,
   then fix until green. Existing 10 tests must stay green throughout.

**Non-goals (explicitly out of scope unless §10 decisions say otherwise)**

- No UI framework/Tailwind migration; `globals.css` + inline styles stay, only a11y/responsive
  defects are fixed (Phase 8).
- No ORM/framework replacement; Prisma + Next server actions stay.
- No fixing the `legacy/` app in place; it is archived reference + import source only.
- No new product features (password reset flow, customer portal, reporting suites) — listed
  as *follow-ups* in §11, not smuggled into fix phases.

---

## 3. Phase 0 — Stabilize the baseline (do first, before any fix)

**Why:** all of v2 (`src/`, `prisma/`, configs) is untracked on branch `feat/nextjs-vercel`.
Any accident loses the rewrite. No other ordering matters until this is done.

| Step | Action | Acceptance |
|---|---|---|
| 0.1 | Commit the rewrite as-is (legacy renames + all v2 files) on `feat/nextjs-vercel`, after confirming `.env` is ignored and contains no committed secrets | `git status` clean except intended files; `git log` shows the baseline commit |
| 0.2 | Harden `.gitignore`: add `tsconfig.tsbuildinfo`, `legacy/*.png` screenshot decision, `.vitest/`/coverage if produced | `git status` stays clean after a full test/build cycle |
| 0.3 | Verify from a clean state: `npm ci && npm run build && npm test && npm run typecheck && npm run lint` | All green; record results in PR/commit notes |
| 0.4 | DB safety: take a Neon branch/backup or dump before Phase 3+ migrations; document restore steps in README stub | Backup exists; restore documented |
| 0.5 | Add minimal `README.md`: prerequisites, env vars (from `.env.example`), `db:seed`, `import:legacy`, scripts table | A second person can run the app from the README alone |
| 0.6 | Add CI (GitHub Actions): `npm ci`, lint, typecheck, test on push/PR (build job optional until Phase 9 test DB exists) | CI green on the baseline commit |

**Rollback:** none needed (no behavior change).

---

## 4. Phase 1 — Authorization architecture (fixes S1, part of S6)

**Root cause:** services accept `userId: string` and authorize nothing
(`src/services/*.service.ts`); every action/page must remember its guard
(`src/lib/actions/*.ts`, `src/app/(dashboard)/**`). Result today: `USER` role can create/
update/adjust/delete **stock** and delete **service records** in bulk
(`stock.actions.ts:22,40,56,71`, `vehicles.actions.ts:73-82`) — destructive privilege with
only a browser `confirm()`.

**Design**

1. Introduce an `Actor` type in `src/lib/auth.ts` (extends existing `SessionUser`):
   `{ id, username, role }` — already the shape returned by `getCurrentUser()`.
2. Change every service signature from `userId: string` → `actor: Actor`
   (mechanical, compiler-guided). Services assert their own permission via two helpers in
   `src/lib/auth.ts`: `assertCan(actor, permission)` / role checks, throwing `AppError(403)`.
3. Define one permission table (single source, reviewed in §10-D1):

   | Capability | USER | ADMIN |
   |---|---|---|
   | View/create/edit service records, timeline | ✅ | ✅ |
   | Delete service record, bulk status change | ❌ (propose) | ✅ |
   | View stock; read pricing (active only) | ✅ | ✅ |
   | Create/edit/adjust stock, delete stock | ❌ (propose) | ✅ |
   | Pricing mutations, invoices (all), finance/expenses, users, settings | ❌ | ✅ |

   *Fallback if owner wants mechanics to keep stock edits:* keep `USER` adjustments but
   require a reason note + audit (already supported by `StockMovement.note`) — decision D1.
4. Actions/pages keep their guards (defense in depth, fail fast with redirect/401), but the
   **service check is authoritative**. Add a `middleware.ts` **only** as a coarse gate
   (session-cookie presence → redirect `/login` for dashboard/API except public routes);
   fine-grained checks stay in services. Middleware must not hit the DB per request beyond
   cookie presence (edge-safe), to avoid turning every request into a DB round-trip.
5. Wrap `getCurrentUser()` in React `cache()` so layout+page+action no longer triple-query
   the session per request.

**Files:** `src/lib/auth.ts`, `src/services/*.ts` (signatures), `src/lib/actions/*.ts`
(pass `actor`), `src/app/(dashboard)/layout.tsx` + pages (pass `actor` where they call
services directly), new `src/middleware.ts` (optional per step 4).

**Tests:** unit-test permission assertions per service (pure, with fake actors);
integration-test (Phase 9 harness) that a `USER` actor calling service-layer delete/adjust
gets 403 even if the action guard were bypassed.

**Acceptance:** permission table enforced in services; UI hides/disables actions the actor
cannot perform (Phase 8 consumes the same table via props); no service accepts a bare
`userId` anymore (`grep` proof).

---

## 5. Phase 2 — Error taxonomy & safe error surface (fixes S2, S8 partially)

**Root cause:** `AppError(message, status)` exists (`src/lib/errors.ts:1-15`) but actions
discard the status and `getErrorMessage` returns *any* `Error.message` verbatim — Prisma
P2002/P2025/FK errors and connection errors go straight to the browser.

**Design**

1. `src/lib/errors.ts` becomes the single mapper:
   - `AppError` statuses: 400 validation, 401 unauthenticated, 403 forbidden, 404 not found,
     409 conflict (insufficient stock, illegal transition, duplicate), 429 rate-limited.
   - `mapPrismaError(err)` → safe `AppError` with shop-friendly messages
     (P2002 → “already exists”, P2025 → “not found”, P2003 FK → “linked record…” — never raw).
   - `toActionResult(err)` → `{ ok:false, error, code }` where `code` is a stable string
     enum the UI can switch on; unknown errors → generic message + server-side log.
2. Every action catches through this mapper and **logs** the original error server-side
   (structured `console.error` with action name + actor id — no new logging dependency).
3. Services add explicit existence checks and throw domain `AppError`s instead of relying on
   Prisma throws: pricing update/delete (`pricing.service.ts:31,43`), expense delete
   (`finance.service.ts:97`), record delete (`vehicles.service.ts:184`), invoice FK ids
   (`invoice.service.ts:119,136,166`), stock positive-adjust 404 path
   (`stock.service.ts:107-126`).
4. API routes already return generic 500s — route them through the same mapper for
   consistency (login, logout — currently no try/catch at `api/auth/logout/route.ts:5-12`,
   `api/auth/me/route.ts:4-10`; malformed JSON body → 400 not 500).

**Files:** `src/lib/errors.ts`, all `src/lib/actions/*.ts`, `src/app/api/**/route.ts`,
existence-check sites listed above.

**Acceptance:** no raw Prisma/DB message reachable from any action response
(regression tests assert messages for duplicate-plate, missing-record, insufficient-stock);
actions return machine-readable codes; server logs contain the originals.

---

## 6. Phase 3 — Domain lifecycle integrity: stock, invoices, service records (fixes S3)

This is the highest-value phase. Three disconnected lifecycles must be reconnected.

### 6a. Stock integrity

| Bug | Fix |
|---|---|
| Deleting a service record cascades timeline rows **without restoring stock** (`vehicles.service.ts:183-191`, cascade at `schema.prisma:142`) | In one transaction: for each PART timeline entry of the record, restore via the existing atomic core `adjustStockQuantityTx` (`stock.service.ts:93-129`) with `SERVICE_USE` reversal movement + note referencing the deleted record; only then delete the record. Mirror the existing `deleteTimelineEntry` restore logic (`vehicles.service.ts:255-268`) — reuse, don't duplicate. Add a regression test: record with PART entry → delete record → quantity restored, movement rows present. |
| Invoice PART items never deduct stock; `INVOICE_SALE` unused (`invoice.service.ts:112-184`) | On invoice **issue** (DRAFT→ISSUED transition only — not on draft save, so drafts can be edited freely): in the same tx, for each PART item with `stockItemId`, deduct via `adjustStockQuantityTx` type `INVOICE_SALE`. On VOID of an ISSUED invoice: restore. On PAID: no stock change. If stock is insufficient at issue time → 409 with item name; invoice stays DRAFT. Reuse timeline-copy path (`invoices/new/page.tsx:31-37`) unchanged — it already carries `stockItemId`. |
| Deleting a `StockItem` cascades and **erases its whole movement ledger** (`schema.prisma:176`) | Change `onDelete` to `Restrict` for movements (migration); service delete returns 409 “item has movement history — archive instead” if movements exist. Add `archivedAt`/reuse `active`-style flag only if owner wants archiving (decision D2); simplest correct fix: Restrict + clear error message. Timeline/invoice `SetNull` links stay. |
| `updateStockItem` computes delta from a possibly stale read (`stock.service.ts:145-171`); delta=0 writes a zero movement | Compute delta inside the tx from the locked/current row read; skip movement row when delta = 0; price/name-only edits write no movement. |
| `StockMovement.createdById` is a bare string, no FK (`schema.prisma:183`) | Add proper relation to `User` (`onDelete: SetNull`) in the same migration; backfill not needed (nullable today). |

### 6b. Invoice lifecycle

| Bug | Fix |
|---|---|
| `transitionInvoiceStatus` is read-check-then-update outside a tx (`invoice.service.ts:203-229`) — concurrent ISSUED vs VOID both pass | Wrap in tx with conditional update: `updateMany({ where:{ id, status: expectedFrom }, data:{ status: to, …timestamps } })`; affected-row count ≠ 1 → 409 “status changed, refresh”. Same pattern for `deleteDraftInvoice` (`:243-248`) and `updateServiceRecord` (`vehicles.service.ts:141-152`). |
| Drafts uneditable in UI (dead `initial.id` path in `invoice-editor.tsx`, no route passes it) | Add route `src/app/(dashboard)/invoices/[id]/edit/page.tsx` (admin, DRAFT only, else redirect to detail) reusing `InvoiceEditor` with `initial` data; link “Edit draft” from list + detail pages when `status=DRAFT`. `saveInvoiceDraft` already supports update (`invoice.service.ts:125-127`) — include a regression test that editing preserves `invoiceNumber` and re-snapshots are intentional (see below). |
| VOID offered on PAID invoices; VOID terminal but neighborhood rules implicit | Keep PAID→VOID allowed **only** with stock restore (6a) + finance correctness (6c), or restrict VOID to DRAFT/ISSUED (decision D3). Encode the allowed-transition map in one place (`invoice.service.ts:206-211` today) and have UI render only legal next states from the same map (export a client-safe copy). |
| Draft edit re-snapshots shop settings, so letterhead shifts before issue (`invoice.service.ts:134`) | Snapshot at **issue** time, not draft save; drafts display current settings. Move snapshot writes into the ISSUED transition. (If owner prefers draft-time snapshot, document it — decision D4.) |
| Stored line items keep raw qty/price while totals use sanitized values (`invoice.service.ts:116-117` vs `:25-33`) | Persist the sanitized values from `calculateInvoiceTotals` pass; Zod already rejects negatives, this closes the remaining drift (e.g. qty 0). |
| Invoice number year from server-local `getFullYear()` on a UTC-midnight date (`:157`) | Fixed by Phase 4 time module (shop-timezone year). |

### 6c. Service records & finance consistency

| Bug | Fix |
|---|---|
| Service status moves freely (PU→OQ allowed, no transition graph) (`vehicles.service.ts:131-181`) | Define allowed transitions (OQ→IP→DN→PU, plus IP/DN→IP reopen) in one map; enforce in service with 409 on illegal jumps; UI select offers only legal next states. Timeline additions to PU records → 400 (decide DN allowed? — D5). |
| Re-registering a plate overwrites customer/vehicle fields, even with empty strings (`vehicles.service.ts:74-86`) — and mutates the shared Customer for all their vehicles | Only overwrite with non-empty values; never blank out existing data from the create form. Regression test: second registration with blank brand/contact preserves prior values. |
| `createServiceRecord` plate find-then-create races to leaked P2002 (`:68-106`); `createUser` same pattern (`admin.service.ts:18-22`) | Catch P2002 from Phase 2 mapper → re-read winner row and continue (vehicle case) / friendly “username taken” (user case). No retry loops needed. |
| Finance revenue keyed to invoice `date`, not `paidAt` (`finance.service.ts:29-33`); PAID→VOID retroactively erases revenue | Revenue = Σ PAID where `paidAt` in period (decision D6 if owner prefers invoice-date accounting — then document it loudly). Outstanding = Σ ISSUED by `date`. VOID-after-PAID (if kept, D3) writes an explicit adjustment consideration in summary notes/tests. |
| `getFinanceSummary` runs 3 reads with no snapshot (`:27-47`) | Wrap reads in a single `$transaction` (read-only) so KPI cards are mutually consistent. |
| Bulk status silently ignores nonexistent ids (`vehicles.service.ts:170-180`) | Count-check affected rows; return 404/409 listing missing ids (bounded by Phase 7 max-array rule). |
| Timeline entry: PART without `stockItemId` deducts nothing silently; LABOR qty field meaningless; unreachable description fallback (`:223`, `schemas.ts:63`) | Zod refine: PART ⇒ `stockItemId` required; LABOR ⇒ minutes ≥1, quantity forced 1 server-side regardless of client. Remove dead fallback or make description optional-by-design (pick one, test it). |

**Migration (one, in this phase):** `StockMovement.createdById` FK, `StockItem.movements`
`onDelete: Restrict`, DB check constraints (Phase 7 can ride along — see §9 ordering note),
any index additions from §9. Generate via `prisma migrate dev`, review SQL by hand before apply.

**Acceptance:** regression tests green for stock-restore-on-record-delete, invoice-issue
deduction + void restore, conditional-update 409s, plate-reuse non-overwrite; manual QA
script (§12) flows pass.

---

## 7. Phase 4 — Single source of truth for time, money, settings (fixes S4)

**Root cause:** four hardcoded truths disagree — `src/lib/format.ts:1-3` (`id-ID`, IDR,
`Asia/Jakarta`), UTC finance periods (`finance.service.ts:12-22`), server-local invoice year,
UTC-sliced date inputs (`format.ts:35-39` → yesterday before 07:00 WIB) — while
`ShopSettings.timezone/currency/laborCostPerMin/itemMarkupPct` (`schema.prisma:88-91`) are
written by admin UI and read by nothing.

**Design**

1. New `src/lib/shop-time.ts` (single module, no new dependency — `Intl` only):
   - `getShopSettings()` cached per request (React `cache()`) as the config source.
   - `shopYear(date)`, `periodRange(year, month, tz)`, `toDateInputValue(date, tz)`,
     `todayInShop(tz)` — all `Intl.DateTimeFormat` with the shop `timeZone`.
   - `format.ts` currency/locale read currency+tz from settings with today's constants as
     defaults; `formatRupiah(NaN)` throws/logs instead of rendering `Rp0`.
2. Wire consumers: finance `buildPeriodRange` takes tz (keep pure signature
   `buildPeriodRange(year, month, tz)` — existing test updated, not deleted);
   invoice numbering uses `shopYear(invoiceDate)`; expense/invoice date-input defaults use
   `todayInShop`.
3. **Decide the fate of `laborCostPerMin` / `itemMarkupPct`** (decision D7):
   - **Wire them (recommended if shop wants auto-pricing):** server-side only —
     LABOR timeline/invoice line price defaults to `minutes × laborCostPerMin` when client
     sends 0; PART line price defaults to `stock.price × (1 + markup%)` when 0. Explicit
     client price always wins (it's a quote, not a formula). All in services, tested.
   - **Or remove the fields** from schema/settings UI if pricing is always manual.
     Half-wired settings are the bug; either choice closes it.
4. Tax semantics: `tax` is a flat amount today (`invoice.service.ts:32-33`) despite the name.
   Rename UI label to “Tax (flat)” now; percentage tax is a feature decision (D8), not a fix.

**Files:** new `src/lib/shop-time.ts`, `src/lib/format.ts`, `src/services/finance.service.ts`,
`invoice.service.ts`, `vehicles.service.ts` (if D7-wire), `prisma/schema.prisma` (only if D7-remove).

**Acceptance:** default expense/invoice date is correct at 00:00–07:00 WIB in tests with a
fixed clock; finance period boundaries match Jakarta calendar months; no file outside
`shop-time.ts`/`format.ts` hardcodes timezone/locale/currency strings (`grep` proof).

---

## 8. Phase 5 — Audit, rate-limit, and session hygiene (fixes S7, S6-hardening)

### 8a. Audit that cannot silently vanish

- Move `logAudit` **inside** each mutation transaction (helper accepts optional `tx`
  client). Where a service already runs a tx, audit joins it; where it doesn't, Phase 3/6
  work adds txs anyway. *Decision D9:* if owner prefers zero audit-write-failure risk over
  atomicity, use a transactional outbox table drained by a cron route — more machinery;
  recommendation is in-tx audit (audit failure should fail the mutation loudly in an
  internal tool, not lose the record silently).
- Propagate client IP: one `getClientIp(headers)` helper in `src/lib/` used by login **and**
  all actions (actions currently never pass `ip` → `ip=NULL` everywhere except login).
  Document proxy trust: `x-forwarded-for` honored only when `TRUST_PROXY` env is set
  (default: `x-real-ip`/direct peer) — fixes spoofable first-hop today
  (`api/auth/login/route.ts:20-23`).
- Audit gaps closed: PDF download (`api/invoices/[id]/pdf/route.tsx` — no audit today),
  failed authorization attempts (403s with actor + attempted action).

### 8b. Rate limiting that is actually atomic

- Single tx: upsert-and-increment, *then* compare to limit (5/15 min) — closes the
  check-then-record burst hole between `checkLoginRateLimit` and `recordFailedLogin`
  (`src/lib/rate-limit.ts:13-52`).
- Add a global per-IP ceiling (decision D10: e.g. 30 failures/15 min/IP across usernames)
  to stop distributed username spraying; keep per `ip:username` as-is.
- Surface `Retry-After` + remaining in the 429 response; login route consumes them
  (`remaining`/`resetAt` currently computed and ignored).
- Purge job: delete expired `LoginAttempt` rows and expired `Session` rows — piggyback on
  login success path (cheap, opportunistic) + document a cron `DELETE` for the DB host.
  No scheduler dependency added.

### 8c. Auth hardening (no behavior redesign)

| Item | Fix |
|---|---|
| Signature is `SHA256(token.secret)`, not HMAC (`auth.ts:31-44`) | Use `crypto.createHmac('sha256', secret)` + `crypto.timingSafeEqual` (delete hand-rolled compare). Cookie value format unchanged → existing sessions survive (raw token part still DB-checked). |
| Hardcoded dev-secret fallback (`auth.ts:22-28`) | Fail fast in **all** environments when `SESSION_SECRET` missing/<32 chars, except explicit `ALLOW_INSECURE_DEV_SECRET=1` for local dev. Update `.env.example` + README (Phase 0). |
| Unknown-user login skips bcrypt → timing enumeration (`login/route.ts:40`) | Always run `bcrypt.compare` against a precomputed dummy hash for unknown users; keep generic message. |
| Username case mismatch (lookup case-sensitive, rate-limit key lowercased, seeds mixed-case allowed) | Normalize usernames to lowercase at create + login (store canonical). Existing mixed-case accounts: one-time SQL `UPDATE` in migration notes, verify against Neon before applying. |
| bcrypt 72-byte truncation vs 200-char schema (`schemas.ts:6,16`) | Cap password schema at 72 **bytes** (refine with `TextEncoder` length) + UI hint. |
| No session cleanup / no invalidation on password-relevant events | Expired-session purge (8b); when Phase 1 lands, `deleteUser` already cascades sessions (`schema.prisma:66`) — keep, add test. Password reset/change remains out of scope (§11). |
| `/api/health` public DB ping | Keep (deploy checks need it) but return only `{ status }`, no DB details; ensure 503 path leaks nothing (already generic — verify). |

**Files:** `src/lib/auth.ts`, `src/lib/rate-limit.ts`, `src/lib/audit.ts`,
`src/app/api/auth/**/route.ts`, `src/app/api/invoices/[id]/pdf/route.tsx`,
`src/lib/validation/schemas.ts` (password cap), `prisma/schema.prisma` (username
normalization is app-level; no unique-index change needed — usernames already unique,
lowercasing is enforced in service + Zod regex already lowercase-ish, verify regex).

**Acceptance:** audit rows exist for every mutation incl. PDF + 403s, with IP; a burst of
10 parallel bad logins yields ≤5 bcrypt attempts before 429s (integration test);
`grep` shows no `dev-only-insecure-secret` fallback outside the explicit env flag.

---

## 9. Phase 6 — Validation & DB constraint alignment (fixes S8)

Cheap, high-leverage, mostly mechanical. Do alongside Phase 3's migration.

1. **Bounds everywhere Zod is silent today** (`src/lib/validation/schemas.ts`): bulk-id
   arrays `max(100)` (service records + stock delete — `schemas.ts:56`, `stock.actions.ts:69`),
   invoice items `max(200)`, discount `≤ subtotal` refined at service (already clamped —
   keep clamp, add nothing), `itemMarkupPct` max aligned to DB `Decimal(5,2)` (**999.99** —
   today Zod allows 1000, DB rejects: `schemas.ts:117` vs `schema.prisma:91`).
2. **Dates:** replace `z.string().min(1)` (`schemas.ts` expense/invoice dates) with
   `z.string().regex(/^\d{4}-\d{2}-\d{2}$/)` + real-calendar check, or `z.coerce.date()`
   with explicit invalid-date message. Services' `new Date()` NaN checks
   (`invoice.service.ts:98-99`, `finance.service.ts:72-73`) become backstops, Zod is the gate.
3. **`z.coerce.number()` empty-string trap:** empty qty/price/minutes currently coerce to 0
   silently. Add `preprocess` rejecting `""`/whitespace for required numerics, per schema.
4. **DB backstops (same migration as Phase 3):** Postgres `CHECK` constraints —
   `StockItem.quantity >= 0`, prices `>= 0`, `TimelineEntry.minutes > 0 OR NULL`,
   `InvoiceItem.quantity >= 1`, `Invoice` money fields `>= 0`, `Expense.amount > 0`.
   Zod is UX; checks are the guarantee when a future caller bypasses Zod.
5. **Indexes:** `AuditLog(entityType, entityId)`, `StockMovement(refType, refId)`,
   `TimelineEntry(createdAt)` — all queried-by-shape today, unindexed.
6. Surface **all** Zod issues in actions (join messages) instead of `issues[0]` only —
   one-line change per action via Phase 2's result helper.

**Acceptance:** fuzz-ish unit tests per schema (empty strings, oversize arrays, markup 1000,
bad dates like `2026-02-30`); migration SQL reviewed; direct-SQL negative insert fails.

---

## 10. Phase 7 — Performance & unbounded-query elimination (supports S5 backend half)

1. **Pagination contract:** `listServiceRecords/listStockItems/listInvoices/listAuditLogs`
   gain `{ page, pageSize ≤ 100, …filters }` (offset is fine at shop scale; cursor is
   over-engineering — say so in code comment). Return `{ items, total }`.
2. **Wire the already-built filters or remove them:** `listServiceRecords(search, status)`
   (`vehicles.service.ts:8`) exists but no page passes args — either add the search/status
   UI (Phase 8, small) or delete the params. Recommendation: wire search (plate/customer/
   concern) — mechanics need it; status filter optional.
3. **Kill dead code found in study:** `getStockItem` (zero callers — delete, or keep only
   if a detail view is planned in §11), unused `RateLimitResult` fields become used in
   Phase 5 (no longer dead), `INVOICE_SALE` becomes used in Phase 3. Each deletion is its
   own line in the PR description — no silent removals.
4. `getFinanceSummary` list of paid invoices for the period: paginate or cap with
   “showing first N” note (today unbounded — `finance.service.ts:27-47`).

**Acceptance:** page payloads bounded with 10k-row seed data (manual check script §12);
`grep` shows no service list function without a limit.

---

## 11. Phase 8 — Frontend systemic fixes (fixes S5, UI halves of S1–S4)

No redesign. Targeted repairs to shared patterns, component by component.

### 11a. Shared patterns (fix once, apply everywhere)

1. **Busy/error contract:** per-action pending state instead of one shared `busy` —
   destructive/quick buttons (`type=button` in `vehicles-manager.tsx:153,195`,
   `stock-manager.tsx:152-153`, deletes in pricing/finance/admin/service-detail,
   PDF/Print in `invoice-actions.tsx:48-51`) get `disabled={pending}` and are wired to the
   same pending flag as their form. Two unrelated forms (`service-detail-client.tsx`,
   `admin-panel-client.tsx`) stop sharing one `busy`/`error`.
2. **Error placement + announcement:** render the error adjacent to the submitting form
   (today: single banner at top, submit button at bottom of `invoice-editor.tsx:101/219`)
   and add `role="alert"`; success feedback = inline success text (generalize the one
   existing pattern in `admin-panel-client.tsx:109`) since no toast lib will be added.
3. **Stale-state guard:** add `key={record.id}` (or equivalent) to detail/edit/editor
   islands so navigation remounts with fresh `useState` initial values
   (`service-detail-client.tsx:36-39`, `admin-panel-client.tsx:57`,
   `invoice-editor.tsx:36-51`); clear bulk-selection IDs that no longer exist after
   `router.refresh()` (derive selection ∩ current ids at render).
4. **Labels/a11y minimums (cheap, mechanical):** every input/select/checkbox gets a real
   `<label htmlFor>` (pattern already correct in `login-form.tsx:40,51` — copy it);
   `:focus-visible` outline in `globals.css`; tables wrapped in
   `.table-scroll { overflow-x: auto }`; buttons get `aria-label` where text is ambiguous
   (“−1”, “+1”, “Delete”). No layout redesign.
5. **Invalid nesting:** `<Link><button>` (`invoices/page.tsx:14-16`) and `<a><button>`
   (`invoice-actions.tsx:48-50`) → styled anchor/button only, one focus stop each.
6. **Boundaries:** add `loading.tsx`, `error.tsx`, `not-found.tsx` at `(dashboard)` level
   (branded, inside shell where possible) so `notFound()`/DB failures stop showing
   unbranded Next defaults; `force-dynamic` stays (correct for this app).
7. **Logout/login robustness:** `logout-button.tsx:9-11` checks `res.ok`, catches network
   errors, shows error instead of pushing to `/login`; `login-form.tsx` distinguishes
   network vs non-JSON 500 (today both become “Network error”).

### 11b. Per-component fixes

| Component | Fix |
|---|---|
| `vehicles-manager.tsx` | Bulk-status default `DN` → no default / `OQ` (one misclick currently marks all Done); delete button hidden for `USER` per Phase 1 table; search box wired to Phase 7 filter |
| `service-detail-client.tsx` | PART stock select excludes qty-0 items (or labels “(out of stock)” and disables); qty field hidden for LABOR; changing stock after typing description asks nothing — keep current-price-overwrite, but clear stale description when stock changes (decide in PR, test manually) |
| `stock-manager.tsx` | Edit scrolls/focuses the form (today: silent fill at page top); `−1/+1` disabled while pending; server-side role gating from Phase 1 reflected in UI |
| `pricing-manager.tsx` | Add explicit Active toggle; stop forcing `active:true` on every submit (`:53`) |
| `invoice-editor.tsx` | Totals preview uses same sanitized math as server (share `calculateInvoiceTotals` logic client-side — it's pure already); line items keyed by stable id not index (`:143`); qty/price stay string-state until submit (no snap-to-0 mid-typing); route for editing drafts per Phase 3-6b |
| `invoice-actions.tsx` | Print/PDF disabled-while-pending; status buttons rendered from the legal-transition map only |
| `finance-expenses-client.tsx` + `finance/page.tsx` | Expense form date defaults to the *filtered* period's month when a period filter is active (else today-in-shop-tz from Phase 4) so adds don't vanish; month select shows names Jan–Dec; invalid `?month=13` → clamped/redirected with notice; labels on year/month inputs |
| `admin-panel-client.tsx` | Numeric settings fields keep string state, coerce on submit (today `Number()` per keystroke at `:159-160` fights typing “12.”) |
| `(dashboard)/layout.tsx` + `page.tsx` | Nav/card admin-visibility already correct — leave structure; active-link highlighting is a nice-to-have, only if trivial via `usePathname` in a tiny client nav component (else defer to §11) |

**Acceptance:** manual QA script (§12) passes; keyboard-only pass over login → vehicle →
timeline → invoice → PDF; 360px-wide pass with no horizontal page scroll (tables scroll
internally); `grep` shows zero placeholder-only inputs in the touched components.

---

## 12. Phase 9 — Testing & verification infrastructure (proves all of the above)

Today: 10 pure-function tests, zero DB/service/auth/action/UI tests. Fixes without tests
regress silently; this phase builds the harness the earlier phases' tests run on.
(Order note: build the harness *header* of this phase — test DB setup — at the start of
Phase 3, fill coverage per phase; full phase = completion sweep.)

1. **Test database:** ephemeral PostgreSQL per run — `docker compose` service *or* Neon
   branch per CI run (decision D11; docker preferred, no cloud dependency). Vitest global
   setup: `prisma migrate deploy` against `TEST_DATABASE_URL`, truncate between suites.
   Document in README. Refuse to run destructive tests without `TEST_DATABASE_URL` set and
   containing `test` in the name — guard in setup, so dev DB can never be wiped.
2. **Unit (expand existing `business-logic.test.ts`):** schemas (Phase 6 cases), error
   mapper Prisma codes, transition maps, permission table, `shop-time` boundaries
   (fixed-clock tests around midnight/month/year in Asia/Jakarta), sanitized totals.
3. **Integration (services against test DB):** one suite per service covering Phases 1/3/5
   acceptance items — stock restore/deduct, conditional transitions, audit-in-tx, rate-limit
   burst, plate-reuse, last-admin. Seed via factories in `src/services/__tests__/factories.ts`.
4. **Contract (actions):** call actions with fake actors — assert 401/403/404/409 codes and
   safe messages (Phase 2). Keep shallow: services carry the depth.
5. **E2E (Playwright, critical flows only):** login (incl. wrong-password + lockout message),
   create vehicle → add PART timeline (stock decreases) → create invoice from record →
   issue (stock decreases again) → PDF downloads → finance KPIs move → void restores stock.
   ~6 specs, desktop viewport; mobile spot-check manual (Phase 8).
6. **CI wiring:** lint → typecheck → unit/integration (service DB) → build → e2e (nightly
   or on PR to main branches — decide D11). Coverage report uploaded, **no coverage gate**
   until baseline measured; then set a ratchet floor for `src/services` + `src/lib` only.

**Acceptance:** `npm test` runs unit+integration green in CI from clean checkout;
Playwright happy-path suite green; README documents how to run each tier.

---

## 13. Phase 10 — Legacy import completion (only if owner still needs the data)

Current `scripts/import-legacy.ts` imports shop/stock/prices/expenses from a JSON file that
nothing produces, ignores users/vehicles/invoices/timeline, and duplicates expenses on
re-run. Choose one:

- **Option A (finish it):** write the localStorage/SQLite exporter (browser-console snippet
  doc'd in `legacy/IMPORTING.md` + a `tsx` sqlite reader for `legacy/invoices.db`),
  import inside one tx per entity batch, idempotent natural keys
  (expense: date+category+description+amount; vehicle: plate; user: username — never
  overwrite passwords), `--dry-run` report printing counts/skips. Tests against fixture JSON.
- **Option B (abandon it):** delete the script + `import:legacy` npm script, document
  “v2 starts fresh; legacy data archived read-only.” Five minutes, zero risk.

Decision D12. Do not leave the current half-built state.

---

## 14. Sequencing, PR structuring, and effort shape

| Order | Phase | Depends on | Rough size | Ships |
|---|---|---|---|---|
| 0 | Baseline commit + README + CI lint/typecheck/test | — | S | ✅ immediately |
| 1 | Error taxonomy (Phase 2) — *do before domain work; it makes every later PR's failures legible* | 0 | S–M | ✅ |
| 2 | Test DB harness skeleton (Phase 9.1) | 0 | S | ✅ (infra only) |
| 3 | Lifecycle integrity (Phase 3) + validation/DB constraints (Phase 6) — one migration, regression tests first per bug | 1, 2 | L | ✅ after Neon backup |
| 4 | Authorization in services (Phase 1) + audit/rate-limit/auth hardening (Phase 5) | 1 | M | ✅ |
| 5 | Time/settings truth (Phase 4) | 1 | S–M | ✅ |
| 6 | Pagination + dead-code sweep (Phase 7) | 3 | S | ✅ |
| 7 | Frontend systemic (Phase 8) | 1, 3, 4, 5 (consumes permission table, transition maps, time helpers) | M | ✅ |
| 8 | Integration/e2e completion + coverage ratchet (Phase 9.2–9.6) | 3–7 | M | ✅ |
| 9 | Legacy import decision execution (Phase 10) | 0 | S (B) or M (A) | ✅ |

Rules per PR: one phase (or sub-step) per PR; regression test included for every bug fixed;
`lint + typecheck + test` green before merge; migrations reviewed as SQL, applied to a Neon
branch first; no PR mixes behavior change with refactor-only dead-code removal (separate
commits so `git revert` is surgical).

**Estimated total:** this is days-to-a-couple-of-weeks of focused work for one developer,
dominated by Phase 3 tests. The plan deliberately front-loads the irreversible-risk items
(data loss, stock/money correctness) and defers polish (active-nav, coverage gates).

---

## 15. Verification checklist (run at every phase gate)

```bash
npm test                      # unit + integration (test DB)
npm run typecheck             # tsc --noEmit
npm run lint                  # eslint
npm run build                 # prisma generate && next build
```

Manual QA script (happy path + the specific regressions):

1. Login as admin; login as USER; USER sees no Invoices/Finance/Admin; USER attempts stock
   delete URL/action directly → 403.
2. Create vehicle (new plate) → add PART timeline entry qty 2 → stock −2 shown immediately.
3. Edit record status through legal path only; attempt PU→OQ → 409 message.
4. Create invoice from record → issue → stock deducted (INVOICE_SALE movement) → PDF opens
   with correct snapshot → mark PAID → finance revenue appears in *paid* month.
5. Void the issued invoice → stock restored; finance revenue gone.
6. Delete a service record with a PART entry → stock restored (Phase 3 regression).
7. Re-register same plate with blank brand → brand preserved.
8. 6 wrong logins → 5th/6th returns lockout with retry hint; audit shows attempts with IP.
9. Draft invoice: save with wrong total → edit draft → fix → issue. (Was impossible.)
10. At “early morning” (test clock) expense date defaults to Jakarta today, not yesterday.
11. Mobile 360px: vehicles/stock tables scroll horizontally inside the card, no page overflow.
12. Duplicate username create → friendly message, no stack/Prisma text; kill DB mid-request
    (dev) → generic error shown, details only in server log.

---

## 16. Risks & rollback

| Risk | Mitigation |
|---|---|
| Migration mistakes on real Neon data (username lowercasing, `onDelete: Restrict` surprise) | Phase 0 backup + Neon branch test; dry-run queries documented in migration PR; apply in maintenance window |
| Auth signature change locks everyone out | Cookie *format* unchanged (HMAC over same raw token); DB token-hash lookup remains the real check — worst case users re-login once. Test with a pre-change cookie fixture |
| Permission tightening breaks mechanic workflow (Phase 1) | Decision D1 *before* Phase 4; UI changes ship in same release; audit trail shows who did what during transition |
| Stock-on-issue changes counts vs. historical expectation | Pre-release report: list PART invoice items already issued (`INVOICE_SALE` never recorded) so owner can reconcile manually once — script in Phase 3 PR, run by owner |
| Scope creep into redesign/features | Non-goals (§2); Phase 8 limited to listed repairs; new ideas go to §17 follow-ups |

Rollback per PR is `git revert` (migrations: Prisma `migrate resolve` + restore from Phase 0
backup if data-shape changed — hence one migration in Phase 3, reviewed, backed-up).

---

## 17. Decisions required from owner (no phase starts past its decision gate)

| # | Decision | Recommendation |
|---|---|---|
| D1 | May USER (mechanic) roles delete records/stock or adjust quantities? | No — admin-only destructive ops; USER keeps create/edit/timeline. Alternative: USER adjustments allowed with mandatory note |
| D2 | Stock items become undeletable-by-history — archive flag wanted? | Restrict-delete now; add archive only if shop actually retires items |
| D3 | VOID allowed from PAID? | Disallow PAID→VOID (use credit-note/refund process — out of scope); VOID from DRAFT/ISSUED with stock restore |
| D4 | Invoice snapshot at draft-save or at issue? | At issue |
| D5 | Timeline entries on DN/PU records allowed? | DN: no (reopen first); PU: no |
| D6 | Finance revenue recognized at `paidAt` or invoice `date`? | `paidAt` (cash-basis truth); outstanding stays invoice-date based |
| D7 | Wire `laborCostPerMin`/`itemMarkupPct` into pricing or remove fields? | Wire as *defaults when price=0* (keeps manual quotes authoritative) |
| D8 | Tax: flat amount (today) or percentage? | Keep flat now, label it honestly; percentage later as feature |
| D9 | Audit inside tx (fail mutation if audit fails) vs outbox? | Inside tx — simpler, appropriate for internal tool |
| D10 | Global per-IP login failure ceiling value? | 30 / 15 min / IP |
| D11 | Test DB: local Docker Postgres vs Neon branch per CI run? E2E on every PR or nightly? | Docker locally + CI service container; e2e nightly + pre-release |
| D12 | Finish legacy import (Option A) or abandon (Option B)? | B unless the old SQLite/localStorage data is still needed |

---

## 18. Follow-ups explicitly *not* in this plan (record, don't implement)

Password change/reset flow · user disable (vs delete) · customer merge UI · search on
stock/invoices lists · invoice email sending · percentage tax · credit notes · soft-delete/
trash for records · dark mode · Tailwind migration · multi-shop/multi-branch support ·
inventory reorder alerts · recurring expenses. Each deserves its own plan if wanted.

---

*End of plan. No code was changed in producing this document.*
