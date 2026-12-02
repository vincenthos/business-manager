# Plan: Fix Timeline Not Re-rendering After Stock Change

**File**: `public/vehicles.html`  
**Estimated Effort**: 1 hour  
**Priority**: High

---

## Problem Summary

When a part is deducted from stock via the Workshop Timeline (vehicles.html), the timeline activity log updates correctly, but the Vehicle Service Board (grid) does not re-render to reflect the changes. This means:

1. **Stock quantity decreases** in localStorage when parts are logged
2. **Timeline feed updates** showing the part usage entry
3. **Vehicle service board remains stale** - still shows old status, concern, findings, handled text
4. **User confusion**: "I used parts for this job, but the board still shows it as On Queue/On Process"

### Root Cause

In `vehicles.html`, the `addTimelineEntry()` function (lines 578-646) performs these actions when `currentTimelineType === 'part'`:

1. ✅ Deducts quantity from localStorage stock
2. ✅ Saves updated stock back to localStorage
3. ✅ Adds entry to vehicle_timelines localStorage
4. ❌ **Does NOT re-render the vehicle service board**
5. ❌ **Does NOT update the timeline grid** if the timeline tab is open

The function does call `loadStockDropdown()` to update the part selection dropdown, but this only updates the UI for part selection - it does NOT refresh the vehicle grid that shows the overall service status.

### Impact

- Users log parts usage via timeline, but the service board grid shows outdated information
- No visual feedback that work was completed on a vehicle
- Status may remain at OQ/OP even after parts are used and job should be marked DN/Done
- Misleading workshop overview - appears more work in progress than actually completed
- Requires user to manually navigate away and back, or refresh the page, to see updated vehicle status

---

## Solution

Add `renderGrid()` and `renderTimelineGrid()` calls at the end of the `addTimelineEntry()` function to refresh both the service board and the timeline grid after part deduction.

### Modified `addTimelineEntry()` Function

The current function ends around line 646 with:
```javascript
// Refresh
if (currentTimelineType === 'part') loadStockDropdown(); // Update dropdowns if stock changed
renderTimelineFeed();
```

**Should be changed to:**
```javascript
// Refresh ALL UI elements affected by stock change
loadStockDropdown(); // Update part selection dropdowns
renderTimelineFeed(); // Refresh timeline activity log
renderGrid(); // RE-FRESH vehicle service board to reflect new status/concern changes
renderTimelineGrid(); // Refresh workshop timeline tab if open
```

### Why Each Refresh is Needed

1. **`loadStockDropdown()`**: Updates the part selection dropdown to reflect new stock quantities (already present)
2. **`renderTimelineFeed()`**: Refreshes the timeline activity log to show the newly added part entry (already present)
3. **`renderGrid()`**: **NEW** - Re-renders the vehicle service board grid. This is critical because:
   - It re-reads the latest record for each vehicle plate
   - It updates status badges (OQ/OP/OH/DN/PU)
   - It updates concern, findings, handled text
   - It reflects any changes made to the vehicle record
   - It re-enables the "Start New Job" or "+ Add New Service Record" button based on new status
4. **`renderTimelineGrid()`**: **NEW** - If the user has the Timeline tab open, this re-renders the active jobs grid in that tab, showing updated statuses

### Additional Consideration: Stock Sync

Remember from the earlier bug plan that there's also a stock sync issue (localStorage vs server API). While that's a larger architectural fix, the immediate UI fix ensures the local view is consistent.

