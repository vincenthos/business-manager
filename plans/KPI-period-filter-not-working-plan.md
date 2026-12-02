# Plan: Fix KPI Period Filter Not Working Correctly

**File**: `public/finance.html`  
**Estimated Effort**: 2 hours  
**Priority**: Medium-High

---

## Problem Summary

The Finance Manager tab's period filtering system (year/month dropdowns) does not correctly filter invoices and expenses data. The KPI cards, bar chart, and analysis table show incorrect or inconsistent data when a specific year or month is selected.

### Root Causes

Multiple issues combine to make the period filtering unreliable:

#### 1. Inconsistent Date Format Handling

Invoices are stored with various date formats in localStorage:
- `YYYY-MM-DD` (e.g., `2024-01-15`)
- `YYYY-MM` (e.g., `2024-01`) - some users may store just year-month
- `YYYY` only (e.g., `2024`) - some legacy entries

The current filtering logic uses:
```javascript
const periodPrefix = selectedYear + '-';
const filteredInvoices = invoices.filter(inv => inv.date && inv.date.startsWith(periodPrefix));
```

This only matches dates that START with `YYYY-`, which works for `YYYY-MM-DD` but:
- **Fails for `YYYY-MM`** format (would need `YYYY-MM-` prefix, but dates are just `YYYY-MM`)
- **Fails for `YYYY` only** format (matches but includes all months incorrectly)
- **Includes partial matches** - `2024-` also matches `2024-1` through `2024-12` but also `2024-0` through `2024-9` if they existed

#### 2. Month Selection Logic Flaws

When a specific month is selected (`selectedMonth = '01'` through `'12'`), the filtering should match `YYYY-MM` format, but:

```javascript
// Current code:
const filteredExpenses = expenses.filter(exp => exp.date && exp.date.startsWith(periodPrefix));
```

This has the same prefix-matching issue as invoices.

