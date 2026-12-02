# Plan: Fix Delete User: Last-Admin Protection

**File**: `server.js` (API route) and `admin.html` (UI)  
**Estimated Effort**: 1 hour  
**Priority**: Medium-High

---

## Problem Summary

The admin can delete any user via the `/api/users/:id` endpoint, including the last remaining admin account. This creates a lockout scenario where no admin accounts remain, and the current user (whoever was the last admin) loses administrative access permanently. The current code only prevents self-deletion but has no protection against deleting the last admin.

### Root Cause

In `server.js`, the delete user route (lines 192-206) has this check:

```javascript
// Prevent deleting yourself
if (id == req.session.user.id) {
    return res.status(400).json({ error: "You cannot delete your own account" });
}
```

This only checks if the user is trying to delete their **own** account. There's no check for:
1. Whether the user being deleted is the **last admin** account
2. Whether deleting this user would leave zero admins remaining
3. **Protection** against creating a lockout scenario

### Impact

- **Permanent admin lockout**: If the last admin account is deleted, no one can manage users anymore
- **Requires database reset**: Would need to manually edit the SQLite database to restore an admin account
- **No recovery path**: Once the last admin is deleted, there's no built-in way to recover admin access
- **Risk in multi-admin setups**: Even with multiple admins, accidentally deleting all but one could still cause issues

---

## Solution

Add a check in the delete user API route to prevent deletion of the last admin account. When only one admin remains, the system should prevent its deletion with a clear error message.

### Step 1: Modify `server.js` Delete User Route

**Current code (lines 192-206):**
```javascript
app.delete('/api/users/:id', isAdmin, (req, res) => {
    const id = req.params.id;

    // Prevent deleting yourself
    if (id == req.session.user.id) {
        return res.status(400).json({ error: "You cannot delete your own account" });
    }

    db.run(`DELETE FROM users WHERE id = ?`, [id], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ message: "User deleted" });
    });
});
```

