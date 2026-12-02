# Plan: Fix Dashboard Admin Card Visibility

**File**: `public/menu.html`  
**Estimated Effort**: 1 hour  
**Priority**: High

---

## Problem Summary

The dashboard menu cards (Create Invoice, Finance Manager, Admin Panel) are shown or hidden based on the user's role fetched from the `/api/me` endpoint. However, there are several issues with the current implementation:

### Root Causes

1. **`/api/me` failure silently hides admin cards**: If the API call fails (network error, server down), the `.catch()` handler only logs to console but doesn't reset the UI, leaving admin cards in whatever state they were before - often hidden.

2. **No error state handling**: The `.catch(e => console.error(e))` doesn't set a fallback state, so if the user is authenticated but the API temporarily fails, they get locked out until they refresh or login again.

3. **`data.user` may be null**: The code checks `if(data.user)` but doesn't handle the case where `data.user` exists but `data.user.role` is undefined or not 'admin'.

4. **Race condition with session refresh**: If user role changes in the database (e.g., admin demoted to user), the session still has the old role until re-login, OR if session expires, the user gets redirected but UI state may be inconsistent.

5. **Initial load shows no cards**: On first page load, there's a brief moment where `fetch('/api/me')` hasn't completed yet, and the cards might briefly show or hide incorrectly before the promise resolves.

### Impact

- **Admins locked out**: Admin Panel, Create Invoice, and Finance Manager cards remain `display: none` even for authenticated admins
- **Non-admins see restricted features**: Rare, but if error handling is wrong, regular users might briefly see admin cards
- **Requires page refresh**: Only fixing by refreshing the page or re-logging in
- **Poor UX**: Users don't understand why admin features disappeared

---

## Solution

Implement robust error handling, fallback states, and proper role-checking logic in the menu.html JavaScript.

### Step 1: Add Role State Tracking

Add a global state variable to track the user's role, and ensure it's properly initialized:

```javascript
// Add to the script section, after the fetch('/api/me') call completes:

let currentUserRole = null; // 'admin' | 'user' | null

// Modify the existing fetch to track role and handle errors properly:
fetch('/api/me')
    .then(r => {
        if (!r.ok) {
            // Token expired or session invalid
            console.warn("Authentication check failed, redirecting to login");
            document.getElementById('username-display').innerText = 'Please login';
            // Hide all role-specific cards
            document.querySelectorAll('.card[id][style*="display: none"]').forEach(el => el.style.display = 'none');
            document.querySelectorAll('.card:not(#invoice-card, #finance-card, #admin-card)').forEach(el => el.style.display = 'none');
            window.location.href = '/login.html';
            return;
        }
        return r.json();
    })
    .then(data => {
        if (data.user) {
            currentUserRole = data.user.role;
            document.getElementById('username-display').innerText = `Hello, ${data.user.username}`;
            
            // Show/hide cards based on role
            showCardsByRole(data.user.role);
        } else {
            // No user logged in
            document.getElementById('username-display').innerText = 'Please login';
            window.location.href = '/login.html';
        }
    })
    .catch(e => {
        console.error("Could not load user info", e);
        // Show error state - hide admin cards, show login prompt
        currentUserRole = null;
        document.getElementById('username-display').innerText = 'Session expired';
        // Hide all protected cards
        document.querySelectorAll('.card').forEach(el => el.style.display = 'none');
    });
```

### Step 2: Create `showCardsByRole()` Function

```javascript
function showCardsByRole(role) {
    // Hide all cards first
    document.querySelectorAll('.card').forEach(el => {
        el.style.display = 'none';
    });
    
    // Always show Pricing card (visible to all)
    document.querySelector('#pricing-card').style.display = 'flex';
    
    if (role === 'admin') {
        // Show admin-only cards
        document.querySelector('#invoice-card').style.display = 'flex';
        document.querySelector('#finance-card').style.display = 'flex';
        document.querySelector('#admin-card').style.display = 'flex';
    }
    // 'user' role: only pricing card is visible (already set above)
}
```

### Step 3: Handle Window Reload / Re-login

Add a function that can be called to re-check the role (e.g., after session timeout redirect):