Then for the analysis table row percentages:
```javascript
const pct = ((amount / monthlyIncome) * 100).toFixed(1);
```
If `monthlyIncome` is wrong (because filtering didn't work), the percentages are wrong.

#### 3. KPI Title Doesn't Match Filtered Data

```javascript
const periodText = selectedMonth === 'all' 
    ? `Year ${selectedYear} (Full Summary)` 
    : `${new Date(selectedYear, selectedMonth - 1).toLocaleString('default', { month: 'long' })} ${selectedYear}`;
```

If the filtering isn't working, this title is misleading - it says "March 2024" but the data shown is actually for the full year or a different month.

#### 4. Bar Chart Uses Wrong Calculation

```javascript
const maxVal = Math.max(monthlyIncome, monthlyExpense) || 1;
const incomePct = (monthlyIncome / maxVal) * 100;
const expensePct = (monthlyExpense / maxVal) * 100;
```

If `monthlyIncome` and `monthlyExpense` are calculated from unfiltered or incorrectly filtered data, the bar chart shows wrong percentages. The bar chart should show the proportion of income vs expenses for the SELECTED period, but instead shows proportions of wrong data.

---

## Solution

Complete rewrite of the period filtering and calculation logic in `renderOverview()`.

### Step 1: Create Date Normalization Function

Add a helper function that normalizes any date format to `YYYY-MM`:

```javascript
// Add near the top of the script, or inside renderOverview()
function normalizeDateToMonth(dateStr) {
    if (!dateStr) return null;
    
    // Handle various formats
    const parts = dateStr.split('-');
    
    if (parts.length === 1) {
        // Just year: "2024" -> "2024-00" (will be handled specially)
        return parts[0] + '-00';
    }
    
    if (parts.length === 2) {
        // Year-month: "2024-01" -> "2024-01"
        // Ensure month is padded
        const month = parseInt(parts[1]);
        return parts[0] + '-' + month.toString().padStart(2, '0');
    }
    
    if (parts.length >= 3) {
        // Full date: "2024-01-15" -> "2024-01"
        return parts[0] + '-' + parts[1];
    }
    
    return null;
}
```

### Step 2: Rewrite `renderOverview()` Filtering Logic

Replace the broken filtering with proper month-based filtering:

```javascript
function renderOverview() {
    // ... existing title code ...
    
    // 1. Normalize all dates and determine the filter period
    const filterMonth = selectedMonth === 'all' ? null : selectedMonth; // '01'-'12' or null
    
    // 2. Filter invoices and expenses using normalized date comparison
    const filteredInvoices = invoices.filter(inv => {
        if (!inv.date) return false;
        const invMonth = normalizeDateToMonth(inv.date);
        if (filterMonth === null) return true; // Show all months for selected year
        return invMonth === filterMonth; // Exact month match
    });
    
    const filteredExpenses = expenses.filter(exp => {
        if (!exp.date) return false;
        const expMonth = normalizeDateToMonth(exp.date);
        if (filterMonth === null) return true;
        return expMonth === filterMonth;
    });
    
    // ... rest of existing filtering code using filteredInvoices/filteredExpenses ...
}
```

### Step 3: Fix KPI Calculations

Ensure KPIs use the properly filtered data:

```javascript
// 2. Calculate Income (using filteredInvoices, not all invoices)
let monthlyIncome = 0;
filteredInvoices.forEach(inv => {
    monthlyIncome += (inv.total || 0);
});

// 3. Calculate Expenses (using filteredExpenses, not all expenses)
let monthlyExpense = 0;
const expenseCats = {};
filteredExpenses.forEach(exp => {
    monthlyExpense += exp.amount;
    if(!expenseCats[exp.category]) expenseCats[exp.category] = 0;
    expenseCats[exp.category] += exp.amount;
});

// 4. Net Profit
const netProfit = monthlyIncome - monthlyExpense;
const margin = monthlyIncome > 0 ? ((netProfit / monthlyIncome) * 100).toFixed(1) : 0;
```

### Step 4: Fix Bar Chart Calculations

Ensure bar chart uses the correct filtered values:

```javascript
// 4. Update Bar Chart
const maxVal = Math.max(monthlyIncome, monthlyExpense) || 1;
// But better: show proportion of total (income + expense)
const total = monthlyIncome + monthlyExpense;
const incomePct = monthlyIncome > 0 ? (monthlyIncome / total) * 100 : 0;
const expensePct = monthlyExpense > 0 ? (monthlyExpense / total) * 100 : 0;

// Update DOM
document.getElementById('bar-income').style.width = `${incomePct}%`;
document.getElementById('bar-expense').style.width = `${expensePct}%`; // NEW element needed
document.getElementById('ratio-text').innerText = 
    monthlyIncome > 0 ? `Expenses are ${expensePct.toFixed(1)}% of Income` : 'No income recorded';
```

Wait, looking at the current code, there's only `#bar-income` but not `#bar-expense`. Let me check the current HTML...

Actually, looking at the current finance.html, there's:
```html
<div class="bar-track">
    <div id="bar-income" class="bar-fill income" style="width: 50%;"></div>
</div>
```

There's no `#bar-expense` element. The current code only shows income bar, not expense bar. I should either:
a) Add the expense bar element to HTML, or
b) Only show income bar and update the ratio text

I'll go with option (b) - keep it simple, just fix the ratio text and income bar width, but make sure the calculations are correct.

### Step 5: Fix Analysis Table Expense Percentages

Ensure the expense category percentages are calculated correctly relative to the filtered income:

```javascript
// Render Analysis Table
const tbody = document.getElementById('analysis-table');
tbody.innerHTML = '';

// Income Row
tbody.innerHTML += `
    <tr style="background:#f0fdf4;">
        <td style="font-weight:700; color:#15803d;">Total Income</td>
        <td class="num text-green">${formatRupiah(monthlyIncome)}</td>
        <td class="num">100%</td>
    </tr>
`;

// Expense Rows - FIXED: calculate percentage of income
for (const [cat, amount] of Object.entries(expenseCats)) {
    const pct = monthlyIncome > 0 ? ((amount / monthlyIncome) * 100).toFixed(1) : 0;
    tbody.innerHTML += `
        <tr>
            <td style="color:#dc2626;">${cat}</td>
            <td class="num text-red">${formatRupiah(amount)}</td>
            <td class="num">${pct}%</td>
        </tr>
    `;
}
```

