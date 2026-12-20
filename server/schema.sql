PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('customer','agent','admin')),
 phone TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 account_type TEXT NOT NULL DEFAULT 'customer' CHECK(account_type IN ('customer','pharmacy')),
 business_name TEXT NOT NULL DEFAULT '', license_no TEXT NOT NULL DEFAULT '',
 latitude REAL, longitude REAL,
 notify_whatsapp INTEGER NOT NULL DEFAULT 0 CHECK(notify_whatsapp IN (0,1)),
 notify_sms INTEGER NOT NULL DEFAULT 0 CHECK(notify_sms IN (0,1)),
 permissions_json TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS sessions (
 token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS payment_methods (
 id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('cash','wallet','online')),
 mode TEXT NOT NULL DEFAULT 'manual' CHECK(mode IN ('manual','direct')),
 account_name TEXT NOT NULL DEFAULT '', account_number TEXT NOT NULL DEFAULT '',
 instructions TEXT NOT NULL DEFAULT '', checkout_url TEXT NOT NULL DEFAULT '',
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)), requires_prepaid INTEGER NOT NULL DEFAULT 0 CHECK(requires_prepaid IN (0,1)), sort_order INTEGER NOT NULL DEFAULT 0,
 created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS products (
 id INTEGER PRIMARY KEY, name TEXT NOT NULL, english TEXT NOT NULL, category TEXT NOT NULL,
 price INTEGER NOT NULL CHECK(price >= 0), cost INTEGER NOT NULL DEFAULT 0 CHECK(cost >= 0), wholesale_price INTEGER NOT NULL DEFAULT 0 CHECK(wholesale_price>=0), stock INTEGER NOT NULL CHECK(stock >= 0),
 image INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1,
 generic_name TEXT NOT NULL DEFAULT '', brand TEXT NOT NULL DEFAULT '', strength TEXT NOT NULL DEFAULT '', dosage_form TEXT NOT NULL DEFAULT '',
 package_size TEXT NOT NULL DEFAULT '', manufacturer TEXT NOT NULL DEFAULT '', registration_no TEXT NOT NULL DEFAULT '', barcode TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL REFERENCES users(id),
 agent_id INTEGER REFERENCES users(id), kind TEXT NOT NULL CHECK(kind IN ('catalog','request')),
 name TEXT NOT NULL, phone TEXT NOT NULL, address TEXT NOT NULL, request TEXT NOT NULL DEFAULT '',
 latitude REAL, longitude REAL,
 total INTEGER NOT NULL CHECK(total >= 0), payment_method_id INTEGER REFERENCES payment_methods(id), wholesale INTEGER NOT NULL DEFAULT 0 CHECK(wholesale IN (0,1)), state TEXT NOT NULL DEFAULT 'pending'
 CHECK(state IN ('pending','ready','assigned','delivering','delivered','cancelled')),
 created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS order_items (
 order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER NOT NULL REFERENCES products(id),
 name TEXT NOT NULL, unit_price INTEGER NOT NULL CHECK(unit_price >= 0), unit_cost INTEGER NOT NULL DEFAULT 0 CHECK(unit_cost >= 0), quantity INTEGER NOT NULL CHECK(quantity > 0),
 PRIMARY KEY(order_id, product_id)
);
CREATE TABLE IF NOT EXISTS prescriptions (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id), mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg')),
 image BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
 method_id INTEGER NOT NULL REFERENCES payment_methods(id),
 amount INTEGER NOT NULL CHECK(amount > 0), reference TEXT NOT NULL DEFAULT '',
 proof_mime TEXT NOT NULL DEFAULT '', proof_image BLOB,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','rejected')),
 created TEXT NOT NULL DEFAULT (datetime('now')), verified_at TEXT,
 verified_by INTEGER REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS payments_by_order ON payments(order_id,id);
CREATE INDEX IF NOT EXISTS payments_by_status ON payments(status,id);
CREATE TABLE IF NOT EXISTS order_events (
 id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id),
 actor_id INTEGER NOT NULL REFERENCES users(id), state TEXT NOT NULL, created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS categories (
 id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
 parent_id INTEGER REFERENCES categories(id) ON DELETE RESTRICT,
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS categories_by_parent ON categories(parent_id,active,name);
CREATE TABLE IF NOT EXISTS ledger_entries (
 id INTEGER PRIMARY KEY, type TEXT NOT NULL CHECK(type IN ('income','expense')),
 category TEXT NOT NULL, description TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount > 0),
 order_id INTEGER REFERENCES orders(id), payment_id INTEGER UNIQUE REFERENCES payments(id),
 created_by INTEGER NOT NULL REFERENCES users(id),
 created TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS app_settings (
 setting_key TEXT PRIMARY KEY, setting_value TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS notifications (
 id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
 channel TEXT NOT NULL CHECK(channel IN ('inapp','whatsapp','sms')),
 event TEXT NOT NULL, body TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')),
 attempts INTEGER NOT NULL DEFAULT 0, error TEXT NOT NULL DEFAULT '',
 created TEXT NOT NULL DEFAULT (datetime('now')), sent_at TEXT
);
CREATE INDEX IF NOT EXISTS notifications_by_user ON notifications(user_id,created,id);
CREATE INDEX IF NOT EXISTS notifications_outbox ON notifications(channel,status,id);
CREATE INDEX IF NOT EXISTS ledger_by_date ON ledger_entries(created,type,id);
CREATE UNIQUE INDEX IF NOT EXISTS ledger_order_type_once ON ledger_entries(order_id,type) WHERE order_id IS NOT NULL AND payment_id IS NULL;
CREATE INDEX IF NOT EXISTS orders_by_customer ON orders(customer_id,id);
CREATE INDEX IF NOT EXISTS orders_by_agent ON orders(agent_id,id);
