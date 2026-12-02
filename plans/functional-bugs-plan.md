# Business Manager - Functional Bug Fix Plan

*Generated from deep dive analysis on 2026-11-30*

---

## Overview

This plan addresses the **functional bugs** identified in the deep dive analysis. These are bugs that cause incorrect behavior, race conditions, data inconsistencies, and user experience issues — but are distinct from the critical security vulnerabilities addressed in the separate `improvement-plans.md`.

The functional bugs stem from:
- Mixed storage (SQLite + localStorage) without proper sync
- Asynchronous operations without proper handling
- UI state not persisting correctly
- Edge cases not covered in validation
- Race conditions in bulk operations

---

## 🔴 CRITICAL FUNCTIONAL BUGS

### 1. Race Conditions in Bulk Status Update
- **Location**: `server.js` lines 263-299 (Bulk Status Update endpoint)
- **Issue**: Uses `forEach` to fire off database async operations without `Promise.all` or proper awaiting
- **Impact**: Bulk status updates may not complete; some records may not be updated; inconsistent state between database and client-side perception
- **Evidence**: Code comments acknowledge the issue: "In production, use Promise.all or async/await. For this specific node level, we just fire them off."
- **Fix**: Implement promise-based bulk update

```javascript
// BEFORE (problematic):
plates.forEach(plate => {
    db.get(..., (err, row) => { ... });
    db.run(..., (err) => { ... });
});

// AFTER (fixed):
await Promise.all(plates.map(plate => {
    return new Promise((resolve, reject) => {
        db.get(`SELECT id FROM vehicles WHERE plate = ? ORDER BY created_at DESC LIMIT 1`, [plate], (err, row) => {
            if (err) return reject(err);
            if (row) {
                db.run(`UPDATE vehicles SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [status, row.id], (err) => {
                    if (err) return reject(err);
                    resolve();
                });
            } else {
                resolve(); // plate not found, skip
            }
        });
    });
}));
```

**Effort**: 2-3 hours  
**Dependencies**: None (pure SQL/Node fix)

---

### 2. Timeline Type Persistency Failure
- **Location**: `vehicles.html` JavaScript, `setTimelineType(type)` function
- **Issue**: Function toggles UI (adds/removes 'active' class, shows/hides forms) but does **not persist** the selected type to localStorage/sessionStorage
- **Impact**: When user closes and reopens the timeline modal, or switches tabs, the timeline type resets to 'labor' default, losing user's preference
- **Evidence**: `currentTimelineType` variable exists in global state but is never read from or written to storage
- **Fix**: Persist type on change, read on initialization

```javascript
// On DOMContentLoaded (add near line 406):
currentTimelineType = localStorage.getItem('timelineType') || 'labor';