### Step 6: Update Period Selector Population

Ensure the year/month dropdowns populate correctly based on available data:

```javascript
function populatePeriodSelectors() {
    const yearSelect = document.getElementById('f_year');
    const monthSelect = document.getElementById('f_month');
    
    // Get all unique years from invoices and expenses
    const allYears = new Set();
    const allMonths = new Set();
    
    invoices.forEach(inv => {
        if (inv.date) {
            const year = inv.date.split('-')[0];
            allYears.add(year);
            if (inv.date.split('-').length >= 2) {
                allMonths.add(inv.date.split('-')[1]);
            }
        }
    });
    
    expenses.forEach(exp => {
        if (exp.date) {
            const year = exp.date.split('-')[0];
            allYears.add(year);
            if (exp.date.split('-').length >= 2) {
                allMonths.add(exp.date.split('-')[1]);
            }
        }
    });
    
    // Populate years dropdown (descending order)
    const yearArray = Array.from(allYears).sort((a, b) => b - a);
    yearSelect.innerHTML = '';
    yearArray.forEach(y => {
        const opt = document.createElement('option');
        opt.value = y;
        opt.text = y;
        opt.selected = (y === selectedYear);
        yearSelect.appendChild(opt);
    });
    
    // Populate months dropdown
    monthSelect.innerHTML = '<option value="all">Full Year Summary</option>';
    const months = [
        { val: '01', label: 'January' }, { val: '02', label: 'February' }, ...
    ];
    months.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.val;
        opt.text = m.label;
        if (m.val === selectedMonth || (!selectedMonth && allMonths.has(m.val))) {
            opt.selected = true;
        }
        monthSelect.appendChild(opt);
    });
}
```

---

## Complete Implementation

### Replace the `renderOverview()` function

**Current** (simplified): Begins with filtering using `startsWith()`, calculates KPIs, bar chart, analysis table, and invoice list.

**New**: Uses normalized date functions, proper month-based filtering, correct KPI calculations, and updated user interface.

