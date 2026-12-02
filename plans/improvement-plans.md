# Business Manager - Improvement Plans

*Generated from deep dive analysis on 2026-11-30*

---

## 🔴 CRITICAL PRIORITY

### 1. Implement Password Hashing with bcrypt
- **Issue**: `bcrypt` is imported on line 4 of `server.js` but **never used**. Passwords stored in plain text.
- **Impact**: Critical security vulnerability - all user passwords exposed if database accessed
- **Fix**: 
  - Hash passwords on user creation/login using `bcrypt.hashSync()` / `bcrypt.compareSync()`
  - Remove the unused `bcrypt` import once properly integrated OR keep it and use it
  - Re-hash existing passwords on next login
- **Example**:
  ```javascript
  // On user creation:
  const saltRounds = 10;
  const hashedPassword = bcrypt.hashSync(password, saltRounds);
  
  // On login:
  const valid = bcrypt.compareSync(attemptedPassword, storedHashedPassword);
  ```

### 2. Add HTTP-Only Secure Cookies
- **Issue**: Session cookie lacks `httpOnly` and `secure` flags
- **Impact**: Susceptible to XSS theft and man-in-the-middle attacks
- **Fix**: Update session configuration:
  ```javascript
  app.use(session({
      secret: 'super_secret_invoice_app_key',
      resave: false,
      saveUninitialized: false,
      cookie: { 
          maxAge: 24 * 60 * 60 * 1000,
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production', // HTTPS only in prod
          sameSite: 'lax'
      }
  }));
  ```

### 3. Input Sanitization & XSS Prevention
- **Issue**: User input rendered directly into HTML without sanitization
- **Impact**: Cross-Site Scripting (XSS) attacks possible
- **Fix**:
  - Sanitize all data before rendering in browser
  - Use `textContent` instead of `innerHTML` where possible
  - If `innerHTML` is necessary, use a sanitization library (DOMPurify)
  - Escape database data on output: `document.createTextNode()` or proper escaping
  - Specifically fix: draft data rendering (`JSON.parse(row.data)`), vehicle fields, timeline entries

---

## 🟠 HIGH PRIORITY

### 4. Add Rate Limiting to Login Endpoint
- **Issue**: No rate limiting on `/login` POST endpoint
- **Impact**: Brute force attacks possible against admin password (`1234`)
- **Fix**: Add `express-rate-limit` or `rate-limit-middleware`
  ```javascript
  const rateLimit = require('express-rate-limit');
  const loginLimiter = rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 5, // limit each IP to 5 login attempts per window
      message: 'Too many login attempts, please try again later.'
  });
  app.post('/login', loginLimiter, ...);
  ```

### 5. SQL Injection Review & Parameterized Queries
- **Issue**: Inconsistent use of parameterized queries; error messages expose DB details
- **Impact**: Potential SQL injection if any dynamic SQL constructed unsafely
- **Fix**:
  - Audit all `db.*()` calls for proper parameterization
  - Change error redirects: `res.redirect('/login.html?error=db')` → generic error page
  - Add try/catch with user-friendly messages

### 6. Database Foreign Key Constraints
- **Issue**: SQLite tables created without foreign key constraints
- **Impact**: Orphaned records, data integrity issues
- **Fix**: Enable SQLite foreign keys and add constraints:
  ```javascript
  db.run('PRAGMA foreign_keys = ON');
  // Add on DELETE CASCADE where appropriate
  ```

