# Plan: Dashboard Sidebar Layout Transformation

**File**: `plans/Dashboard-Sidebar-Layout-Plan.md`  
**Objective**: Transform `menu.html` (dashboard) and all other pages from center card-grid layout to **left sidebar + header + main content area** (like reference image `product-image-1.webp`), using current dark navy/black/grey palette and existing pages.

---

## 📊 1. CURRENT STATE

### menu.html (Dashboard)
- **Layout**: Center card-grid (`.grid-menu`) with 6 cards: Invoice, Vehicle Records, Standard Pricing, Stock Inventory, Finance Manager, Admin Panel
- **Role logic**: `showCardsByRole(role)` hides all cards, shows Pricing to all, shows Invoice/Finance/Admin to admins only
- **Cards hidden by default**: `style="display: none;"` on admin cards
- **Cards shown by JS**: `.style.display = 'flex'` on role-appropriate cards
- **Cards have emoji labels**: replaced with `.card-label` text labels (INVOICE, VEHICLES, PRICING, STOCK, FINANCE, ADMIN)

### Other Pages (finance, stock, invoice, pricing, vehicles, admin, login)
- **Layout**: Center container (`.container`, `max-width: 1200px`), header + content
- **No sidebar**: No left navigation panel
- **Header**: Simple title + back button to menu
- **Back button**: `btn-logout` / `back-btn` variants

### Design System (already applied to all files)
- Colors: `--color-primary: #1e3a5f`, `--color-bg: #f4f6f8`, `--color-surface: #ffffff`, `--color-text: #0f172a`
- Components: `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.input`, `.badge`
- Empty states, loading states, responsive breakpoints already added

---

## 🎯 2. REFERENCE LAYOUT ANALYSIS (product-image-1.webp)

```
┌─────────────────────────────────────────────────────────┐
│  [Logo] Customer Portal          [Hamburger] [Search]   │
├──────────┬──────────────────────────────────────────────┤
│  Sidebar │  Page Title                                  │
│          │  Subtitle                                    │
│  ● Item 1   [Active - dark bg]                          │
│  ● Item 2                                 KPI Cards:     │
│  ● Item 3                                 [Balance $93k] │
│  ● Item 4                                 [Overdue $3.9k]│
│  ● Item 5                                 [Bar Chart]    │
│  ● Item 6                                                   │
│          │  Action Cards / Tables below                  │
│          │                                               │
└──────────┴──────────────────────────────────────────────┘
```

**Key elements to adopt:**
1. Left sidebar navigation (dark navy background, white text, active item highlighted)
2. Header bar (logo left, menu/search right)
3. KPI cards at top of main content
4. Clean white background (`#ffffff`) for main content area
5. Sidebar items with hover states
6. Active state indicator (darker background)

---

## 🎨 3. DESIGN DECISIONS (Confirmed)

| Decision | Value |
|----------|-------|
| **Color palette** | Dark navy `#1e3a5f`, near-black `#0f172a`, light grey `#f4f6f8` |
| **Sidebar background** | Dark navy (`#1e3a5f`) |
| **Sidebar item active** | Darker navy (`#16294a`) |
| **Sidebar item hover** | Slightly lighter navy (`#2a4a6f`) |
| **Main content background** | Light grey (`#f4f6f8`) |
| **Page header background** | White (`#ffffff`) |
| **Logo** | Placeholder text "Business Manager" |
| **Pages** | Invoice, Vehicle Records, Standard Pricing, Stock Inventory, Finance Manager, Admin Panel |
| **Role-based visibility** | Preserved via `showCardsByRole()` (admin-only items hidden for non-admins) |
| **No emojis** | Confirmed — text labels only |

---

## 📋 4. IMPLEMENTATION PHASES

### Phase 1: Design System Updates (CSS)
Add sidebar-specific CSS variables and components to all files:
- `--color-sidebar-bg`: `#1e3a5f`
- `--color-sidebar-active`: `#16294a`
- `--color-sidebar-hover`: `#2a4a6f`
- `--color-sidebar-text`: `#ffffff`
- `--color-sidebar-text-muted`: `#cbd5e1`
- `.sidebar`, `.sidebar-item`, `.sidebar-item.active`, `.sidebar-item:hover`
- `.main-layout`, `.main-content-wrapper`
- `.kpi-card` variants (with colored accents)
- `.page-header`

### Phase 2: menu.html — Dashboard Transformation
- Replace center card-grid with left sidebar + main content
- Add header with logo placeholder
- Add KPI cards section at top of main content
- Keep role-based card visibility (but restructure as sidebar items or keep as cards in main content?)
- **Decision**: Keep cards in main content for quick access, OR move to sidebar items
- **Recommendation**: Keep cards in main content (dashboard feel), add sidebar for navigation between pages

### Phase 3: All Other Pages — Add Sidebar
- finance.html, stock.html, invoice.html, pricing.html, vehicles.html, admin.html
- Add same sidebar structure
- Page title in header instead of back button (or keep back button + sidebar)

### Phase 4: Testing & QA
- Role-based visibility works (admin vs user)
- Responsive on mobile (sidebar collapses/hides)
- No emojis, no double words, no old colors
- All links functional

---

## 📁 5. FILE-BY-FILE CHANGES

