# Plan: Fix Bulk Delete Selection Race Condition

**File**: `public/vehicles.html`  
**Estimated Effort**: 30 minutes  
**Priority**: High

---

## Problem Summary

The `bulkDelete()` function in `vehicles.html` has a race condition where the selection state (`selectedPlates` Set) is cleared **after** `renderGrid()` is called, but `renderGrid()` re-reads data from `localStorage`. This causes a mismatch between the displayed selection count and the actual selected state.

### Root Cause

```javascript
function bulkDelete() {
    if (selectedPlates.size === 0) return showToast("No vehicles selected", "error");
    if(!confirm(`Delete ${selectedPlates.size} vehicle(s) and ALL their history?`)) return;
    
    // 1. Clear selection FIRST (or before saving)
    selectedPlates.clear();              // <-- Cleared too early
    updateSelectionCount();              // <-- Shows 0 immediately
    
    // 2. Filter records from in-memory array
    const platesToDelete = Array.from(selectedPlates); // <-- Empty now!
    records = records.filter(r => !platesToDelete.includes(r.plate));
    
    // 3. Save to localStorage
    saveRecords();
    
    // 4. Render - re-reads from localStorage, but selection is already cleared
    showToast("Vehicles deleted successfully");
    renderGrid();                        // <-- Reselects nothing, count shows 0
    selectedPlates.clear();              // <-- Redundant, already cleared
    updateSelectionCount();              // <-- Shows 0 (correct but confusing timing)
}
```

### Impact

- User sees "X vehicles selected" then it immediately changes to "0 vehicles selected"
- Confusion about whether deletion succeeded
- Visual flicker/race between UI states
- Poor user experience - selection appears to reset before deletion completes

---

## Solution

Clear the selection **before** initiating the delete operation, not after. The `renderGrid()` function will re-read from localStorage (which has been updated by `saveRecords()`), and the selection count will correctly show 0 since `selectedPlates` was already cleared.

### Fixed Code

```javascript
function bulkDelete() {
    if (selectedPlates.size === 0) return showToast("No vehicles selected", "error");
    if(!confirm(`Delete ${selectedPlates.size} vehicle(s) and ALL their history?`)) return;
    
    const platesToDelete = Array.from(selectedPlates); // Save selection BEFORE clearing
    
    // CRITICAL FIX: Clear selection FIRST, before any async operations
    selectedPlates.clear();
    updateSelectionCount(); // Immediately update UI to show 0
    
    // Filter records from in-memory array using the saved selection
    records = records.filter(r => !platesToDelete.includes(r.plate));
    
    // Save updated records to localStorage
    saveRecords();
    
    // Now render - selection is already cleared, so count stays at 0
    showToast("Vehicles deleted successfully");
    renderGrid(); // Re-reads from LS, shows 0 selected (correct)
    // NO NEED to clear selectedPlates again or call updateSelectionCount()
}
```

### Key Changes

1. **Save selection to `platesToDelete` variable BEFORE clearing** - This preserves the plates to delete even after `selectedPlates.clear()`
2. **Clear `selectedPlates` IMMEDIATELY** - Update UI state right away to show 0 selected
3. **Use `platesToDelete` for filtering** - The actual deletion logic uses the saved array, not the now-cleared set
4. **Remove redundant clears after render** - No need to clear again after `renderGrid()` runs

---

## Testing

### Before Fix

1. Add 3 vehicles to the service board
2. Select all 3 (they get the "selected" class)
3. Click "Bulk Delete"
4. Observe: Selection count changes from "3 vehicles selected" → "0 vehicles selected" during the operation
5. After render: Count shows "0" but user may be confused

### After Fix

1. Add 3 vehicles to the service board
2. Select all 3
3. Click "Bulk Delete"
4. Observe: Selection count immediately changes to "0" (visual confirmation)
5. After render: Count stays at "0" - consistent state
6. Verify: All 3 vehicles are removed from the grid

---

## Dependencies

- No external dependencies
- Requires access to `selectedPlates`, `records`, `saveRecords()`, `renderGrid()`, and `updateSelectionCount()` which all exist in `vehicles.html`
- Must be applied before or concurrently with the storage key constants refactor (already completed)

---

## Checklist

- [ ] Save `platesToDelete` before clearing `selectedPlates`
- [ ] Clear `selectedPlates` and call `updateSelectionCount()` immediately after
- [ ] Use `platesToDelete` array for `records.filter()` instead of `selectedPlates`
- [ ] Remove `selectedPlates.clear()` and `updateSelectionCount()` calls after `renderGrid()`
- [ ] Test: Select vehicles, bulk delete, verify count shows 0 throughout
- [ ] Test: Select no vehicles, bulk delete, verify error toast appears
- [ ] Test: Select 1 vehicle, bulk delete, verify only 1 is removed