### 7. Stock Quantity Enforcement
- **Issue**: Stock quantity can go negative (UI checks but DB doesn't enforce)
- **Impact**: Inventory inconsistencies, negative stock counts
- **Fix**: Add CHECK constraint in migration or validate before UPDATE/INSERT
  ```sql
  ALTER TABLE stock ADD CONSTRAINT positive_quantity CHECK (quantity >= 0);
  ```

### 8. Data Storage Consistency (SQLite vs localStorage)
- **Issue**: Mixed storage - SQLite for persistent data, localStorage for transient data, no sync
- **Impact**: Data divergence, lost changes, confusion about source of truth
- **Fix**: 
  - Decide on single source of truth per data type
  - If keeping both, implement sync mechanism
  - Document which data lives where and when to use which

---

## 🟡 MEDIUM PRIORITY

### 9. Fix Race Conditions in Bulk Operations
- **Issue**: Bulk status update uses `forEach` without `Promise.all` (server.js lines 274-293)
- **Impact**: Updates may not complete, inconsistent state
- **Fix**: Implement proper promise-based bulk update:
  ```javascript
  await Promise.all(plates.map(plate => {
      return new Promise((resolve) => {
          db.get(..., (err, row) => {
              db.run(..., () => resolve());
          });
      });
  }));
  ```

### 10. Timeline Type Persistency Fix
- **Issue**: `setTimelineType(type)` toggles UI but state not reliably saved
- **Impact**: Timeline type resets unexpectedly
- **Fix**: Persist type to localStorage/sessionStorage and read on load:
  ```javascript
  // On init:
  currentTimelineType = localStorage.getItem('timelineType') || 'labor';
  // On change:
  localStorage.setItem('timelineType', type);
  ```

### 11. localStorage Key Standardization
- **Issue**: Inconsistent keys: `'finance_expenses'` vs `'finance_expense'`
- **Impact**: Data loss, failed loads
- **Fix**: Create constants file for all localStorage keys and use consistently:
  ```javascript
  const LS_KEYS = {
      EXPENSES: 'finance_expenses',
      SETTINGS: 'finance_settings',
      INVOICES: 'invoice_db'
  };
  ```

### 12. Form Validation Enhancement
- **Issue**: Basic validation only; no server-side validation for API endpoints
- **Impact**: Malformed data can be saved
- **Fix**: Add validation on all API routes, return 400 with specific error messages

### 13. Error Handling Standardization
- **Issue**: Mixed error handling - some redirect, some return JSON 500, some ignore
- **Impact**: Poor developer/user experience
- **Fix**: Create error handling middleware and consistent response format

---

## 🟢 LOW PRIORITY / FUTURE ENHANCEMENTS

### 14. Modularize server.js
- **Issue**: 441-line monolithic file with mixed concerns
- **Impact**: Hard to maintain, test, and extend
- **Fix**: Split into modules:
  - `db.js` - Database operations
  - `routes.js` - Route handlers
  - `middleware.js` - Auth middleware
  - `models.js` - Data models

### 15. Backup/Restore Functionality
- **Issue**: No backup/restore capabilities
- **Impact**: Data loss risk
- **Fix**: Add endpoint to export/import database, backup localStorage data

### 16. API Documentation
- **Issue**: No formal API docs; code must be read to understand endpoints
- **Impact**: Onboarding difficulty, inconsistent API usage
- **Fix**: Add OpenAPI/Swagger docs or at least a `README.md` with endpoint summary

### 17. Unit/Integration Tests
- **Issue**: No test coverage
- **Impact**: Regressions undetected, refactoring risky
- **Fix**: Add basic tests for critical paths (login, vehicle CRUD, stock operations)

### 18. Password Reset Flow
- **Issue**: No password recovery mechanism
- **Impact**: Locked out users cannot recover access
- **Fix**: Implement email-based password reset (or token-based in-session)

### 19. Role-Based Access Control (RBAC) Improvement
- **Issue**: `isAdmin` middleware checks role but some routes inconsistent
- **Impact**: Potential unauthorized access
- **Fix**: Centralize role checks, add middleware for specific permissions

### 20. Modernize Dependencies
- **Issue**: `express` `^5.2.1` may have breaking changes from v4 era
- **Impact**: Potential compatibility issues
- **Fix**: Check compatibility, consider pinning specific versions, update if needed

---

## 📊 IMPLEMENTATION ROADMAP

| Priority | Item | Estimated Effort | Dependencies |
|----------|------|-----------------|--------------|
| 🔴 1 | bcrypt password hashing | 2-3 hours | None |
| 🔴 2 | HTTP-only secure cookies | 30 minutes | None |
| 🔴 3 | XSS sanitization | 2-3 hours | HTML sanitization library |
| 🟠 4 | Rate limiting on login | 30 minutes | express-rate-limit |
| 🟠 5 | SQL injection audit | 1-2 hours | None |
| 🟠 6 | Foreign key constraints | 1 hour | SQLite PRAGMA |
| 🟡 7 | Stock quantity enforcement | 30 minutes | SQLite constraint |
| 🟡 8 | Race condition fix | 1-2 hours | Promise.all understanding |
| 🟡 9 | localStorage key standardization | 30 minutes | Constants file |
| 🟢 10 | Modularize server.js | 3-4 hours | None (refactor) |
| 🟢 11+ | Future enhancements | Varies | As needed |

---

## 🛠️ IMMEDIATE ACTION ITEMS (Next 24 Hours)

1. **Fix password hashing** - This is the most critical security fix
2. **Add httpOnly flag to session cookie**
3. **Add rate limiting to login endpoint**
4. **Create constants file for localStorage keys**
5. **Audit and fix XSS vulnerabilities in HTML rendering**

---

*Plan generated from comprehensive code analysis of the Business Manager system.*