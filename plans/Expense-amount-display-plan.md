# Plan: Fix Expense Amount Display (Double Negative)

**File**: `public/finance.html`  
**Estimated Effort**: 30 minutes  
**Priority**: Medium

---

## Problem Summary

Expense amounts are displayed with a hardcoded minus sign (`-`) in the expenses table, even though the amounts are already stored as positive numbers. This creates a "double negative" effect where:

- Amount stored in database/localStorage: `50000` (positive)
- Displayed in table: `-Rp 50,000` (with minus sign)
- Visual result: Shows as `Rp 50,000` (the minus sign is ignored by screen, but confusing)
- **Actual problem**: The KPI calculations use `exp.amount` which is positive, but the table display misleads users into thinking expenses are negative values

### Root Cause

In `finance.html`, the `renderExpensesTable()` function (lines 561-581) renders expense amounts with a hardcoded minus sign:

```javascript
<td class="num text-red">-${formatRupiah(exp.amount)}</td>
```

Since `formatRupiah()` returns a string like `Rp 50.000`, the result becomes `-Rp 50.000`. The minus sign is display-only; the actual value used in calculations elsewhere in the code is the positive `exp.amount`.

### Impact

1. **Visual confusion**: Users see a minus sign prefixed to the amount
2. **Misleading table**: Expenses appear as negative numbers in the table even though they're positive values
3. **Calculation consistency**: The same `exp.amount` value is used positively in KPI calculations (correctly) but displayed negatively (confusingly)
4. **User trust**: Users may distrust the numbers if they don't understand the display logic

---

## Solution

Remove the hardcoded minus sign from the expense amount display cell since the amounts are already stored as positive numbers. The category coloring (text-red) already indicates these are expense items, so the minus sign is redundant.

### Modify `renderExpensesTable()` Function

**Current code (lines 576-577):**
```javascript
<td class="num text-red">-${formatRupiah(exp.amount)}</td>
```

**Fixed code:**
```javascript
<td class="num text-red">${formatRupiah(exp.amount)}</td>
```

### Also Verify the Category Coloring is Sufficient

The category column already has visual indicators:
```javascript
<td><span style="background:#f1f5f9; padding:2px 6px; border-radius:4px; font-size:0.75rem; font-weight:600;">${exp.category}</span></td>
```

And the amount column has `text-red` class. The minus sign is unnecessary since:
- Red color (`text-red`) already signals "expense/deduction"
- Category name already identifies what type of expense
- The KPI section already shows net profit correctly using positive amounts

---

## Testing

### Scenario 1: User views expenses table

1. Have some expenses logged in the finance system
2. Navigate to Finance Manager tab, select "Full Year Summary"
3. Observe the expenses table
4. **Expected** (after fix):
   - Expense amounts display as `Rp 50,000` (positive, no minus sign)
   - Category column still shows category name with background styling
   - Amount column has `text-red` class (red text)
   - No minus sign prefix
5. **Expected** (before fix, for comparison):
   - Expense amounts display as `-Rp 50,000` (with minus sign)
   - Visually confusing

### Scenario 2: KPI calculations still correct

1. Have expenses logged
2. Check that KPI "Total Expenses" matches the sum of amounts in the expenses table
3. **Expected**: 
   - Both use `exp.amount` which is positive
   - Display format no longer matters for calculations
   - Both show consistent positive values

### Scenario 3: No expenses logged

1. No expenses in the system
2. Navigate to expenses table
3. **Expected**: 
   - Table shows "No expenses logged." message
   - No rows rendered
   - KPI expense shows Rp 0

---

## Dependencies

- Requires `renderExpensesTable()` function to exist in finance.html (it does, lines 561-581)
- Requires `formatRupiah()` function to exist (it does, line 584-586)
- Requires `exp.amount` to be a positive number (it is, stored as positive in localStorage)
- No external library dependencies

---

## Checklist

- [ ] Remove minus sign from expense amount display in `renderExpensesTable()`
- [ ] Change `-.` to just `.` in the template literal for the amount cell
- [ ] Test: Expenses table shows amounts without minus sign
- [ ] Test: KPI calculations still use positive amounts correctly
- [ ] Test: No expenses case still shows "No expenses logged." message
- [ ] Test: Category coloring (text-red) still visible on amount column

---

## Benefits

1. **Cleaner display**: Expense amounts look consistent with income display
2. **No calculation impact**: KPIs and sums already use positive `exp.amount` values
3. **Reduced confusion**: Users don't see unexpected minus signs
4. **Minimal change**: Single character fix, low risk
5. **Visual consistency**: Amount column now matches the pattern used elsewhere

---

## Estimated Effort Breakdown

| Task | Time |
|------|------|
| Identify the minus sign in `renderExpensesTable()` | 5 min |
| Remove minus sign from template literal | 5 min |
| Test: Expenses display correctly | 10 min |
| Test: KPI calculations unchanged | 10 min |
| **Total** | **30 minutes** |

---

## Checklist for Implementation Complete

- [ ] `renderExpensesTable()` no longer prefixes minus sign to expense amounts
- [ ] Expense amounts display as `Rp XX,XXX` (positive)
- [ ] Category column still has visual styling (background + font-weight)
- [ ] Amount column still has `text-red` class for red text
- [ ] KPI total expense calculation uses `exp.amount` positive values (unchanged)
- [ ] No JavaScript errors
- [ ] Test passes: amounts display without minus sign ✓