// In setTimelineType function (line 520):
function setTimelineType(type) {
    currentTimelineType = type;
    localStorage.setItem('timelineType', type);
    // ... rest of existing UI toggle code
}
```

**Effort**: 30 minutes  
**Dependencies**: None

---

### 3. Stock Deduction / Inventory Sync Failure
- **Location**: `vehicles.html` timeline part deduction (lines 610-636) + `stock.html` server API
- **Issue**: Two separate stock systems that don't sync:
  1. **localStorage stock** in vehicles.html: Deducts parts when logging timeline entries
  2. **Server SQLite stock** in stock.html: Separate inventory managed via `/api/stock` API
- **Problem**: Deducting from localStorage stock does NOT update the server stock via API; the two inventories diverge
- **Impact**: Stock levels become inaccurate; parts show available in one system but not the other; confusing user experience
- **Evidence**: 
  - `loadStockDropdown()` in vehicles.html loads from localStorage only
  - `checkStockAvailability()` checks localStorage stock
  - Server `/api/stock` endpoint exists but is never called after timeline deduction
- **Fix**: Either
  a) **Option A**: Make timeline deduction update BOTH localStorage AND call `/api/stock` POST to sync
  b) **Option B**: Deprecate one system and make the other the single source of truth
  
  **Recommended**: Option A - sync both directions on timeline entry save

```javascript
// In addTimelineEntry() after deducting from localStorage stock:
if (currentTimelineType === 'part') {
    // 1. Already deducting from localStorage (lines 611-622) - keep this
    // 2. NEW: Sync to server
    await fetch('/api/stock', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ id: partId, name, category, quantity: newQuantity, price, description })
    });
}
```

**Effort**: 2-3 hours  
**Dependencies**: Requires API endpoint to accept full stock item update, or design decision on single source of truth

---

### 4. Selection Count Stale After Bulk Operations
- **Location**: `vehicles.html` JavaScript, `bulkUpdateStatus()` and `bulkDelete()`
- **Issue**: After performing bulk operations, `selectedPlates.clear()` is called, but the UI `renderGrid()` is called which re-reads from `localStorage`. If localStorage data has changed (e.g., bulk delete removed records), the selection state may not match the actual records displayed.
- **Impact**: UI shows "X vehicles selected" but after render, no vehicles are selected or selection is wrong; user confusion
- **Evidence**: `updateSelectionCount()` called after `selectedPlates.clear()` - race between clear and render
- **Fix**: Reset selection state after render completes, or don't clear selection until after render confirms

```javascript
// In bulkUpdateStatus() - move selection count update inside render callback:
// Or simply: Don't track selection across bulk operations; reset after

function bulkUpdateStatus(newStatus) {
    if (selectedPlates.size === 0) return showToast("No vehicles selected", "error");
    let count = 0;
    selectedPlates.forEach(plate => {
        const rec = getLatestRecord(plate);
        if (rec) {
            rec.status = newStatus;
            count++;
        }
    });
    saveRecords();  // This saves localStorage
    selectedPlates.clear();
    renderGrid();   // This re-reads from localStorage
    showToast(`Updated ${count} vehicle(s) to ${newStatus}`);
    // Note: selection count will now correctly show 0 since render re-reads from saved localStorage
}
```

**Effort**: 1 hour  
**Dependencies**: None

---

### 5. Inconsistent localStorage Key Naming
- **Location**: Multiple files (`vehicles.html`, `finance.html`, `invoice.html`, `admin.html`)
- **Issue**: Multiple variations of similar keys causing data to not load properly
- **Examples found**:
  - `vehicle_service_db` (vehicles.html) vs implicit storage patterns
  - `stock_db` (stock.html, vehicles.html timeline)
  - `finance_expenses` (finance.html) vs potential `finance_expense` (variant)
  - `invoice_db` vs `invoice_history_db` (finance.html line 379 checks both)
  - `finance_settings` (finance.html)
  - `shop` (invoice.html)
  - `vehicle_timelines` (vehicles.html)
  - `invoice_transfer_data` (sessionStorage, invoice.html)
- **Impact**: Data fails to load when keys don't match between save and load; silent data loss
- **Fix**: Create constants file with all LS keys, use consistently

**Create `js/constants.js`:**
```javascript
export const STORAGE_KEYS = {
    VEHICLE_DB: 'vehicle_service_db',
    STOCK_DB: 'stock_db',
    FINANCE_EXPENSES: 'finance_expenses',
    FINANCE_SETTINGS: 'finance_settings',
    INVOICE_DB: 'invoice_db',
    INVOICE_HISTORY_DB: 'invoice_history_db',
    SHOP: 'shop',
    VEHICLE_TIMELINES: 'vehicle_timelines',
    INVOICE_TRANSFER_DATA: 'invoice_transfer_data',
    // Add new keys here, never modify strings inline
};
```

Then import and use everywhere: `import { STORAGE_KEYS } from './constants.js'` (or use as plain object if no module system).

**Effort**: 1-2 hours  
**Dependencies**: Need to audit all 4 HTML files for all LS key usages

---

## 🟡 HIGH PRIORITY FUNCTIONAL BUGS

### 6. Bulk Delete Race Condition with Selection
- **Location**: `vehicles.html` `bulkDelete()` function (lines 757-766)
- **Issue**: `bulkDelete()` filters records from `records` array and saves to localStorage, then calls `renderGrid()`. But `selectedPlates` is cleared AFTER render. If render takes time or data changes, selection state is lost mid-operation.
- **Impact**: After deleting vehicles, the selection count displays incorrectly; user may think deletion failed or succeeded incorrectly
- **Fix**: Clear selection BEFORE saving, or update state atomically

```javascript
function bulkDelete() {
    if (selectedPlates.size === 0) return showToast("No vehicles selected", "error");
    if(!confirm(`Delete ${selectedPlates.size} vehicle(s) and ALL their history?`)) return;
    
    const platesToDelete = Array.from(selectedPlates);
    
    // Clear selection FIRST
    selectedPlates.clear();
    updateSelectionCount();
    
    // Then filter records
    records = records.filter(r => !platesToDelete.includes(r.plate));
    
    // Save and render
    saveRecords();
    showToast("Vehicles deleted successfully");
    renderGrid();
}
```

**Effort**: 30 minutes  
**Dependencies**: None

---

### 7. Form Edit Loss Without Confirmation
- **Location**: `invoice.html` `newInvoice()` and `clearAll()` functions
- **Issue**: `newInvoice()` warns "All unsaved data will be lost" but `clearAll()` has similar confirmation; however, there's no confirmation for leaving the page, closing browser tab, or navigating away when form is dirty
- **Impact**: Users lose hours of work on invoices without warning; poor UX
- **Fix**: Add `beforeunload` event listener and ensure all navigation has confirmation

```javascript
// Add to invoice.html script initialization:
let formDirty = false;