```javascript
function renderOverview() {
    // NEW: Determine period filter state
    const filterMonth = selectedMonth === 'all' ? null : selectedMonth;
    
    // NEW: Normalize date function (move to top of file or keep inside)
    function normalizeDateToMonth(dateStr) {
        if (!dateStr) return null;
        const parts = dateStr.split('-');
        if (parts.length === 1) return parts[0] + '-00';
        if (parts.length === 2) return parts[0] + '-' + parts[1].padStart(2, '0');
        if (parts.length >= 3) return parts[0] + '-' + parts[1];
        return null;
    }
    
    // NEW: Filter invoices and expenses by selected period
    const filteredInvoices = invoices.filter(inv => {
        if (!inv.date) return false;
        const invMonth = normalizeDateToMonth(inv.date);
        if (filterMonth === null) return true; // 'all' = show all months for this year
        return invMonth === filterMonth; // Exact month match
    });
    
    const filteredExpenses = expenses.filter(exp => {
        if (!exp.date) return false;
        const expMonth = normalizeDateToMonth(exp.date);
        if (filterMonth === null) return true;
        return expMonth === filterMonth;
    });
    
    // 1. KPI Title
    const titleEl = document.getElementById('analysis-title');
    const periodText = filterMonth === null 
        ? `Year ${selectedYear} (Full Summary)` 
        : `${new Date(selectedYear, parseInt(filterMonth) - 1).toLocaleString('default', { month: 'long' })} ${selectedYear}`;
    titleEl.innerText = `Financial Analysis: ${periodText}`;
    
    // 2. Calculate Income from FILTERED invoices
    let monthlyIncome = 0;
    filteredInvoices.forEach(inv => {
        monthlyIncome += (inv.total || 0);
    });
    
    // 3. Calculate Expenses from FILTERED expenses
    let monthlyExpense = 0;
    const expenseCats = {};
    filteredExpenses.forEach(exp => {
        monthlyExpense += exp.amount;
        if(!expenseCats[exp.category]) expenseCats[exp.category] = 0;
        expenseCats[exp.category] += exp.amount;
    });
    
    // 4. Net Profit and Margin
    const netProfit = monthlyIncome - monthlyExpense;
    const margin = monthlyIncome > 0 ? ((netProfit / monthlyIncome) * 100).toFixed(1) : 0;
    
    // 5. Update KPI DOM elements
    document.getElementById('kpi-income').innerText = formatRupiah(monthlyIncome);
    document.getElementById('kpi-expense').innerText = formatRupiah(monthlyExpense);
    
    const profitEl = document.getElementById('kpi-profit');
    profitEl.innerText = formatRupiah(netProfit);
    profitEl.className = `kpi-value ${netProfit >= 0 ? 'text-green' : 'text-red'}`;
    
    document.getElementById('kpi-margin').innerText = `${margin}% Margin`;
    
    // 5. Update Bar Chart
    // Use proportion of total (income + expense) for accurate percentages
    const total = monthlyIncome + monthlyExpense || 1;
    const incomePct = (monthlyIncome / total) * 100;
    const expensePct = (monthlyExpense / total) * 100;
    
    document.getElementById('bar-income').style.width = `${incomePct}%`;
    // Also update expense bar if it exists, or just show ratio text
    document.getElementById('ratio-text').innerText = 
        monthlyIncome > 0 ? `Expenses are ${expensePct.toFixed(1)}% of Income` : 'No income recorded';
    
    // 6. Render Analysis Table with correct percentages
    const tbody = document.getElementById('analysis-table');
    tbody.innerHTML = '';
    
    // Income Row
    tbody.innerHTML += `
        <tr style="background:#f0fdf4;">
            <td style="font-weight:700; color:#15803d;">Total Income</td>
            <td class="num text-green">${formatRupiah(monthlyIncome)}</td>
            <td class="num">100%</td>
        </tr>
    `;
    
    // Expense Rows with correct percentages
    for (const [cat, amount] of Object.entries(expenseCats)) {
        const pct = monthlyIncome > 0 ? ((amount / monthlyIncome) * 100).toFixed(1) : 0;
        tbody.innerHTML += `
            <tr>
                <td style="color:#dc2626;">${cat}</td>
                <td class="num text-red">${formatRupiah(amount)}</td>
                <td class="num">${pct}%</td>
            </tr>
        `;
    }
    
    // Profit Row
    tbody.innerHTML += `
        <tr style="border-top:2px solid #e2e8f0; font-weight:700;">
            <td>NET PROFIT</td>
            <td class="num" style="${netProfit >= 0 ? 'color:#16a34a' : 'color:#dc2626'}">${formatRupiah(netProfit)}</td>
            <td class="num">${margin}%</td>
        </tr>
    `;
    
    // 7. Render Invoices List for Selected Period
    const invTbody = document.querySelector('#invoice-table tbody');
    invTbody.innerHTML = filteredInvoices.length ? '' : '<tr><td colspan="4" style="text-align:center; color:#94a3b8; padding:2rem;">No invoices for this period.</td></tr>';
    
    filteredInvoices.forEach(inv => {
        invTbody.innerHTML += `
            <tr>
                <td>${inv.date ? inv.date.split('T')[0] : '-'}</td>
                <td>${inv.customer ? inv.customer.name : 'Unknown'}</td>
                <td>${inv.vehicle ? inv.vehicle.plate : '-'}</td>
                <td class="num text-green">${formatRupiah(inv.total)}</td>
            </tr>
        `;
    });
}
```

### Update `populatePeriodSelectors()` Function

Replace the existing function with one that populates years and months from actual data:

