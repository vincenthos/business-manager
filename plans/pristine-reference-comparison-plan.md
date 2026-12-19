# Plan: Project vs. Pristine Reference — Feature Comparison & Implementation

**Date:** 2026-12-06
**Current project:** `D:\ENGINEERING\PROJECTS\WEB\business-manager legacy\business-manager`
**Pristine reference:** `D:\ENGINEERING\PROJECTS\WEB\business-manager legacy-pristine\business-manager`

---

## 1. Objective

Compare the current project against the pristine reference copy, identify remaining feature gaps or regressions, and produce a detailed step-by-step implementation plan.

**Constraint (user directive):** The pristine copy is a **reference only** — do not modify it.

---

## 2. Comparison Method

For each HTML page in `public/`, compared the presence of these features between:

- **Current project** (working tree, branch `business-manager-development`)
- **Pristine reference** (path above)

Features checked: sidebar layout, design tokens, print button / PDF generation, save-draft handler, delete handler, new-invoice handler.

---

## 3. Comparison Results

| Page | Sidebar (cur / ref) | Design tokens (cur / ref) | Print / PDF (cur / ref) | Save / Delete / New (cur / ref) |
|---|---|---|---|---|
| menu.html | N / N | Y / N | N / N | N / N |
| finance.html | N / N | Y / N | N / N | N / N |
| invoice.html | N / N | Y / N | Y / Y | Y / Y |
| pricing.html | N / N | Y / N | Y / Y | N / N |
| stock.html | N / N | Y / N | N / N | Y / N |
| vehicles.html | N / N | Y / N | N / N | Y / N |
| admin.html | N / N | Y / N | N / N | N / N |
| invoice_legacy.html | N / N | Y / N | Y / Y | Y / Y |
| login.html | N / N | Y / N | N / N | N / N |

### Key Findings

1. **Design system (major delta):**
   - Current project: design tokens (`--color-primary`, `--color-surface`, `--color-text-muted`, etc.) present in all pages — the dark navy / black / grey redesign is applied.
   - Pristine reference: design tokens absent — original plain styling.
   - **Interpretation:** The redesign is the primary feature delta, and it is intentionally present in the current project.

2. **Sidebar:** absent in both current and pristine → consistent with the revert decision. No action needed.

3. **Print / PDF / save / delete / new buttons:** mostly consistent between current and pristine where expected (e.g., invoice has save/delete/new + print/PDF in both; pricing has print in both).

4. **Mangled labels (fixed during this session, committed):**
   - invoice: `New Start New Invoice` → `New Invoice`; `Export Generate PDFs` → `Generate PDFs`.
   - admin: `Delete Reset Users` → `Reset Users`; `Warning Confirm User Database Reset` → `Confirm User Database Reset`.
   - vehicles: `Board Service Board` → `Service Board`; `Time Workshop Timeline` → `Workshop Timeline`.
   - stock: `Board Stock List` → `Stock List`.

5. **Leftover emoji (fixed during this session, committed):** `server.js` console logs + access-denied message; invoice clear-form button now plain text.

6. **Latest uncommitted change (working tree):** added Print button:
   - `public/invoice.html`: `<button class="btn btn-print" onclick="window.print()">Print</button>` + `.btn-print` styles.
   - `public/invoice_legacy.html`: same.

---

## 4. Desired End State (user-approved decisions)

1. No sidebar layout (simple centered layout).
2. Design tokens retained (colors / tabs / cards) — dark navy, black, grey.
3. No emoji anywhere.
4. No double words / mangled labels.
5. Security & functional fixes intact.
6. Print button present on invoice pages (just added).

---

## 5. Step-by-Step Implementation Plan

### Phase 1 — Comparison & documentation (DONE)
- [x] Survey pristine reference.
- [x] Compare features current vs pristine.
- [x] Write this plan.

### Phase 2 — Apply design (DONE)
- [x] Design tokens in all pages.

### Phase 3 — Sidebar revert (DONE)
- [x] No sidebar markup.

### Phase 4 — Text/emoji/button cleanup (DONE)
- [x] Labels fixed.
- [x] Emoji removed.
- [x] Print button added (uncommitted).

### Phase 5 — QA & commit (PENDING)
- [ ] Final syntax check (`node -c server.js`).
- [ ] Final HTML integrity check.
- [ ] Commit & push print-button change (ONLY IF user confirms).

---

## 6. Outstanding Decisions / Next Actions

1. Confirm whether to **keep** or **revert** the just-added Print button.
2. Proceed to final QA + commit/push (pending user confirmation).