// Watch form changes
document.querySelectorAll('#service-form input, #service-form textarea, #service-form select').forEach(input => {
    input.addEventListener('change', () => formDirty = true);
});

// Add beforeunload handler
window.addEventListener('beforeunload', (e) => {
    if (formDirty) {
        e.preventDefault();
        e.returnValue = ''; // Chrome requires this for beforeunload
        return '';
    }
});
```

Also add "Don't save" option in `newInvoice()` confirmation.

**Effort**: 1 hour  
**Dependencies**: None

---

### 8. Dashboard Admin Card Visibility Logic
- **Location**: `menu.html` JavaScript, tab-showing logic (lines 158-178)
- **Issue**: Admin cards (Invoice, Finance, Admin Panel) are shown/hidden based on `data.user.role === 'admin'` fetched from `/api/me`
- **Problem**: If user role changes in DB but session isn't refreshed, or if `/api/me` fails, admin gets locked out or regular user sees admin features
- **Impact**: Admins cannot access admin features until they login again; or non-admins see restricted features
- **Fix**: Add error handling and fallback state

```javascript
fetch('/api/me')
    .then(r => {
        if (!r.ok) throw new Error('Not authenticated');
        return r.json();
    })
    .then(data => {
        // ... existing logic
    })
    .catch(e => {
        console.error(e);
        // Show default state - maybe redirect to login?
        document.getElementById('username-display').innerText = 'Please login';
        // Hide all admin-specific cards
        document.querySelectorAll('.card[id][style*="display: none"]').forEach(el => el.style.display = 'none');
    });
```

**Effort**: 1 hour  
**Dependencies**: None

---

### 9. Timeline Feed Not Re-rendering After Stock Change
- **Location**: `vehicles.html` `addTimelineEntry()` function (lines 578-646)
- **Issue**: After deducting part from stock and saving timeline, the function calls `renderTimelineFeed()` which reads from `vehicle_timelines` localStorage. However, the vehicle grid (`renderGrid()`) and status badges may not update to reflect the new status/concern changes that should happen when parts are deducted.
- **Impact**: Timeline shows activity log correctly, but vehicle board doesn't reflect that work was done; status may be stuck at OQ/OP when parts were used
- **Fix**: After timeline entry, also refresh the vehicle grid to reflect any status changes

```javascript
// In addTimelineEntry() after saving timeline:
if (currentTimelineType === 'part') {
    // Already: loadStockDropdown(); // Update dropdowns if stock changed
}