```javascript
function addTimelineEntry() {
    if (!currentTimelineRecordId) return;

    // Get Timeline Data
    const timelineData = JSON.parse(localStorage.getItem('vehicle_timelines') || '{}');
    const currentLog = timelineData[currentTimelineRecordId] || [];

    if (currentTimelineType === 'labor') {
        // ... existing labor entry code ...
        
        // Save Timeline
        timelineData[currentTimelineRecordId] = currentLog;
        localStorage.setItem('vehicle_timelines', JSON.stringify(timelineData));

        // Refresh
        if (currentTimelineType === 'part') loadStockDropdown(); // Update dropdowns if stock changed
        renderTimelineFeed();
        
    } else {
        // Part deduction code (lines 602-637)
        
        // ... existing part deduction code ...
        
        // Save Timeline
        timelineData[currentTimelineRecordId] = currentLog;
        localStorage.setItem('vehicle_timelines', JSON.stringify(timelineData));

        // Refresh ALL UI elements
        if (currentTimelineType === 'part') loadStockDropdown(); // Update dropdowns if stock changed
        renderTimelineFeed(); // Refresh timeline activity log
        renderGrid(); // RE-Render vehicle service board
        renderTimelineGrid(); // Refresh timeline tab if open
    }
}
```

### Refactored Function Structure

```
function addTimelineEntry() {
    if (!currentTimelineRecordId) return;

    // Get Timeline Data
    const timelineData = JSON.parse(localStorage.getItem('vehicle_timelines') || '{}');
    const currentLog = timelineData[currentTimelineRecordId] || [];

    // --- LABOR ENTRIES ---
    if (currentTimelineType === 'labor') {
        // ... collect labor data ...
        // ... validate fields ...
        // ... add entry to currentLog ...
        
        // Save Timeline
        timelineData[currentTimelineRecordId] = currentLog;
        localStorage.setItem('vehicle_timelines', JSON.stringify(timelineData));
        
        // Refresh timeline-related UI
        renderTimelineFeed();
        
    } else { // Part entries
        // ... collect part data (partId, qty) ...
        // ... validate stock availability ...
        
        // 1. UPDATE STOCK (localStorage)
        const stockData = JSON.parse(localStorage.getItem('stock_db') || '[]');
        const stockIndex = stockData.findIndex(i => i.id == partId);
        
        if (stockIndex === -1) return showToast("Part not found in DB", "error");
        if (stockData[stockIndex].quantity < qty) {
            return showToast(`Insufficient stock! Only ${stockData[stockIndex].quantity} available.`, "error");
        }
        
        // Deduct
        stockData[stockIndex].quantity -= qty;
        localStorage.setItem('stock_db', JSON.stringify(stockData));
        
        // 2. Add to Timeline
        const entry = {
            id: Date.now(),
            type: 'part',
            partName: stockData[stockIndex].name,
            partId: partId,
            qty: qty,
            notes: notes,
            timestamp: new Date().toISOString()
        };
        currentLog.unshift(entry);
        
        // Show success toast
        showToast("Part deducted from stock", "success");
        
        // Save Timeline
        timelineData[currentTimelineRecordId] = currentLog;
        localStorage.setItem('vehicle_timelines', JSON.stringify(timelineData));
        
        // Refresh ALL UI elements (CRITICAL)
        loadStockDropdown();      // Update part selection dropdowns
        renderTimelineFeed();     // Refresh timeline activity log
        renderGrid();             // RE-Render vehicle service board
        renderTimelineGrid();     // Refresh timeline tab if open
    }
}
```

---

## Testing

### Scenario 1: User logs part usage via timeline, board updates

1. Have a vehicle with status OQ (On Queue) in the service board
2. Open the Timeline tab
3. Select the vehicle, open the detail modal
4. Add a part entry (deduct 1 unit of a part)
5. **Expected**: 
   - Timeline feed shows the new part entry
   - **Service board grid**: Vehicle status updates from OQ → DN (Done) or remains appropriate based on logic
   - Stock quantity in dropdown decreases by 1
   - "Start New Job" button appears if status changed to DN

### Scenario 2: User logs labor time via timeline, board unaffected (expected)

1. Have a vehicle in the service board
2. Open the Timeline tab
3. Add a labor entry (technician name, minutes, description)
4. **Expected**:
   - Timeline feed shows the labor entry
   - Service board grid: **No change** - labor entries don't change vehicle status
   - This is correct behavior - only part deductions should trigger grid re-render