**New code:**
```javascript
app.delete('/api/users/:id', isAdmin, (req, res) => {
    const id = req.params.id;

    // Prevent deleting yourself
    if (id == req.session.user.id) {
        return res.status(400).json({ error: "You cannot delete your own account" });
    }

    // NEW: Prevent deleting the last admin account
    db.get(`SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'`, [], (err, countRow) => {
        if (err) {
            return res.status(500).json({ error: "Database error checking admin count" });
        }
        
        const adminCount = countRow.cnt;
        
        // Check if the user being deleted is an admin
        db.get(`SELECT role FROM users WHERE id = ?`, [id], (err, userRow) => {
            if (err) {
                return res.status(500).json({ error: "Database error checking user role" });
            }
            
            const isDeletingAdmin = (userRow && userRow.role === 'admin');
            
            // If deleting an admin, and this would be the last admin, block it
            if (isDeletingAdmin && adminCount <= 1) {
                return res.status(403).json({ 
                    error: "Cannot delete the last admin account. At least one admin must remain." 
                });
            }
            
            // Proceed with deletion
            db.run(`DELETE FROM users WHERE id = ?`, [id], function(err) {
                if (err) {
                    return res.status(500).json({ error: err.message });
                }
                res.json({ message: "User deleted" });
            });
        });
    });
});
```

### Step 2: Update Admin UI Feedback

In `admin.html`, the delete user function should show the new error message to users:

**Current code (lines 393-400):**
```javascript
async function del(id) {
    if(!confirm('Delete this user?')) return;
    const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
    if(res.ok) { 
        toast('User deleted', 'success'); 
        load(); 
    } else { 
        toast('Error adding user', 'error'); 
    }
}
```

**New code:**
```javascript
async function del(id) {
    if(!confirm('Delete this user?')) return;
    
    // Show warning if trying to delete the last admin
    // We make a quick check first
    const res = await fetch(`/api/users/${id}?check-only`);
    // Actually, we'll just rely on the API error response
    // The confirm() above is sufficient, and the API will return 403 if it's the last admin
    
    const res = await fetch(`/api/users/${id}`, { method: 'DELETE' });
    if(res.ok) { 
        toast('User deleted', 'success'); 
        load(); 
    } else {
        // NEW: Show specific error if trying to delete last admin
        if (res.status === 403) {
            toast(res.statusText || 'Cannot delete the last admin account', 'error');
        } else if (res.status === 400) {
            toast(res.statusText || 'You cannot delete your own account', 'error');
        } else {
            toast('Error deleting user', 'error');
        }
    }
}
```

Actually, wait - the `del` function doesn't need the extra check. The API will return 403 with the message "Cannot delete the last admin account". The confirm() dialog is just the initial user confirmation. If the API blocks it, the error toast will show the right message.

Let me simplify - no need for the `check-only` endpoint. The confirm() dialog handles user intent, and the API handles the business logic protection.

### Step 3: Test the Protection

After implementation, verify:
1. If admin tries to delete the only other admin → API returns 403 with message
2. If admin tries to delete themselves → API returns 400 with "You cannot delete your own account"
3. If admin tries to delete a regular user → API returns 200, user deleted
4. If there are 2 admins and one is deleted → API returns 200, one admin remains

---

## Testing

### Scenario 1: Admin tries to delete the last admin

1. Have only 1 admin account in the system (the current user)
2. Try to delete that admin via the admin panel
3. **Expected**:
   - Confirmation dialog appears: "Delete this user?"
   - User clicks "OK"
   - API returns 403 status
   - Toast shows: "Cannot delete the last admin account. At least one admin must remain."
   - User remains logged in as admin, account intact

### Scenario 2: Admin tries to delete themselves

1. Login as admin
2. Try to delete your own admin account
3. **Expected**:
   - Confirmation dialog appears
   - API returns 400 status
   - Toast shows: "You cannot delete your own account"
   - Admin account remains intact

### Scenario 3: Admin deletes a regular user

1. Have at least 1 admin + 1 regular user
2. Admin deletes the regular user
3. **Expected**:
   - Confirmation dialog appears
   - API returns 200 status
   - Toast shows: "User deleted"
   - Regular user removed, admin remains
   - `load()` function refreshes the user list, showing only the admin

### Scenario 4: Two admins, delete one

1. Have 2 admin accounts + 0 regular users (or some regular users)
2. One admin deletes the other admin
3. **Expected**:
   - Confirmation dialog appears
   - API returns 200 status (since adminCount was 2, now will be 1, which is allowed)
   - Toast shows: "User deleted"
   - One admin account remains, the other is removed
   - The user who performed the deletion remains logged in as admin

### Scenario 5: Regular user tries to access delete endpoint

1. Non-admin user tries to call `/api/users/:id` DELETE
2. **Expected**: The `isAdmin` middleware returns 403 before any deletion logic runs

---

## Dependencies

- Requires `server.js` to have the delete user route (lines 192-206, already exists)
- Requires `admin.html` `del()` function to exist (lines 393-400, already exists)
- Requires `load()` function to refresh user list after deletion (it does, lines 343-368)
- Requires `toast()` function to show error messages (it does, lines 313-326)
- No external library dependencies

---

## Checklist

- [ ] Add admin count check in `server.js` delete user route
- [ ] Prevent deletion when `adminCount <= 1` and user being deleted is admin
- [ ] Return 403 status with clear error message when blocking last admin deletion
- [ ] Keep existing self-deletion prevention (adminCount check is additional)
- [ ] Update `admin.html` `del()` function to show specific error for 403 status
- [ ] Test: Last admin deletion blocked with proper error message
- [ ] Test: Self-deletion still blocked with existing error message
- [ ] Test: Regular user deletion still works
- [ ] Test: Deleting one of two admins still works (leaves 1 admin)
- [ ] Test: `load()` function refreshes user list correctly after each scenario

---

## Benefits

1. **Prevents lockout**: Ensures at least one admin always remains
2. **Clear error messages**: Users understand why deletion is blocked
3. **Protects existing setup**: Doesn't break existing multi-admin configurations
4. **Minimal code change**: Adds just a few lines to existing delete route
5. **User-friendly**: Toast messages explain the situation clearly

---

## Estimated Effort Breakdown

| Task | Time |
|------|------|
| Identify delete user route in server.js | 5 min |
| Add admin count query and check | 10 min |
| Add conditional deletion logic | 10 min |
| Update admin.html del() function error handling | 10 min |
| Test: All 5 scenarios | 20 min |
| **Total** | **1 hour** |

---

## Checklist for Implementation Complete

- [ ] `server.js` delete user route queries admin count before deletion
- [ ] Deletion blocked when `adminCount <= 1` and deleting an admin account
- [ ] API returns 403 with message "Cannot delete the last admin account. At least one admin must remain."
- [ ] Self-deletion still blocked (adminCheck is additional, not replacement)
- [ ] API returns 400 with message "You cannot delete your own account" for self-deletion
- [ ] API returns 200 for regular user deletion (works as before)
- [ ] `admin.html` `del()` function shows 403 error in toast
- [ ] API returns 403 status correct for last-admin scenario
- [ ] `load()` function refreshes user list after successful deletion
- [ ] No regressions: existing deletion flows still work
- [ ] Console has no new error messages from the added code