// ADD: Also refresh the vehicle service board to reflect changes
renderGrid(); // This will re-calculate latest records and their statuses
renderTimelineGrid(); // If timeline tab is open
```

**Effort**: 1 hour  
**Dependencies**: None

---

### 10. Invoice PDF Generation Uses Stale Data
- **Location**: `invoice.html` `generatePDFs()` function (lines 628-654)
- **Issue**: PDF generation can generate invoices with empty or stale data if called immediately after page load without user interaction, or if the `invoice_transfer_data` from sessionStorage was consumed but items weren't properly set up
- **Impact**: Users generate blank/incomplete PDFs; confusion about why invoice is empty
- **Fix**: Add validation and user guidance

```javascript
function generatePDFs() {
    if(items.length === 0) return showToast("Please add items before generating PDF", "error");
    
    // NEW: Check that required fields are populated
    const hasCustomer = document.getElementById('c_name').value.trim();
    const hasVehicle = document.getElementById('v_plate').value.trim();
    
    if (!hasCustomer) return showToast("Please enter customer name first", "error");
    if (!hasVehicle) return showToast("Please select or enter vehicle info", "error");
    
    // ... rest of existing code
}
```

**Effort**: 30 minutes  
**Dependencies**: None

---

## 🟢 MEDIUM PRIORITY FUNCTIONAL BUGS

### 11. KPI Period Filter Not Working Correctly
- **Location**: `finance.html` `renderOverview()` function (lines 450-559)
- **Issue**: Period filtering uses `inv.date.startsWith(periodPrefix)` where `periodPrefix = selectedYear + '-'`. But when `selectedMonth = 'all'`, this includes ALL months of that year. When specific month selected, it should match `year-month` format. However, the invoice date format may not be consistent (`YYYY-MM-DD` vs just `YYYY-MM` vs other formats).
- **Impact**: Finance overview shows wrong data for selected period; KPIs don't match user expectations
- **Fix**: Normalize date parsing and filtering logic

```javascript
// In renderOverview(), normalize date filtering:
const filterDate = (dateStr) => {
    if (!dateStr) return false;
    // Handle YYYY-MM-DD, YYYY-MM, or just YYYY
    const parts = dateStr.split('-');
    if (parts.length >= 2) {
        return parts[0] + '-' + parts[1]; // year-month
    }
    return dateStr; // just year
};

// Use in filtering:
const filteredInvoices = invoices.filter(inv => filterDate(inv.date).startsWith(filterDatePeriod));
```

**Effort**: 2 hours  
**Dependencies**: None

---

### 12. Expense Amount Negative in Table
- **Location**: `finance.html` `renderExpensesTable()` function (lines 561-581)
- **Issue**: Expense amounts displayed with `-${formatRupiah(exp.amount)}` (minus sign hardcoded) but amounts are already positive numbers stored. The double negative makes expenses appear as positive values in the table, misleading users.
- **Impact**: Finance KPIs calculate incorrectly; expenses appear as income; profit calculations wrong
- **Fix**: Remove the hardcoded minus sign since amounts are stored positive and category coloring already indicates expense

```javascript
// In renderExpensesTable(), change:
<td class="num text-red">-${formatRupiah(exp.amount)}</td>
// to:
<td class="num text-red">${formatRupiah(exp.amount)}</td>
// And ensure the text-red color already indicates it's an expense via the category coloring in the category column
```

Actually, looking more carefully, the table has both a category column AND an amount column with text-red. The minus sign is redundant and confusing. Remove it.

**Effort**: 30 minutes  
**Dependencies**: None

---

### 13. Bar Chart Ratio Exceeds 100%
- **Location**: `finance.html` `renderOverview()` function (lines 503-509)
- **Issue**: Bar chart uses `incomePct + expensePct` which can exceed 100% if there are no expenses (incomePct = 100%, expensePct = 100% when income = 0). The bar tracks are independent and can overflow.
- **Impact**: Visualization misleading; bars appear longer than possible
- **Fix**: Cap percentages and show proper relationship

```javascript
// In renderOverview():
const maxVal = Math.max(monthlyIncome, monthlyExpense) || 1;
const incomePct = (monthlyIncome / maxVal) * 100;  // This will be 100% if only income
const expensePct = monthlyIncome > 0 ? (monthlyExpense / monthlyIncome) * 100 : 0;  // Relative to income