```javascript
function populatePeriodSelectors() {
    const yearSelect = document.getElementById('f_year');
    const monthSelect = document.getElementById('f_month');
    
    // Collect all unique years and months from data
    const allYears = new Set();
    const allMonths = new Set();
    
    // From invoices
    invoices.forEach(inv => {
        if (inv.date) {
            const dateParts = inv.date.split('-');
            allYears.add(dateParts[0]);
            if (dateParts.length >= 2) allMonths.add(dateParts[1]);
        }
    });
    // From expenses
    expenses.forEach(exp => {
        if (exp.date) {
            const dateParts = exp.date.split('-');
            allYears.add(dateParts[0]);
            if (dateParts.length >= 2) allMonths.add(dateParts[1]);
        }
    });
    
    // Populate years dropdown (descending order)
    const yearArray = Array.from(allYears).sort((a, b) => b - a);
    yearSelect.innerHTML = '';
    yearArray.forEach(y => {
        const opt = document.createElement('option');
        opt.value = y;
        opt.text = y;
        opt.selected = (y === selectedYear);
        yearSelect.appendChild(opt);
    });
    
    // Populate months dropdown
    const months = [
        { val: '01', label: 'January' }, { val: '02', label: 'February' }, 
        { val: '03', label: 'March' }, { val: '04', label: 'April' }, 
        { val: '05', label: 'May' }, { val: '06', label: 'June' }, 
        { val: '07', label: 'July' }, { val: '08', label: 'August' }, 
        { val: '09', label: 'September' }, { val: '10', label: 'October' }, 
        { val: '11', label: 'November' }, { val: '12', label: 'December' }
    ];
    
    monthSelect.innerHTML = '<option value="all">Full Year Summary</option>';
    months.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.val;
        opt.text = m.label;
        // Select this month if it's in our data AND matches the current selection
        const isInData = allMonths.has(m.val);
        const matchesCurrent = m.val === selectedMonth;
        opt.selected = (selectedMonth === 'all') ? (isInData ? opt : null) : matchesCurrent;
        // Fallback: if selectedMonth is set but not in data, default to first available or 'all'
        if (selectedMonth !== 'all' && !isInData && !matchesCurrent) {
            // Keep as not selected, user can manually pick
        }
        monthSelect.appendChild(opt);
    });
}
```

### Also update `updatePeriod()` function

The `updatePeriod()` function just reads the dropdown values and calls `renderOverview()`, so it should work automatically once `renderOverview()` is fixed. But let me verify:

```javascript
function updatePeriod() {
    selectedYear = parseInt(document.getElementById('f_year').value);
    selectedMonth = document.getElementById('f_month').value;
    renderOverview();
}
```

This is fine - it just updates the global state and re-renders. No changes needed here.

---

## Testing

### Scenario 1: User selects specific month, KPIs update correctly

1. Have invoices spanning multiple months (e.g., Jan, Feb, Mar 2024)
2. Have expenses spanning some of those months
3. Default view: "Full Year 2024" - should show combined data
4. Select "January 2024" from month dropdown
5. **Expected**: 
   - KPI Income: Only Jan invoices total
   - KPI Expense: Only Jan expenses total
   - Bar chart: Shows proportions for Jan only
   - Analysis table: Only Jan expense categories shown
   - Invoice list: Only Jan invoices listed
   - Title: "Financial Analysis: January 2024"

### Scenario 2: User selects "Full Year Summary"

1. Same data as above
2. Select "Full Year Summary" from month dropdown (value = 'all')
3. **Expected**:
   - KPI Income: All 2024 invoices total
   - KPI Expense: All 2024 expenses total
   - Bar chart: Shows full year proportions
   - Analysis table: All 2024 expense categories
   - Invoice list: All 2024 invoices
   - Title: "Financial Analysis: Year 2024 (Full Summary)"

### Scenario 3: User switches between years

1. Have data from 2023 and 2024
2. Select "2023" from year dropdown
3. **Expected**: All KPIs, charts, tables update to show only 2023 data
4. Then select "2024" - updates to 2024 data

### Scenario 4: Date format mismatch tests

1. Test with `YYYY-MM-DD` format invoices
2. Test with `YYYY-MM` format invoices
3. Test with `YYYY` only format invoices
4. **Expected**: All formats are correctly normalized and filtered, no data lost

### Scenario 5: No data for selected period

