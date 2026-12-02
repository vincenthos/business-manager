const express = require('express');
const session = require('express-session');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');

const app = express();
const PORT = 3000;

// ==========================================
// 1. DATABASE SETUP
// ==========================================
const db = new sqlite3.Database('./invoices.db', (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('✅ Connected to SQLite database.');
    }
});

// Enable SQLite foreign keys
db.run('PRAGMA foreign_keys = ON', (err) => {
    if (err) {
        console.error('Error enabling foreign keys:', err.message);
    }
});

// Use serialize to ensure tables are created before we try to query them
db.serialize(() => {
    // Create Users Table
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        role TEXT DEFAULT 'user'
    )`);

    // Create Drafts Table
    db.run(`CREATE TABLE IF NOT EXISTS drafts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT,
        invoice_number TEXT,
        data TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Create Vehicles Table (UPDATED with status field)
    db.run(`CREATE TABLE IF NOT EXISTS vehicles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        owner_name TEXT,
        owner_address TEXT,
        owner_contact TEXT,
        plate TEXT,
        brand TEXT,
        type TEXT,
        color TEXT,
        status TEXT DEFAULT 'OQ',
        concern TEXT,
        findings TEXT,
        handled TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Create Stock Table (NEW)
    db.run(`CREATE TABLE IF NOT EXISTS stock (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        category TEXT,
        quantity INTEGER DEFAULT 0,
        price REAL DEFAULT 0,
        description TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Seed Default Admin (admin / 1234) if not exists
    db.get(`SELECT * FROM users WHERE username = ?`, ['admin'], (err, row) => {
        if (!row) {
            const saltRounds = 10;
            const hashedPassword = bcrypt.hashSync('1234', saltRounds);
            db.run(`INSERT INTO users (username, password, role) VALUES (?, ?, ?)`, ['admin', hashedPassword, 'admin']);
            console.log('✅ Default Admin account created (admin / 1234)');
        }
    });
});

// ==========================================
// 2. MIDDLEWARE
// ==========================================
app.use(express.static('public')); // Serve static files (HTML, CSS, JS)
app.use(express.urlencoded({ extended: true })); // Parse form data
app.use(express.json()); // Parse JSON bodies
app.use(helmet()); // Security headers

// Rate limiting for login endpoint
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5, // limit each IP to 5 login attempts per window
    message: 'Too many login attempts, please try again later.',
    standardHeaders: true,
    legacyHeaders: false,
});

// Session Configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'super_secret_invoice_app_key',
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax'
    }
}));

// Middleware: Check if user is logged in
// Security event logging
const fs = require('fs');
const LOG_FILE = path.join(__dirname, 'security.log');

function logSecurityEvent(event, details = {}) {
    const timestamp = new Date().toISOString();
    const entry = JSON.stringify({ timestamp, event, ...details }) + '\n';
    fs.appendFile(LOG_FILE, entry, (err) => {
        if (err) console.error('Failed to write security log:', err.message);
    });
}

const isAuthenticated = (req, res, next) => {
    if (req.session.user) {
        next();
    } else {
        logSecurityEvent('UNAUTHORIZED_ACCESS', { ip: req.ip, path: req.path, method: req.method });
        res.redirect('/login.html');
    }
};

// Middleware: Check if user is Admin
const isAdmin = (req, res, next) => {
    if (req.session.user && req.session.user.role === 'admin') {
        next();
    } else {
        res.status(403).send('⛔ Access Denied: You do not have permission.');
    }
};

// ==========================================
// 3. ROUTES
// ==========================================

// LOGIN ROUTE
app.get('/api/login', (req, res) => {
    const { username, password } = req.body;
    db.get(`SELECT * FROM users WHERE username = ?`, [username], (err, user) => {
        if (err || !user) {
            logSecurityEvent('FAILED_LOGIN', { ip: req.ip, username: username || 'unknown', reason: 'user_not_found' });
            return res.status(401).json({ error: 'User not found' });
        }
        const valid = bcrypt.compareSync(password, user.password);
        if (!valid) {
            logSecurityEvent('FAILED_LOGIN', { ip: req.ip, username, reason: 'invalid_password' });
            return res.status(401).json({ error: 'Invalid password' });
        }
        req.session.user = { username: user.username, role: user.role };
        res.json({ user: { username: user.username, role: user.role } });
    });
});

