# Business Manager - Security Hardening Plan

*Created from deep dive analysis on 2026-11-30*

---

## 🔴 CRITICAL PRIORITY

### 1. Implement Password Hashing with bcrypt
- **Issue**: `bcrypt` package installed (^6.0.0) but **never used**. Passwords stored in plain text in SQLite `users` table.
- **Impact**: Critical - All user passwords exposed if database compromised. Default admin password is `1234`.
- **Fix**:
  - Hash passwords on user creation: `bcrypt.hashSync(password, 10)`
  - Verify on login: `bcrypt.compareSync(attemptedPassword, storedHash)`
  - Re-hash existing plain-text passwords on next login
  - Update user creation route to hash before storing
  - Consider forcing password reset for existing users

### 2. Add HTTP-Only Secure Cookies
- **Issue**: Session cookie config: `cookie: { maxAge: 24 * 60 * 60 * 1000 }` - lacks `httpOnly`, `secure`, `sameSite`.
- **Impact**: Session token theft via XSS or CSRF; MITM exposure.
- **Fix**:
  ```javascript
  app.use(session({
      secret: 'super_secret_invoice_app_key',
      resave: false,
      saveUninitialized: false,
      cookie: {
          maxAge: 24 * 60 * 60 * 1000,
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax'
      }
  }));
  ```

### 3. Input Sanitization & XSS Prevention
- **Issue**: User input rendered directly into HTML without sanitization. `innerHTML` usage with unvalidated data.
- **Impact**: XSS attacks possible via invoice data, vehicle fields, timeline entries, draft JSON.
- **Fix**:
  - Replace `innerHTML` with `textContent` where possible
  - Use DOMPurify library if `innerHTML` is necessary
  - Escape database data on output
  - Specifically audit: draft data rendering, vehicle fields, timeline entries

---

## 🟠 HIGH PRIORITY

### 4. Add Rate Limiting to Login Endpoint
- **Issue**: No rate limiting on `/login` POST endpoint. Brute force possible against admin.
- **Fix**: Add `express-rate-limit`:
  ```javascript
  const rateLimit = require('express-rate-limit');
  const loginLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 5,
      message: 'Too many login attempts, please try again later.'
  });
  app.post('/login', loginLimiter, ...);
  ```

### 5. SQL Injection Review & Parameterized Queries
- **Issue**: Inconsistent use of parameterized queries; error messages may expose DB details.
- **Fix**: Audit all `db.*()` calls, ensure parameterization, generic error messages.

### 6. Role-Based Access Control (RBAC) Enhancement
- **Issue**: `isAdmin` middleware checks role, but API routes for vehicles/stock don't distinguish user vs admin.
- **Fix**: Add role checks for sensitive operations (e.g., bulk delete, user management).

---

## 🟡 MEDIUM PRIORITY

### 7. Security Headers
- **Issue**: No security headers configured (CSP, X-Frame-Options, X-Content-Type-Options).
- **Fix**: Add Helmet middleware:
  ```bash
  npm install helmet
  ```
  ```javascript
  const helmet = require('helmet');
  app.use(helmet());
  ```

### 8. Database Foreign Key Constraints
- **Issue**: SQLite tables created without FK constraints.
- **Fix**: Enable `PRAGMA foreign_keys = ON` and add constraints.

### 9. Stock Quantity Enforcement
- **Issue**: Stock quantity can go negative (UI checks, DB doesn't enforce).
- **Fix**: Add CHECK constraint or validate before UPDATE.

### 10. Security Event Logging
- **Issue**: No logging of failed login attempts, unauthorized access.
- **Fix**: Add audit logging middleware/routes.

---

## 🟢 LOW PRIORITY / FUTURE ENHANCEMENTS

### 11. Password Reset Flow
- **Issue**: No password recovery mechanism. Default admin password is `1234`.

### 12. Session Management
- **Issue**: No session revocation endpoint; sessions stored in memory (MemoryStore).
- **Fix**: Use persistent session store (SQLite) for production.

### 13. Environment-Based Configuration
- **Issue**: Hardcoded secrets (`super_secret_invoice_app_key`, DB path, default admin password).
- **Fix**: Use environment variables.

---

## 📊 SECURITY IMPLEMENTATION ROADMAP

| Priority | Item | Estimated Effort | Dependencies |
|----------|------|-----------------|--------------|
| 🔴 1 | bcrypt password hashing | 2-3 hours | bcrypt (installed) |
| 🔴 2 | HTTP-only secure cookies | 30 minutes | None |
| 🔴 3 | XSS sanitization | 2-3 hours | DOMPurify |
| 🟠 4 | Rate limiting on login | 30 minutes | express-rate-limit |
| 🟠 5 | SQL injection audit | 1-2 hours | None |
| 🟡 6 | Security headers (Helmet) | 15 minutes | helmet |
| 🟡 7 | RBAC enhancement | 2-3 hours | None |

---

## 🛠️ IMMEDIATE ACTION ITEMS (Next 24 Hours)

1. **Implement bcrypt password hashing** - most critical
2. **Add httpOnly flag to session cookie**
3. **Add rate limiting to login endpoint**
4. **Add security headers via Helmet**
5. **Audit XSS vulnerabilities in HTML rendering**

---

*Security plan created from deep dive analysis of the Business Manager system.*