### menu.html
- **Header**: Add logo placeholder, hamburger menu, user profile area
- **Body structure**: Add `.sidebar` + `.main-content` wrapper
- **Sidebar**: 6 nav items (Dashboard active, Vehicle Records, Standard Pricing, Stock Inventory, Invoice (admin), Finance (admin), Admin Panel (admin))
- **Main content**: KPI cards row, then quick actions or stats
- **JS**: `showCardsByRole()` updated to show/hide sidebar items instead of cards, OR keep cards as quick actions in main content

### login.html
- Minimal change: add sidebar link to menu, or keep as standalone login page
- **Recommendation**: Keep standalone, add "Dashboard" link if not logged in

### finance.html
- Add sidebar (Dashboard, Vehicle Records, Standard Pricing, Stock, Finance (active), Admin Panel)
- Header title: "Finance Manager"
- Remove back button (sidebar handles navigation)

### stock.html
- Add sidebar (Dashboard, Vehicle Records, Standard Pricing, Stock (active), Finance, Admin Panel)
- Header title: "Stock Inventory"

### invoice.html
- Add sidebar (Dashboard, Vehicle Records, Standard Pricing, Stock, Finance, Invoice (active), Admin Panel)
- Header title: "Create Invoice"

### pricing.html
- Add sidebar (Dashboard, Vehicle Records, Standard Pricing (active), Stock, Finance, Invoice, Admin Panel)
- Header title: "Standard Pricing"

### vehicles.html
- Add sidebar (Dashboard, Vehicle Records (active), Standard Pricing, Stock, Finance, Invoice, Admin Panel)
- Header title: "Vehicle Service Manager"

### admin.html
- Add sidebar (Dashboard, Vehicle Records, Standard Pricing, Stock, Finance, Invoice, Admin Panel (active))
- Header title: "Admin Panel"

---

## 🧩 6. CSS STRUCTURE (to be added)

```css
/* Sidebar */
.sidebar {
    width: 260px;
    background: var(--color-sidebar-bg);
    color: var(--color-sidebar-text);
    height: 100vh;
    position: fixed;
    top: 0;
    left: 0;
    display: flex;
    flex-direction: column;
    z-index: 100;
}

.sidebar-header {
    padding: var(--spacing-lg);
    border-bottom: 1px solid rgba(255,255,255,0.1);
}

.sidebar-logo {
    font-size: 1.25rem;
    font-weight: 700;
    color: #fff;
    letter-spacing: -0.02em;
}

.sidebar-nav {
    flex: 1;
    padding: var(--spacing-md) 0;
    overflow-y: auto;
}

.sidebar-item {
    display: flex;
    align-items: center;
    padding: 0.75rem var(--spacing-md);
    color: var(--color-sidebar-text-muted);
    text-decoration: none;
    font-size: 0.875rem;
    font-weight: 500;
    transition: all 0.2s;
    border-radius: 0;
}

.sidebar-item:hover {
    background: var(--color-sidebar-hover);
    color: #fff;
}

.sidebar-item.active {
    background: var(--color-sidebar-active);
    color: #fff;
    border-left: 3px solid var(--color-primary);
}

/* Main Layout */
.main-layout {
    display: flex;
    height: 100vh;
    overflow: hidden;
}

.main-content-wrapper {
    flex: 1;
    margin-left: 260px;
    overflow-y: auto;
    background: var(--color-bg);
    min-height: 100vh;
}

/* Page Header */
.page-header {
    background: var(--color-surface);
    padding: var(--spacing-md) var(--spacing-lg);
    border-bottom: 1px solid var(--color-border);
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-shrink: 0;
}

.page-title h1 {
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--color-text);
    margin: 0;
}

.page-title span {
    font-size: 0.875rem;
    color: var(--color-text-muted);
}

/* KPI Cards */
.kpi-row {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: var(--spacing-md);
    margin-bottom: var(--spacing-xl);
    padding: 0 var(--spacing-lg);
}

.kpi-card {
    background: var(--color-surface);
    padding: var(--spacing-lg);
    border-radius: var(--radius-lg);
    border: 1px solid var(--color-border);
    box-shadow: var(--shadow-sm);
}

/* Responsive */
@media (max-width: 768px) {
    .sidebar {
        transform: translateX(-100%);
        position: fixed;
        z-index: 200;
    }
    .sidebar.open {
        transform: translateX(0);
    }
    .main-content-wrapper {
        margin-left: 0;
    }
    .mobile-menu-btn {
        display: inline-flex;
    }
}
```

---

## 🧪 7. TESTING CHECKLIST

- [ ] Admin login: all sidebar items visible, correct page active
- [ ] User login: admin items hidden, only Dashboard/Vehicle/Pricing/Stock visible
- [ ] Clicking sidebar item navigates to correct page
- [ ] Page refresh maintains correct sidebar active state (via URL or JS)
- [ ] Mobile: sidebar hidden by default, hamburger menu shows it
- [ ] No emojis anywhere
- [ ] No double words (Login Login, etc.)
- [ ] No old colors (#2563eb, #dc2626, etc.)
- [ ] server.js syntax check passes
- [ ] All HTML files load without console errors

---

## ⏸️ 8. STATUS

**Plan created**: ✅  
**Implementation started**: ❌ (waiting for explicit user go)  
**Estimated effort**: 6-10 hours across all pages

---

**Reply with explicit confirmation to begin implementation.** No code will be modified until you say so.