app.post('/api/login', loginLimiter, (req, res) => {
    const { username, password } = req.body;
    db.get(`SELECT * FROM users WHERE username = ?`, [username], (err, user) => {
        if (err || !user) {
            logSecurityEvent('FAILED_LOGIN', { ip: req.ip, username: username || 'unknown', reason: 'user_not_found' });
            return res.status(401).json({ error: 'User not found' });
        }
        const valid = bcrypt.compareSync(password, user.password);
        if (!valid) {
            logSecurityEvent('FAILED_LOGIN', { ip: req.ip, username, reason: 'invalid_password' });
            return res.status(401).json({ error: 'Invalid password' });
        }
        req.session.user = { username: user.username, role: user.role };
        res.json({ user: { username: user.username, role: user.role } });
    });
});

app.post('/login', loginLimiter, (req, res) => {
    const { username, password } = req.body;
    db.get(`SELECT * FROM users WHERE username = ?`, [username], (err, user) => {
        if (err || !user) {
            logSecurityEvent('FAILED_LOGIN', { ip: req.ip, username: username || 'unknown', reason: 'user_not_found' });
            return res.status(401).json({ error: 'User not found' });
        }
        const valid = bcrypt.compareSync(password, user.password);
        if (!valid) {
            logSecurityEvent('FAILED_LOGIN', { ip: req.ip, username, reason: 'invalid_password' });
            return res.status(401).json({ error: 'Invalid password' });
        }
        req.session.user = { username: user.username, role: user.role };
        res.redirect('/menu.html');
    });
});

app.get('/api/me', (req, res) => {
    if (req.session.user) {
        res.json({ user: req.session.user });
    } else {
        res.status(401).json({ user: null });
    }
});

// VEHICLES ROUTES
app.get('/api/vehicles', isAuthenticated, (req, res) => {
    db.all(`SELECT * FROM vehicles ORDER BY created_at DESC`, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

app.post('/api/vehicles', isAuthenticated, (req, res) => {
    const v = req.body;
    db.run(
        `INSERT INTO vehicles (owner_name, owner_address, owner_contact, plate, brand, type, color, status, concern, findings, handled) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [v.owner_name, v.owner_address, v.owner_contact, v.plate, v.brand, v.type, v.color, v.status || 'OQ', v.concern || '', v.findings || '', v.handled || ''],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ id: this.lastID });
        }
    );
});

app.get('/api/vehicles/:id', isAuthenticated, (req, res) => {
    const id = req.params.id;
    db.get(`SELECT * FROM vehicles WHERE id = ?`, [id], (err, row) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (!row) {
            return res.status(404).json({ error: 'Vehicle not found' });
        }
        res.json(row);
    });
});

app.patch('/api/vehicles/:id', isAuthenticated, (req, res) => {
    const id = req.params.id;
    const { status, concern, findings, handled } = req.body;
    db.run(
        `UPDATE vehicles SET status = ?, concern = ?, findings = ?, handled = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [status, concern, findings, handled, id],
        function(err) {
            if (err) {
                return res.status(500).json({ error: err.message });
            }
            res.json({ success: true });
        }
    );
});

app.delete('/api/vehicles/:id', isAuthenticated, (req, res) => {
    const id = req.params.id;
    db.run(`DELETE FROM vehicles WHERE id = ?`, [id], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true });
    });
});