// Better approach:
const total = monthlyIncome + monthlyExpense;
const incomePct = monthlyIncome > 0 ? (monthlyIncome / total) * 100 : 0;
const expensePct = monthlyExpense > 0 ? (monthlyExpense / total) * 100 : 0;

// And update ratio text:
document.getElementById('ratio-text').innerText = 
    monthlyIncome > 0 ? `Expenses are ${expensePct.toFixed(1)}% of Income` : 'No income recorded';
```

**Effort**: 1 hour  
**Dependencies**: None

---

### 14. Delete User Prevents Self-Deletion But Admin Can Delete All
- **Location**: `server.js` delete user route (lines 192-206) + `admin.html` tab logic (lines 354-364)
- **Issue**: 
  - Self-deletion prevention: `if (id == req.session.user.id)` block works
  - But admin can delete ANY user including the only other admin
  - No confirmation or validation for "are you sure you want to delete the last admin?"
  - In admin.html, deleted users show "Locked" for admin username but no prevention at API level beyond the session check
- **Impact**: Accidental deletion of all admins; lockout scenario where no admin remains
- **Fix**: Add protection against deleting last admin, add confirmation warnings

```javascript
// In server.js delete user route:
app.delete('/api/users/:id', isAdmin, (req, res) => {
    const id = req.params.id;
    
    // Prevent deleting yourself
    if (id == req.session.user.id) {
        return res.status(400).json({ error: "You cannot delete your own account" });
    }
    
    // NEW: Prevent deleting last admin
    db.get(`SELECT role FROM users WHERE id = ?`, [req.session.user.id], (err, row) => {
        if (row && row.role === 'admin') {
            db.get(`SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'`, [], (err, countRow) => {
                if (countRow.cnt <= 1) {
                    return res.status(403).json({ error: "Cannot delete the last admin account" });
                }
            });
        }
    });
    
    // ... proceed with deletion
});
```

**Effort**: 1 hour  
**Dependencies**: None

---

### 15. Invoice Number Not Reset on New Invoice
- **Location**: `invoice.html` `newInvoice()` function (lines 508-520)
- **Issue**: `generateInvoiceNum()` is called which generates `INV-${Date.now().toString().slice(-6)}`, but the readonly `inv_num` input might have old value from previous invoice if not properly cleared
- **Impact**: Invoice number carries over from previous session/invoice; confusing numbering
- **Fix**: Ensure invoice number input is properly reset

```javascript
function newInvoice() {
    if(!confirm("Start a new invoice? All unsaved data will be lost.")) return;
    items = [];
    editingId = null;
    selectedIds.clear();
    cancelEdit();
    document.querySelectorAll('input:not([readonly])').forEach(i => i.value = '');
    document.getElementById('recommendation').value = '';
    document.getElementById('inv_date').value = new Date().toISOString().slice(0,10);
    document.getElementById('inv_num').value = ''; // Clear the invoice number
    generateInvoiceNum(); // Then generate new one
    render();
    showToast("New Invoice Started");
}
```

**Effort**: 30 minutes  
**Dependencies**: None

---

## 🟢 LOW PRIORITY / COSMETIC

### 16. Toast Stacking Without Dismissal
- **Location**: Multiple `.js` files, `showToast()` function
- **Issue**: Toasts accumulate at bottom of screen; no automatic dismissal after first one unless user manually clicks × or they fade out after 3s
- **Impact**: Screen real estate consumed; important messages can be hidden by older toasts
- **Fix**: Implement toast queue with max display count

**Effort**: 1 hour  
**Dependencies**: None

---

### 17. Back Button Browser Navigation Issues
- **Location**: Throughout all pages (users click browser back button)
- **Issue**: No protection against going back to forms with unsaved data, or going back to login page after session expired, or going to stale vehicle data
- **Impact**: Data loss, inconsistent state, confusing user flow
- **Fix**: Add page visibility API listeners or beforeunload handlers where critical

**Effort**: 2-3 hours  
**Dependencies**: None

---

### 18. Mixed Theme Classes in HTML
- **Location**: `menu.html` grid cards have inline `style="display: none"` toggled via JavaScript
- **Issue**: Fragile visibility logic; CSS classes could be more robust; some cards have `style="display: none"` initially, others don't
- **Impact**: If JavaScript fails to load or execute, admin features visible to all users
- **Fix**: Use a CSS class for hiding instead of inline style, or add `noscript` fallback

**Effort**: 30 minutes  
**Dependencies**: None

---

## 📊 FUNCTIONAL BUG FIX ROADMAP

| Priority | Item | Estimated Effort | Related Files | Fix Complexity |
|----------|------|-----------------|---------------|----------------|
| 🔴 1 | Race conditions in bulk status update | 2-3 hours | `server.js` lines 263-299 | Medium (async/await) |
| 🔴 2 | Timeline type persistency failure | 30 minutes | `vehicles.html` | Easy |
| 🔴 3 | Stock deduction / inventory sync failure | 2-3 hours | `vehicles.html` + `stock.html` | High (data architecture) |
| 🔴 4 | Selection count stale after bulk ops | 1 hour | `vehicles.html` | Easy |
| 🟠 5 | Inconsistent localStorage key naming | 1-2 hours | All HTML files | Medium (refactor) |
| 🟠 6 | Bulk delete race condition | 30 minutes | `vehicles.html` | Easy |
| 🟠 7 | Form edit loss without confirmation | 1 hour | `invoice.html` | Easy |
| 🟠 8 | Dashboard admin card visibility | 1 hour | `menu.html` | Easy |
| 🟠 9 | Timeline feed not re-rendering after stock change | 1 hour | `vehicles.html` | Easy |
| 🟡 10 | KPI period filter not working correctly | 2 hours | `finance.html` | Medium |
| 🟡 11 | Expense amount negative display | 30 minutes | `finance.html` | Easy |
| 🟡 12 | Bar chart ratio exceeds 100% | 1 hour | `finance.html` | Easy |
| 🟡 13 | Delete user last-admin protection | 1 hour | `server.js` + `admin.html` | Easy |
| 🟡 14 | Invoice number not reset on new invoice | 30 minutes | `invoice.html` | Easy |
| 🟢 15+ | Lower priority fixes | Varies | Various | Varies |

---

## 🛠️ IMMEDIATE FUNCTIONAL FIX ACTIONS (Next 48 Hours)

1. **Fix race condition in bulk status update** (server.js) - Most critical for data consistency
2. **Fix timeline type persistency** (vehicles.html) - User experience
3. **Create storage key constants** (all files) - Prevent future data loss
4. **Fix bulk delete selection race** (vehicles.html) - Prevent UI/data mismatch
5. **Fix expense amount display** (finance.html) - Correct financial reporting
6. **Fix invoice number reset** (invoice.html) - Correct invoice generation

**Total estimated effort for immediate fixes**: ~8-10 hours

---

*Plan generated from comprehensive functional bug analysis of the Business Manager system. All effort estimates are approximate and based on familiar codebase modifications.*