### Scenario 3: Timeline tab open, part deducted

1. Have a vehicle with status OH (On Hold)
2. Open Timeline tab (so renderTimelineGrid is relevant)
3. Deduct part via timeline
4. **Expected**:
   - Timeline tab re-renders showing updated active jobs
   - Vehicle status badges update correctly
   - Consistent state between service board and timeline tab

### Scenario 4: Multiple part deductions

1. Have a vehicle, deduct parts multiple times
2. After each deduction, verify grid re-renders correctly
3. **Expected**: Each deduction triggers a grid re-render with updated state

---

## Dependencies

- Requires `renderGrid()` function to exist in vehicles.html (it does, lines 689-730)
- Requires `renderTimelineGrid()` function to exist (it does, part of the timeline tab logic)
- Requires `loadStockDropdown()` function to exist (it does, lines 540-557)
- Requires `renderTimelineFeed()` function to exist (it does, lines 648-686)
- Requires `currentTimelineRecordId` and `currentTimelineType` global variables to be set (they are)
- No external library dependencies

---

## Checklist

- [ ] Add `renderGrid()` call after part deduction in `addTimelineEntry()`
- [ ] Add `renderTimelineGrid()` call after part deduction in `addTimelineEntry()`
- [ ] Keep existing `loadStockDropdown()` call (already present)
- [ ] Keep existing `renderTimelineFeed()` call (already present)
- [ ] Test: Part deduction → grid re-renders with updated status
- [ ] Test: Labor entry → grid does NOT re-render (correct, status unchanged)
- [ ] Test: Multiple part deductions → each triggers re-render
- [ ] Test: Timeline tab open → both grid and timeline tab update
- [ ] Verify stock dropdown updates correctly after deduction

---

## Benefits

1. **Immediate UI feedback**: Users see the results of their part deduction immediately
2. **Consistent workshop view**: Service board always reflects current vehicle status
3. **Accurate workshop overview**: Managers see correct status of all vehicles
4. **Reduces confusion**: No more "I thought the job was done but the board shows OQ"
5. **Complements other fixes**: Works with the storage key constants and race condition fixes

---

## Risks & Mitigations

| Risk | Mitigation |
|------|----------- |
| `renderGrid()` is expensive and slows down timeline entry | `renderGrid()` re-reads from localStorage and re-renders DOM - acceptable since it's already called on initial load and bulk operations |
| `renderTimelineGrid()` causes flicker if timeline tab not open | The function checks if the timeline content element exists before re-rendering; if tab not open, no flicker |
| Stock sync with server not addressed (separate issue) | This fix ensures local UI consistency; server sync is a larger architectural decision |
| Forgetting to call one of the refresh functions | The refactored `addTimelineEntry()` has all calls in one place, easier to verify |

---

## Estimated Effort Breakdown

| Task | Time |
|------|------|
| Identify correct location in `addTimelineEntry()` | 10 min |
| Add `renderGrid()` call | 5 min |
| Add `renderTimelineGrid()` call | 5 min |
| Keep existing `loadStockDropdown()` and `renderTimelineFeed()` | 0 min (already there) |
| Refactor function structure for clarity | 15 min |
| Testing (4 scenarios) | 20 min |
| **Total** | **1 hour** |

---

## Checklist for Implementation Complete

- [ ] `addTimelineEntry()` function modified to include `renderGrid()` call
- [ ] `addTimelineEntry()` function modified to include `renderTimelineGrid()` call
- [ ] `loadStockDropdown()` call retained (already present, updates part dropdowns)
- [ ] `renderTimelineFeed()` call retained (already present, updates timeline activity log)
- [ ] Test: Part deduction in timeline → vehicle service board re-renders
- [ ] Test: Labor entry in timeline → vehicle service board does NOT change (correct)
- [ ] Test: Timeline tab open → both board and timeline tab update after part deduction
- [ ] Test: Multiple consecutive part deductions → each triggers re-render
- [ ] No regressions: existing functionality unchanged