app.patch('/api/vehicles/bulk-status', isAuthenticated, async (req, res) => {
    const { plates, status } = req.body;

    if (!plates || plates.length === 0 || !status) {
        return res.status(400).json({ error: 'plates array and status are required' });
    }

    try {
        await Promise.all(plates.map((plate) => {
            return new Promise((resolve, reject) => {
                db.get(`SELECT id FROM vehicles WHERE plate = ? ORDER BY created_at DESC LIMIT 1`, [plate], (err, row) => {
                    if (err) return reject(err);
                    if (!row) return resolve(); // plate not found, skip
                    db.run(`UPDATE vehicles SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [status, row.id], (err) => {
                        if (err) return reject(err);
                        resolve();
                    });
                });
            });
        }));
        res.json({ message: `Bulk status updated for ${plates.length} plates.` });
    } catch (err) {
        return res.status(500).json({ error: err.message });
    }
});

// STOCK ROUTES
app.get('/api/stock', isAuthenticated, (req, res) => {
    db.all(`SELECT * FROM stock ORDER BY created_at DESC`, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows);
    });
});

app.post('/api/stock', isAuthenticated, (req, res) => {
    const { name, category, quantity, price, description } = req.body;
    
    // SECURITY: Enforce non-negative stock quantity
    if (quantity !== undefined && quantity < 0) {
        return res.status(400).json({ error: 'Stock quantity cannot be negative' });
    }
    
    db.run(`INSERT INTO stock (name, category, quantity, price, description) VALUES (?, ?, ?, ?, ?)`, [name, category, quantity, price, description], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ id: this.lastID });
    });
});

app.get('/api/stock/:id', isAuthenticated, (req, res) => {
    const id = req.params.id;
    db.get(`SELECT * FROM stock WHERE id = ?`, [id], (err, row) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        if (!row) {
            return res.status(404).json({ error: 'Stock item not found' });
        }
        res.json(row);
    });
});

app.put('/api/stock/:id', isAuthenticated, (req, res) => {
    const id = req.params.id;
    const { quantity, price } = req.body;
    
    // SECURITY: Enforce non-negative stock quantity
    if (quantity !== undefined && quantity < 0) {
        return res.status(400).json({ error: 'Stock quantity cannot be negative' });
    }
    
    db.run(`UPDATE stock SET quantity = ?, price = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [quantity, price, id], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true });
    });
});

app.delete('/api/stock/:id', isAuthenticated, (req, res) => {
    const id = req.params.id;
    db.run(`DELETE FROM stock WHERE id = ?`, [id], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true });
    });
});

// DRAFT ROUTES
app.get('/api/draft', isAuthenticated, (req, res) => {
    const sessionId = req.sessionID;
    db.get(`SELECT * FROM drafts WHERE session_id = ? ORDER BY created_at DESC LIMIT 1`, [sessionId], (err, draft) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(draft || null);
    });
});

app.post('/api/draft', isAuthenticated, (req, res) => {
    const draft = req.body;
    db.run(`INSERT INTO drafts (session_id, invoice_number, data) VALUES (?, ?, ?)`, [req.sessionID, draft.invoiceNumber || '', JSON.stringify(draft)], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true });
    });
});

app.delete('/api/draft', isAuthenticated, (req, res) => {
    const sessionId = req.sessionID;
    db.run(`DELETE FROM drafts WHERE session_id = ?`, [sessionId], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true });
    });
});

// ADMIN ROUTES (Protected)
app.get('/api/users', isAuthenticated, isAdmin, (req, res) => {
    db.all(`SELECT id, username, role FROM users`, [], (err, users) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(users);
    });
});

app.post('/api/users', isAuthenticated, isAdmin, (req, res) => {
    const { username, password, role } = req.body;
    const saltRounds = 10;
    const hashedPassword = bcrypt.hashSync(password, saltRounds);
    db.run(`INSERT INTO users (username, password, role) VALUES (?, ?, ?)`, [username, hashedPassword, role || 'user'], function(err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json({ success: true });
    });
});

app.delete('/api/users/:id', isAuthenticated, isAdmin, (req, res) => {
    const id = req.params.id;

    // Prevent deleting yourself
    if (id == req.session.user.id) {
        return res.status(400).json({ error: "You cannot delete your own account" });
    }

    // Prevent deleting the last admin account
    db.get(`SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'`, [], (err, countRow) => {
        if (err) {
            return res.status(500).json({ error: "Database error checking admin count" });
        }

        const adminCount = countRow.cnt;

        db.get(`SELECT role FROM users WHERE id = ?`, [id], (err, userRow) => {
            if (err) {
                return res.status(500).json({ error: "Database error checking user role" });
            }

            if (!userRow) {
                return res.status(404).json({ error: "User not found" });
            }

            const isDeletingAdmin = (userRow.role === 'admin');

            if (isDeletingAdmin && adminCount <= 1) {
                return res.status(403).json({ error: "Cannot delete the last admin account. At least one admin must remain." });
            }

            db.run(`DELETE FROM users WHERE id = ?`, [id], function(err) {
                if (err) {
                    return res.status(500).json({ error: err.message });
                }
                res.json({ message: "User deleted" });
            });
        });
    });
});

// ==========================================
// 4. START SERVER
// ==========================================
app.get('/', (req, res) => {
    res.redirect('/login.html');
});

app.get('/login.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/menu.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'menu.html'));
});

app.get('/finance.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'finance.html'));
});

app.get('/vehicles.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'vehicles.html'));
});

app.get('/invoice.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'invoice.html'));
});

app.get('/pricing.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'pricing.html'));
});

app.get('/stock.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'stock.html'));
});

app.get('/admin.html', isAuthenticated, isAdmin, (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.clearCookie('connect.sid');
        res.redirect('/login.html');
    });
});

app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
});