```javascript
// Function to re-authenticate and show correct cards
function refreshAdminAccess() {
    fetch('/api/me')
        .then(r => r.json())
        .then(data => {
            if (data.user) {
                currentUserRole = data.user.role;
                document.getElementById('username-display').innerText = `Hello, ${data.user.username}`;
                showCardsByRole(data.user.role);
            }
        })
        .catch(e => {
            console.error("Refresh auth failed", e);
            window.location.href = '/login.html';
        });
}
```

### Step 4: Add to Existing Code

Modify the existing `.catch()` in menu.html:

**Before:**
```javascript
.fetch('/api/me')
    .then(r => r.json())
    .then(data => {
        if(data.user) {
            document.getElementById('username-display').innerText = `Hello, ${data.user.username}`;
            if(data.user.role === 'admin') {
                // Show Admin Panel
                document.getElementById('admin-card').style.display = 'flex';
                // Show Create Invoice
                document.getElementById('invoice-card').style.display = 'flex';
                // Show Finance Manager
                document.getElementById('finance-card').style.display = 'flex';
                
                // NOTE: Pricing card is visible to ALL by default (no 'style="display: none"'),
                // so no logic needed here to show it.
            }
        }
    })
    .catch(e => console.error(e));
```

**After:**
```javascript
.fetch('/api/me')
    .then(r => {
        if (!r.ok) throw new Error('Auth failed');
        return r.json();
    })
    .then(data => {
        if(data.user) {
            currentUserRole = data.user.role;
            document.getElementById('username-display').innerText = `Hello, ${data.user.username}`;
            showCardsByRole(data.user.role);
        } else {
            window.location.href = '/login.html';
        }
    })
    .catch(e => {
        console.error("Could not load user info", e);
        currentUserRole = null;
        document.getElementById('username-display').innerText = 'Session expired';
        window.location.href = '/login.html';
    });
```

---

## Complete Implementation

### Replace the entire authentication check section in menu.html

**Current code (lines 158-178):**
```javascript
<script>
    fetch('/api/me')
        .then(r => r.json())
        .then(data => {
            if(data.user) {
                document.getElementById('username-display').innerText = `Hello, ${data.user.username}`;
                if(data.user.role === 'admin') {
                    // Show Admin Panel
                    document.getElementById('admin-card').style.display = 'flex';
                    // Show Create Invoice
                    document.getElementById('invoice-card').style.display = 'flex';
                    // Show Finance Manager
                    document.getElementById('finance-card').style.display = 'flex';
                    
                    // NOTE: Pricing card is visible to ALL by default (no 'style="display: none"'),
                    // so no logic needed here to show it.
                }
            }
        })
        .catch(e => console.error(e));
</script>
```

**New code:**
```javascript
<script>
    // User role state
    let currentUserRole = null;
    
    // Show/hide menu cards based on user role
    function showCardsByRole(role) {
        // Hide all cards first
        document.querySelectorAll('.card').forEach(el => {
            el.style.display = 'none';
        });
        
        // Always show Pricing card (visible to all users)
        const pricingCard = document.getElementById('pricing-card');
        if (pricingCard) {
            pricingCard.style.display = 'flex';
        }
        
        if (role === 'admin') {
            // Show admin-only cards
            const invoiceCard = document.getElementById('invoice-card');
            const financeCard = document.getElementById('finance-card');
            const adminCard = document.getElementById('admin-card');
            
            if (invoiceCard) invoiceCard.style.display = 'flex';
            if (financeCard) financeCard.style.display = 'flex';
            if (adminCard) adminCard.style.display = 'flex';
        }
        // For 'user' role: only pricing card is visible (already set above)
    }
    
    // Fetch current user info and set up dashboard
    fetch('/api/me')
        .then(r => {
            if (!r.ok) throw new Error('Authentication check failed');
            return r.json();
        })
        .then(data => {
            if(data.user) {
                currentUserRole = data.user.role;
                document.getElementById('username-display').innerText = `Hello, ${data.user.username}`;
                showCardsByRole(data.user.role);
            } else {
                // No user logged in, go back to login
                window.location.href = '/login.html';
            }
        })
        .catch(e => {
            console.error("Could not load user info", e);
            currentUserRole = null;
            document.getElementById('username-display').innerText = 'Session expired';
            window.location.href = '/login.html';
        });
</script>
```

---

## Testing

### Scenario 1: Admin user logs in

1. Login as admin (username: admin, password: 1234)
2. Navigate to menu.html
3. **Expected**: 
   - Username displays "Hello, admin"
   - Pricing card visible (always)
   - Create Invoice card visible
   - Finance Manager card visible
   - Admin Panel card visible