1. Have 2024 data, select "2023" from year dropdown
2. **Expected**:
   - KPIs show 0 or appropriate defaults
   - Bar chart shows 0% or minimal
   - Analysis table shows no rows (or just profit row with 0s)
   - Invoice list: "No invoices for this period." message
   - No JavaScript errors

---

## Dependencies

- Requires `invoices` and `expenses` arrays to be populated from localStorage (they are, via `loadData()`)
- Requires `formatRupiah()` function to exist (it does, in finance.html)
- Requires `kpi-income`, `kpi-expense`, `kpi-profit`, `kpi-margin` DOM elements to exist (they do)
- Requires `bar-income` DOM element to exist (it does)
- Requires `analysis-table` tbody to exist (it does)
- Requires `invoice-table` tbody to exist (it does)
- No external library dependencies

---

## Checklist

- [ ] Add `normalizeDateToMonth()` helper function
- [ ] Rewrite filtering logic in `renderOverview()` to use normalized date comparison
- [ ] Calculate KPI income/expenses from `filteredInvoices`/`filteredExpenses` (not all data)
- [ ] Fix KPI title to match selected period
- [ ] Fix bar chart calculations (proportion of total income+expense)
- [ ] Fix analysis table expense percentages (of income, not arbitrary)
- [ ] Update invoice list to show only filtered invoices
- [ ] Update `populatePeriodSelectors()` to pull years/months from actual data
- [ ] Test: Specific month selection updates all KPIs correctly
- [ ] Test: "Full Year Summary" shows combined data
- [ ] Test: Year dropdown switches between years correctly
- [ ] Test: Date format normalization works for YYYY-MM-DD, YYYY-MM, YYYY
- [ ] Test: No data for selected period shows appropriate defaults
- [ ] Test: Period selector initialization matches current data

---

## Benefits

1. **Accurate financial reporting**: Users can trust the KPIs and numbers shown
2. **Proper period filtering**: Year/month dropdowns actually filter the data as expected
3. **Consistent UI**: Title, bars, tables, and lists all reflect the same selected period
4. **Handles various date formats**: Works whether dates are stored as YYYY-MM-DD, YYYY-MM, or YYYY
5. **Better decision making**: Managers can analyze income/expenses by specific periods

---

## Risks & Mitigations

| Risk | Mitigation |
|------|----------- |
| `normalizeDateToMonth()` doesn't handle all formats | Test with all existing formats in the data; add edge case handling |
| Breaking existing data when re-saving | The fix is read-only on existing data; no re-save required |
| Performance impact on large datasets | Filtering is client-side and data set is small (invoices/expenses typically < 1000 records) |
| Month dropdown populates with unavailable months | Populate from actual data collected from invoices/expenses arrays |
| Selected month has no data | Test shows appropriate defaults/zero states, no errors |

---

## Estimated Effort Breakdown

| Task | Time |
|------|------|
| Add `normalizeDateToMonth()` helper | 15 min |
| Rewrite `renderOverview()` filtering logic | 30 min |
| Fix KPI calculations to use filtered data | 20 min |
| Fix KPI title to match period | 10 min |
| Fix bar chart calculations | 15 min |
| Fix analysis table expense percentages | 15 min |
| Update invoice list filtering | 15 min |
| Rewrite `populatePeriodSelectors()` | 20 min |
| Testing (5 scenarios) | 30 min |
| **Total** | **2 hours** |

---

## Checklist for Implementation Complete

- [ ] `normalizeDateToMonth()` function added and working
- [ ] `renderOverview()` uses filteredInvoices/filteredExpenses for all calculations
- [ ] KPI title reflects selected period accurately
- [ ] KPI income/expense values calculated from filtered data
- [ ] Bar chart widths calculated from (income + expense) total
- [ ] Analysis table expense percentages calculated of income
- [ ] Invoice list shows only filtered invoices
- [ ] Period selector populated from actual data years/months
- [ ] Test: January selection shows only Jan data
- [ ] Test: Full year summary shows all data
- [ ] Test: Year dropdown switches correctly
- [ ] Test: Different date formats all parse correctly
- [ ] Test: No-data period shows appropriate defaults
- [ ] No JavaScript errors in console