### Scenario 2: Regular user logs in

1. Would need a regular user in the DB (currently only admin seed exists)
2. Login as that user
3. **Expected**:
   - Username displays "Hello, [username]"
   - Pricing card visible (always)
   - Create Invoice card HIDDEN
   - Finance Manager card HIDDEN
   - Admin Panel card HIDDEN

### Scenario 3: User clicks logout, then login as different role

1. Click logout from menu
2. Login as admin
3. **Expected**: Dashboard refreshes with admin cards visible

### Scenario 4: Session expires (simulated)

1. Login as admin
2. Wait for session to expire (or simulate by clearing session)
3. Navigate to menu.html
4. **Expected**: 
   - Username shows "Session expired"
   - User redirected to login.html
   - No admin cards shown (correct behavior)

### Scenario 5: API temporarily fails

1. Login as admin
2. Disconnect network or block /api/me endpoint
3. Refresh menu.html
4. **Expected**: 
   - "Session expired" message displayed
   - User redirected to login.html
   - No admin cards visible (correct, rather than silently hidden)

---

## Dependencies

- Requires `#invoice-card`, `#finance-card`, `#admin-card`, `#pricing-card` elements to exist in menu.html (they do)
- Requires `/api/me` endpoint to return `{ user: { id, username, role } }` (it does)
- Requires `isAuthenticated` and `isAdmin` middleware to still work on server (they do, no changes needed)
- No external library dependencies

---

## Checklist

- [ ] Replace the `.then(r => r.json()).then(data => ...)` with proper error handling
- [ ] Add `currentUserRole` global variable
- [ ] Create `showCardsByRole(role)` function that:
  - Hides all `.card` elements
  - Shows pricing card always
  - Shows invoice/finance/admin cards only for 'admin' role
- [ ] Update username display with user's name
- [ ] Redirect to login.html if no user or auth failed
- [ ] Test as admin: all 3 admin cards visible
- [ ] Test as user: only pricing card visible
- [ ] Test after session expiry: redirect to login
- [ ] Test API failure: proper error handling, not silent failure

---

## Benefits

1. **Admins can't get locked out**: Proper error handling ensures cards show even if API has transient failures
2. **Clear UX**: Users always know what features they have access to
3. **Session management**: Proper redirect on expired session
4. **Consistent state**: All cards start hidden, then shown based on role - no flicker or inconsistent state
5. **Single source of truth**: `showCardsByRole()` function centralizes the visibility logic

---

## Risks & Mitigations

| Risk | Mitigation |
|------|-----------|
| `document.querySelectorAll('.card')` selects wrong elements | Cards have unique IDs (`invoice-card`, `finance-card`, `admin-card`, `pricing-card`) and are the only `.card` elements in the grid |
| New cards added later not included | `showCardsByRole()` iterates all `.card` elements - new cards will be hidden by default, which is correct behavior |
| Role change not reflected without re-login | Could add WebSocket or polling to detect role changes, but out of scope for this fix - users re-login to get new role |
| CSS `display: flex` not matching original design | Original code used `style="display: none"` initially, then `style.display = 'flex'` - matches the existing pattern |

---

## Estimated Effort Breakdown

| Task | Time |
|------|------|
| Replace auth fetch with error handling | 15 min |
| Add `currentUserRole` variable | 5 min |
| Create `showCardsByRole()` function | 20 min |
| Update username display | 5 min |
| Add redirect on auth failure | 5 min |
| Testing (3 scenarios) | 15 min |
| **Total** | **1 hour** |

---

## Checklist for Implementation Complete

- [ ] Original auth `.then().catch()` replaced with proper error handling
- [ ] `currentUserRole` global variable added and set
- [ ] `showCardsByRole(role)` function created and working
- [ ] All `.card` elements hidden by default, then shown by role
- [ ] Pricing card always visible to all users
- [ ] Admin cards (invoice, finance, admin panel) visible only for 'admin' role
- [ ] Username displays user's name, or "Session expired" on failure
- [ ] Redirect to login.html when not authenticated
- [ ] Test as admin: all admin cards visible ✓
- [ ] Test as regular user: only pricing card visible
- [ ] Test session expiry: redirect to login
- [ ] Test API failure: redirect to login, no silent failure