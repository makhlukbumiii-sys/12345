import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  db,
  initDatabase,
  hashPassword,
  verifyPassword,
  recalculateCustomerSegment,
} from './server/db.ts';

initDatabase();

const app = express();
app.use(express.json({ limit: '2mb' }));

interface AuthActor {
  actorType: 'customer' | 'employee';
  actorId: number;
  token: string;
}

interface AuthedRequest extends Request {
  auth?: AuthActor;
}

function createSession(actorType: 'customer' | 'employee', actorId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare(
    `INSERT INTO sessions (token, actor_type, actor_id, expires_at)
     VALUES (?, ?, ?, datetime('now', '+7 days'))`
  ).run(token, actorType, actorId);
  return token;
}

function getAuthFromHeader(req: Request): AuthActor | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  if (!token) return null;

  const row = db
    .prepare(
      `SELECT token, actor_type, actor_id
       FROM sessions
       WHERE token = ? AND expires_at > datetime('now')`
    )
    .get(token) as { token: string; actor_type: 'customer' | 'employee'; actor_id: number } | undefined;

  if (!row) return null;
  return { actorType: row.actor_type, actorId: row.actor_id, token: row.token };
}

function requireCustomer(req: AuthedRequest, res: Response, next: NextFunction): void {
  const auth = getAuthFromHeader(req);
  if (!auth) {
    res.status(401).json({ error: 'Silakan login sebagai pelanggan terlebih dahulu.' });
    return;
  }
  if (auth.actorType !== 'customer') {
    res.status(403).json({ error: 'Akses ditolak. Endpoint ini khusus pelanggan.' });
    return;
  }
  req.auth = auth;
  next();
}

function requireEmployee(req: AuthedRequest, res: Response, next: NextFunction): void {
  const auth = getAuthFromHeader(req);
  if (!auth) {
    res.status(401).json({ error: 'Silakan login sebagai karyawan terlebih dahulu.' });
    return;
  }
  if (auth.actorType !== 'employee') {
    res.status(403).json({ error: 'Akses ditolak. Halaman CRM hanya dapat diakses oleh karyawan berwenang.' });
    return;
  }
  req.auth = auth;
  next();
}

function sanitizeCustomerRow(row: Record<string, unknown> | undefined) {
  if (!row) return null;
  const copy = { ...row };
  delete copy.password_hash;
  delete copy.verification_code;
  delete copy.reset_token;
  return copy;
}

function sanitizeEmployeeRow(row: Record<string, unknown> | undefined) {
  if (!row) return null;
  const copy = { ...row };
  delete copy.password_hash;
  return copy;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomInt(1000, 9999);
  return `GC-${y}${m}${d}-${rand}`;
}

// ======================= AUTH ROUTES =======================

app.get('/api/auth/me', (req: Request, res: Response) => {
  const auth = getAuthFromHeader(req);
  if (!auth) {
    res.json({ actorType: null, user: null });
    return;
  }
  if (auth.actorType === 'customer') {
    const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(auth.actorId) as
      | Record<string, unknown>
      | undefined;
    res.json({ actorType: 'customer', user: sanitizeCustomerRow(cust) });
    return;
  }
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(auth.actorId) as
    | Record<string, unknown>
    | undefined;
  res.json({ actorType: 'employee', user: sanitizeEmployeeRow(emp) });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const auth = getAuthFromHeader(req);
  if (auth) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(auth.token);
  }
  res.json({ ok: true });
});

app.post('/api/auth/customer/register', (req: Request, res: Response) => {
  const { name, username, email, phone, password, skin_type } = req.body ?? {};
  if (
    typeof name !== 'string' ||
    typeof username !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string'
  ) {
    res.status(400).json({ error: 'Nama, username, email, dan password wajib diisi.' });
    return;
  }
  const cleanName = name.trim();
  const cleanUsername = username.trim().toLowerCase();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
  const cleanSkinType = typeof skin_type === 'string' && skin_type.trim() ? skin_type.trim() : 'Normal';

  if (cleanName.length < 2 || cleanUsername.length < 3 || !cleanEmail.includes('@') || password.length < 6) {
    res.status(400).json({ error: 'Pastikan data valid dan password minimal 6 karakter.' });
    return;
  }

  const existing = db
    .prepare('SELECT id FROM customers WHERE lower(email) = ? OR lower(username) = ?')
    .get(cleanEmail, cleanUsername);
  if (existing) {
    res.status(409).json({ error: 'Email atau username sudah terdaftar.' });
    return;
  }

  const verificationCode = String(crypto.randomInt(100000, 999999));
  const info = db
    .prepare(
      `INSERT INTO customers (name, username, email, phone, password_hash, skin_type, is_verified, verification_code, segment, status)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, 'New Customer', 'Aktif')`
    )
    .run(cleanName, cleanUsername, cleanEmail, cleanPhone, hashPassword(password), cleanSkinType, verificationCode);

  const customerId = Number(info.lastInsertRowid);
  const token = createSession('customer', customerId);
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as Record<string, unknown>;

  res.status(201).json({
    token,
    customer: sanitizeCustomerRow(customer),
    verificationCodePreview: verificationCode,
  });
});

app.post('/api/auth/customer/verify', requireCustomer, (req: AuthedRequest, res: Response) => {
  const { code } = req.body ?? {};
  if (typeof code !== 'string' || !code.trim()) {
    res.status(400).json({ error: 'Masukkan kode verifikasi 6 digit.' });
    return;
  }
  const cust = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.auth!.actorId) as
    | { id: number; verification_code: string; is_verified: number }
    | undefined;
  if (!cust) {
    res.status(404).json({ error: 'Akun tidak ditemukan.' });
    return;
  }
  if (cust.is_verified === 1) {
    res.json({ ok: true, message: 'Akun sudah terverifikasi.' });
    return;
  }
  if (cust.verification_code !== code.trim()) {
    res.status(400).json({ error: 'Kode verifikasi tidak sesuai.' });
    return;
  }
  db.prepare("UPDATE customers SET is_verified = 1, verification_code = '' WHERE id = ?").run(cust.id);
  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(cust.id) as Record<string, unknown>;
  res.json({ ok: true, customer: sanitizeCustomerRow(updated) });
});

app.post('/api/auth/customer/resend-verification', requireCustomer, (req: AuthedRequest, res: Response) => {
  const code = String(crypto.randomInt(100000, 999999));
  db.prepare('UPDATE customers SET verification_code = ? WHERE id = ?').run(code, req.auth!.actorId);
  res.json({ ok: true, verificationCodePreview: code });
});

app.post('/api/auth/customer/login', (req: Request, res: Response) => {
  const { identifier, password } = req.body ?? {};
  if (typeof identifier !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Email/username dan password wajib diisi.' });
    return;
  }
  const cleanId = identifier.trim().toLowerCase();
  const cust = db
    .prepare('SELECT * FROM customers WHERE lower(email) = ? OR lower(username) = ?')
    .get(cleanId, cleanId) as (Record<string, unknown> & { id: number; password_hash: string; status: string }) | undefined;

  if (!cust || !verifyPassword(password, cust.password_hash)) {
    res.status(401).json({ error: 'Email/username atau password salah.' });
    return;
  }
  if (cust.status === 'Nonaktif') {
    res.status(403).json({ error: 'Akun pelanggan ini sedang dinonaktifkan. Hubungi Customer Service.' });
    return;
  }

  recalculateCustomerSegment(cust.id);
  const refreshed = db.prepare('SELECT * FROM customers WHERE id = ?').get(cust.id) as Record<string, unknown>;
  const token = createSession('customer', cust.id);
  res.json({ token, customer: sanitizeCustomerRow(refreshed) });
});

app.post('/api/auth/customer/forgot-password', (req: Request, res: Response) => {
  const { identifier } = req.body ?? {};
  if (typeof identifier !== 'string' || !identifier.trim()) {
    res.status(400).json({ error: 'Masukkan email atau username terdaftar.' });
    return;
  }
  const cleanId = identifier.trim().toLowerCase();
  const cust = db
    .prepare('SELECT id FROM customers WHERE lower(email) = ? OR lower(username) = ?')
    .get(cleanId, cleanId) as { id: number } | undefined;

  if (!cust) {
    res.status(404).json({ error: 'Akun dengan email/username tersebut tidak ditemukan.' });
    return;
  }

  const resetCode = String(crypto.randomInt(100000, 999999));
  db.prepare('UPDATE customers SET reset_token = ? WHERE id = ?').run(resetCode, cust.id);
  res.json({
    ok: true,
    message: 'Kode reset password telah dibuat.',
    resetCodePreview: resetCode,
  });
});

app.post('/api/auth/customer/reset-password', (req: Request, res: Response) => {
  const { identifier, resetCode, newPassword } = req.body ?? {};
  if (
    typeof identifier !== 'string' ||
    typeof resetCode !== 'string' ||
    typeof newPassword !== 'string' ||
    newPassword.length < 6
  ) {
    res.status(400).json({ error: 'Lengkapi data dan pastikan password baru minimal 6 karakter.' });
    return;
  }
  const cleanId = identifier.trim().toLowerCase();
  const cust = db
    .prepare('SELECT id, reset_token FROM customers WHERE lower(email) = ? OR lower(username) = ?')
    .get(cleanId, cleanId) as { id: number; reset_token: string } | undefined;

  if (!cust || !cust.reset_token || cust.reset_token !== resetCode.trim()) {
    res.status(400).json({ error: 'Kode reset password tidak valid.' });
    return;
  }
  db.prepare("UPDATE customers SET password_hash = ?, reset_token = '' WHERE id = ?").run(
    hashPassword(newPassword),
    cust.id
  );
  res.json({ ok: true, message: 'Password berhasil diperbarui. Silakan login kembali.' });
});

app.post('/api/auth/employee/login', (req: Request, res: Response) => {
  const { username, password } = req.body ?? {};
  if (typeof username !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Username dan password karyawan wajib diisi.' });
    return;
  }
  const emp = db
    .prepare('SELECT * FROM employees WHERE lower(username) = ?')
    .get(username.trim().toLowerCase()) as
    | (Record<string, unknown> & { id: number; password_hash: string })
    | undefined;

  if (!emp || !verifyPassword(password, emp.password_hash)) {
    res.status(401).json({ error: 'Username atau password karyawan tidak valid.' });
    return;
  }
  const token = createSession('employee', emp.id);
  res.json({ token, employee: sanitizeEmployeeRow(emp) });
});

// ======================= PUBLIC STOREFRONT ROUTES =======================

app.get('/api/store/bootstrap', (req: Request, res: Response) => {
  const categories = db.prepare('SELECT * FROM categories ORDER BY display_order ASC, id ASC').all();
  const products = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug,
        COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id), 4.9) as avg_rating,
        (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) as review_count
       FROM products p
       JOIN categories c ON p.category_id = c.id
       ORDER BY p.is_featured DESC, p.sold_count DESC, p.id DESC`
    )
    .all();

  const promos = db
    .prepare('SELECT * FROM promos WHERE is_active = 1 ORDER BY id DESC')
    .all();

  const recentReviews = db
    .prepare(
      `SELECT r.*, c.name as customer_name, c.skin_type as customer_skin_type, p.name as product_name
       FROM reviews r
       JOIN customers c ON r.customer_id = c.id
       JOIN products p ON r.product_id = p.id
       ORDER BY r.created_at DESC
       LIMIT 12`
    )
    .all();

  res.json({ categories, products, promos, recentReviews });
});

app.get('/api/products/:id', (req: Request, res: Response) => {
  const productId = Number(req.params.id);
  if (!Number.isInteger(productId) || productId <= 0) {
    res.status(400).json({ error: 'ID produk tidak valid.' });
    return;
  }
  const product = db
    .prepare(
      `SELECT p.*, c.name as category_name, c.slug as category_slug,
        COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id), 4.9) as avg_rating,
        (SELECT COUNT(*) FROM reviews r WHERE r.product_id = p.id) as review_count
       FROM products p
       JOIN categories c ON p.category_id = c.id
       WHERE p.id = ?`
    )
    .get(productId);

  if (!product) {
    res.status(404).json({ error: 'Produk tidak ditemukan.' });
    return;
  }

  const reviews = db
    .prepare(
      `SELECT r.*, c.name as customer_name, c.skin_type as customer_skin_type
       FROM reviews r
       JOIN customers c ON r.customer_id = c.id
       WHERE r.product_id = ?
       ORDER BY r.created_at DESC`
    )
    .all(productId);

  res.json({ product, reviews });
});

// ======================= CUSTOMER ROUTES =======================

app.get('/api/customer/overview', requireCustomer, (req: AuthedRequest, res: Response) => {
  const custId = req.auth!.actorId;
  recalculateCustomerSegment(custId);
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(custId) as
    | (Record<string, unknown> & { skin_type: string; segment: string })
    | undefined;

  if (!customer) {
    res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    return;
  }

  const addresses = db
    .prepare('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC')
    .all(custId);

  const wishlistRows = db
    .prepare('SELECT product_id FROM wishlist WHERE customer_id = ?')
    .all(custId) as { product_id: number }[];
  const wishlistIds = wishlistRows.map((w) => w.product_id);

  const cartItems = db
    .prepare(
      `SELECT ci.product_id, ci.quantity, p.name, p.price, p.discount_percent, p.stock, p.image_url, c.name as category_name
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       JOIN categories c ON p.category_id = c.id
       WHERE ci.customer_id = ?
       ORDER BY ci.created_at DESC`
    )
    .all(custId);

  const ordersRaw = db
    .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
    .all(custId) as (Record<string, unknown> & { id: number; address_snapshot_json: string })[];

  const getOrderItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const getOrderReviews = db.prepare('SELECT product_id, rating, comment FROM reviews WHERE order_id = ? AND customer_id = ?');

  const orders = ordersRaw.map((o) => ({
    ...o,
    address: JSON.parse(o.address_snapshot_json || '{}'),
    items: getOrderItems.all(o.id),
    reviewedProductIds: (getOrderReviews.all(o.id, custId) as { product_id: number }[]).map((r) => r.product_id),
  }));

  const tickets = db
    .prepare('SELECT * FROM customer_tickets WHERE customer_id = ? ORDER BY created_at DESC')
    .all(custId);

  const loyaltyPrograms = db
    .prepare('SELECT * FROM loyalty_programs WHERE is_active = 1 ORDER BY min_points ASC')
    .all();

  // Personalized recommendations based on purchase history & skin type
  const purchasedRows = db
    .prepare(
      `SELECT DISTINCT oi.product_id, p.category_id
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       JOIN products p ON oi.product_id = p.id
       WHERE o.customer_id = ?`
    )
    .all(custId) as { product_id: number; category_id: number }[];

  const purchasedIds = new Set(purchasedRows.map((p) => p.product_id));
  const skinPattern = `%${customer.skin_type}%`;
  const allCandidates = db
    .prepare(
      `SELECT p.*, c.name as category_name,
        COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM reviews r WHERE r.product_id = p.id), 4.9) as avg_rating
       FROM products p
       JOIN categories c ON p.category_id = c.id
       WHERE p.stock > 0
       ORDER BY (CASE WHEN p.suitable_skin_types LIKE ? THEN 1 ELSE 0 END) DESC, p.sold_count DESC`
    )
    .all(skinPattern) as { id: number }[];

  const recommendations = allCandidates.filter((p) => !purchasedIds.has(p.id)).slice(0, 4);

  res.json({
    customer: sanitizeCustomerRow(customer),
    addresses,
    wishlistIds,
    cartItems,
    orders,
    tickets,
    loyaltyPrograms,
    recommendations,
  });
});

app.put('/api/customer/profile', requireCustomer, (req: AuthedRequest, res: Response) => {
  const { name, phone, skin_type } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Nama minimal 2 karakter.' });
    return;
  }
  db.prepare('UPDATE customers SET name = ?, phone = ?, skin_type = ? WHERE id = ?').run(
    name.trim(),
    typeof phone === 'string' ? phone.trim() : '',
    typeof skin_type === 'string' && skin_type.trim() ? skin_type.trim() : 'Normal',
    req.auth!.actorId
  );
  const updated = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.auth!.actorId) as Record<string, unknown>;
  res.json({ customer: sanitizeCustomerRow(updated) });
});

app.post('/api/customer/addresses', requireCustomer, (req: AuthedRequest, res: Response) => {
  const { label, recipient_name, phone, address_line, city, postal_code, is_default } = req.body ?? {};
  if (!label || !recipient_name || !phone || !address_line || !city || !postal_code) {
    res.status(400).json({ error: 'Semua kolom alamat wajib diisi.' });
    return;
  }
  const custId = req.auth!.actorId;
  const setDefault = Boolean(is_default) ? 1 : 0;
  const existingCount = (
    db.prepare('SELECT COUNT(*) as c FROM customer_addresses WHERE customer_id = ?').get(custId) as { c: number }
  ).c;
  const finalDefault = existingCount === 0 ? 1 : setDefault;

  if (finalDefault === 1) {
    db.prepare('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?').run(custId);
  }
  const info = db
    .prepare(
      `INSERT INTO customer_addresses (customer_id, label, recipient_name, phone, address_line, city, postal_code, is_default)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      custId,
      String(label).trim(),
      String(recipient_name).trim(),
      String(phone).trim(),
      String(address_line).trim(),
      String(city).trim(),
      String(postal_code).trim(),
      finalDefault
    );
  const addresses = db
    .prepare('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC')
    .all(custId);
  res.status(201).json({ id: Number(info.lastInsertRowid), addresses });
});

app.put('/api/customer/addresses/:id', requireCustomer, (req: AuthedRequest, res: Response) => {
  const addrId = Number(req.params.id);
  const custId = req.auth!.actorId;
  const { label, recipient_name, phone, address_line, city, postal_code, is_default } = req.body ?? {};
  const existing = db
    .prepare('SELECT id FROM customer_addresses WHERE id = ? AND customer_id = ?')
    .get(addrId, custId);
  if (!existing) {
    res.status(404).json({ error: 'Alamat tidak ditemukan.' });
    return;
  }
  const setDefault = Boolean(is_default) ? 1 : 0;
  if (setDefault === 1) {
    db.prepare('UPDATE customer_addresses SET is_default = 0 WHERE customer_id = ?').run(custId);
  }
  db.prepare(
    `UPDATE customer_addresses
     SET label = ?, recipient_name = ?, phone = ?, address_line = ?, city = ?, postal_code = ?, is_default = ?
     WHERE id = ? AND customer_id = ?`
  ).run(
    String(label).trim(),
    String(recipient_name).trim(),
    String(phone).trim(),
    String(address_line).trim(),
    String(city).trim(),
    String(postal_code).trim(),
    setDefault,
    addrId,
    custId
  );
  const addresses = db
    .prepare('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC')
    .all(custId);
  res.json({ addresses });
});

app.delete('/api/customer/addresses/:id', requireCustomer, (req: AuthedRequest, res: Response) => {
  const addrId = Number(req.params.id);
  const custId = req.auth!.actorId;
  db.prepare('DELETE FROM customer_addresses WHERE id = ? AND customer_id = ?').run(addrId, custId);
  const addresses = db
    .prepare('SELECT * FROM customer_addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC')
    .all(custId);
  res.json({ addresses });
});

app.post('/api/customer/wishlist/toggle', requireCustomer, (req: AuthedRequest, res: Response) => {
  const productId = Number(req.body?.productId);
  const custId = req.auth!.actorId;
  if (!Number.isInteger(productId) || productId <= 0) {
    res.status(400).json({ error: 'Produk tidak valid.' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM wishlist WHERE customer_id = ? AND product_id = ?')
    .get(custId, productId);
  if (existing) {
    db.prepare('DELETE FROM wishlist WHERE customer_id = ? AND product_id = ?').run(custId, productId);
  } else {
    db.prepare('INSERT OR IGNORE INTO wishlist (customer_id, product_id) VALUES (?, ?)').run(custId, productId);
  }
  recalculateCustomerSegment(custId);
  const rows = db.prepare('SELECT product_id FROM wishlist WHERE customer_id = ?').all(custId) as { product_id: number }[];
  res.json({ wishlistIds: rows.map((r) => r.product_id) });
});

app.post('/api/customer/cart/add', requireCustomer, (req: AuthedRequest, res: Response) => {
  const productId = Number(req.body?.productId);
  const quantity = Math.max(1, Number(req.body?.quantity || 1));
  const custId = req.auth!.actorId;
  const prod = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(productId) as
    | { id: number; stock: number }
    | undefined;
  if (!prod) {
    res.status(404).json({ error: 'Produk tidak ditemukan.' });
    return;
  }
  const existing = db
    .prepare('SELECT quantity FROM cart_items WHERE customer_id = ? AND product_id = ?')
    .get(custId, productId) as { quantity: number } | undefined;

  const newQty = Math.min(prod.stock, (existing?.quantity ?? 0) + quantity);
  if (newQty <= 0) {
    res.status(400).json({ error: 'Stok produk sedang habis.' });
    return;
  }
  if (existing) {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE customer_id = ? AND product_id = ?').run(
      newQty,
      custId,
      productId
    );
  } else {
    db.prepare('INSERT INTO cart_items (customer_id, product_id, quantity) VALUES (?, ?, ?)').run(
      custId,
      productId,
      newQty
    );
  }
  recalculateCustomerSegment(custId);
  const cartItems = db
    .prepare(
      `SELECT ci.product_id, ci.quantity, p.name, p.price, p.discount_percent, p.stock, p.image_url, c.name as category_name
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       JOIN categories c ON p.category_id = c.id
       WHERE ci.customer_id = ?`
    )
    .all(custId);
  res.json({ cartItems });
});

app.post('/api/customer/cart/sync', requireCustomer, (req: AuthedRequest, res: Response) => {
  const items = Array.isArray(req.body?.items) ? req.body.items : [];
  const custId = req.auth!.actorId;
  for (const item of items) {
    const pid = Number(item?.productId);
    const qty = Math.max(1, Number(item?.quantity || 1));
    if (!Number.isInteger(pid) || pid <= 0) continue;
    const prod = db.prepare('SELECT stock FROM products WHERE id = ?').get(pid) as { stock: number } | undefined;
    if (!prod || prod.stock <= 0) continue;
    const existing = db
      .prepare('SELECT quantity FROM cart_items WHERE customer_id = ? AND product_id = ?')
      .get(custId, pid) as { quantity: number } | undefined;
    const mergedQty = Math.min(prod.stock, (existing?.quantity ?? 0) + qty);
    if (existing) {
      db.prepare('UPDATE cart_items SET quantity = ? WHERE customer_id = ? AND product_id = ?').run(
        mergedQty,
        custId,
        pid
      );
    } else {
      db.prepare('INSERT INTO cart_items (customer_id, product_id, quantity) VALUES (?, ?, ?)').run(
        custId,
        pid,
        mergedQty
      );
    }
  }
  recalculateCustomerSegment(custId);
  const cartItems = db
    .prepare(
      `SELECT ci.product_id, ci.quantity, p.name, p.price, p.discount_percent, p.stock, p.image_url, c.name as category_name
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       JOIN categories c ON p.category_id = c.id
       WHERE ci.customer_id = ?`
    )
    .all(custId);
  res.json({ cartItems });
});

app.put('/api/customer/cart/:productId', requireCustomer, (req: AuthedRequest, res: Response) => {
  const productId = Number(req.params.productId);
  const quantity = Number(req.body?.quantity);
  const custId = req.auth!.actorId;
  if (!Number.isInteger(quantity) || quantity < 1) {
    db.prepare('DELETE FROM cart_items WHERE customer_id = ? AND product_id = ?').run(custId, productId);
  } else {
    const prod = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId) as { stock: number } | undefined;
    const clamped = prod ? Math.min(prod.stock, quantity) : quantity;
    db.prepare('UPDATE cart_items SET quantity = ? WHERE customer_id = ? AND product_id = ?').run(
      clamped,
      custId,
      productId
    );
  }
  const cartItems = db
    .prepare(
      `SELECT ci.product_id, ci.quantity, p.name, p.price, p.discount_percent, p.stock, p.image_url, c.name as category_name
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       JOIN categories c ON p.category_id = c.id
       WHERE ci.customer_id = ?`
    )
    .all(custId);
  res.json({ cartItems });
});

app.delete('/api/customer/cart/:productId', requireCustomer, (req: AuthedRequest, res: Response) => {
  const productId = Number(req.params.productId);
  const custId = req.auth!.actorId;
  db.prepare('DELETE FROM cart_items WHERE customer_id = ? AND product_id = ?').run(custId, productId);
  const cartItems = db
    .prepare(
      `SELECT ci.product_id, ci.quantity, p.name, p.price, p.discount_percent, p.stock, p.image_url, c.name as category_name
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       JOIN categories c ON p.category_id = c.id
       WHERE ci.customer_id = ?`
    )
    .all(custId);
  res.json({ cartItems });
});

app.post('/api/customer/orders/checkout', requireCustomer, (req: AuthedRequest, res: Response) => {
  const custId = req.auth!.actorId;
  const { addressId, paymentMethod, shippingCourier, voucherCode, notes, payImmediately } = req.body ?? {};

  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(custId) as
    | { id: number; segment: string; loyalty_points: number }
    | undefined;
  if (!customer) {
    res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    return;
  }

  const address = db
    .prepare('SELECT * FROM customer_addresses WHERE id = ? AND customer_id = ?')
    .get(Number(addressId), custId) as Record<string, unknown> | undefined;
  if (!address) {
    res.status(400).json({ error: 'Pilih alamat pengiriman yang valid.' });
    return;
  }

  const cartRows = db
    .prepare(
      `SELECT ci.product_id, ci.quantity, p.name, p.price, p.discount_percent, p.stock, p.image_url
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       WHERE ci.customer_id = ?`
    )
    .all(custId) as {
    product_id: number;
    quantity: number;
    name: string;
    price: number;
    discount_percent: number;
    stock: number;
    image_url: string;
  }[];

  if (cartRows.length === 0) {
    res.status(400).json({ error: 'Keranjang belanja masih kosong.' });
    return;
  }

  for (const row of cartRows) {
    if (row.quantity > row.stock) {
      res.status(400).json({ error: `Stok "${row.name}" tidak mencukupi (tersisa ${row.stock}).` });
      return;
    }
  }

  const subtotal = cartRows.reduce((sum, item) => {
    const unitPrice = Math.round(item.price * (1 - (item.discount_percent || 0) / 100));
    return sum + unitPrice * item.quantity;
  }, 0);

  let discountAmount = 0;
  let appliedVoucher = '';
  if (typeof voucherCode === 'string' && voucherCode.trim()) {
    const code = voucherCode.trim().toUpperCase();
    const promo = db
      .prepare('SELECT * FROM promos WHERE upper(code) = ? AND is_active = 1')
      .get(code) as
      | {
          code: string;
          discount_type: 'percent' | 'fixed';
          discount_value: number;
          min_purchase: number;
          target_segment: string;
        }
      | undefined;

    if (!promo) {
      res.status(400).json({ error: `Kode voucher "${code}" tidak ditemukan atau tidak aktif.` });
      return;
    }
    if (promo.target_segment !== 'Semua' && promo.target_segment !== customer.segment) {
      res.status(400).json({
        error: `Voucher "${code}" khusus untuk segmen ${promo.target_segment}.`,
      });
      return;
    }
    if (subtotal < promo.min_purchase) {
      res.status(400).json({
        error: `Minimal belanja untuk voucher ${code} adalah Rp ${promo.min_purchase.toLocaleString('id-ID')}.`,
      });
      return;
    }
    appliedVoucher = promo.code;
    discountAmount =
      promo.discount_type === 'percent'
        ? Math.round((subtotal * promo.discount_value) / 100)
        : Math.min(subtotal, promo.discount_value);
  }

  const courier = typeof shippingCourier === 'string' && shippingCourier.trim() ? shippingCourier.trim() : 'GlowExpress Reguler';
  const shippingCost = subtotal - discountAmount >= 250000 ? 0 : courier.includes('Instan') ? 25000 : 15000;
  const totalAmount = Math.max(0, subtotal - discountAmount + shippingCost);
  const method = typeof paymentMethod === 'string' && paymentMethod.trim() ? paymentMethod.trim() : 'QRIS / E-Wallet';

  const isCOD = method.toLowerCase().includes('cod');
  let orderStatus = 'Menunggu pembayaran';
  let paymentStatus = 'Belum dibayar';

  if (isCOD) {
    orderStatus = 'Pesanan diproses';
    paymentStatus = 'Bayar di Tempat';
  } else if (Boolean(payImmediately)) {
    orderStatus = 'Pembayaran berhasil';
    paymentStatus = 'Lunas';
  }

  const orderNumber = generateOrderNumber();

  const createTx = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO orders (
          order_number, customer_id, address_snapshot_json, subtotal, discount_amount, shipping_cost,
          total_amount, voucher_code, payment_method, payment_status, shipping_courier, order_status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        orderNumber,
        custId,
        JSON.stringify(address),
        subtotal,
        discountAmount,
        shippingCost,
        totalAmount,
        appliedVoucher,
        method,
        paymentStatus,
        courier,
        orderStatus,
        typeof notes === 'string' ? notes.trim() : ''
      );

    const orderId = Number(info.lastInsertRowid);
    const insertItem = db.prepare(
      `INSERT INTO order_items (order_id, product_id, product_name, product_image, unit_price, quantity, subtotal)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const updateStock = db.prepare(
      'UPDATE products SET stock = stock - ?, sold_count = sold_count + ? WHERE id = ?'
    );

    for (const item of cartRows) {
      const unitPrice = Math.round(item.price * (1 - (item.discount_percent || 0) / 100));
      insertItem.run(
        orderId,
        item.product_id,
        item.name,
        item.image_url,
        unitPrice,
        item.quantity,
        unitPrice * item.quantity
      );
      updateStock.run(item.quantity, item.quantity, item.product_id);
    }

    db.prepare('DELETE FROM cart_items WHERE customer_id = ?').run(custId);

    const earnedPoints = Math.max(10, Math.floor(totalAmount / 10000));
    db.prepare("UPDATE customers SET loyalty_points = loyalty_points + ?, last_order_at = datetime('now') WHERE id = ?").run(
      earnedPoints,
      custId
    );
    recalculateCustomerSegment(custId);

    return orderId;
  });

  const orderId = createTx();
  const createdOrder = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  res.status(201).json({ order: createdOrder, orderNumber });
});

app.put('/api/customer/orders/:id/pay', requireCustomer, (req: AuthedRequest, res: Response) => {
  const orderId = Number(req.params.id);
  const custId = req.auth!.actorId;
  const order = db
    .prepare('SELECT id, order_status FROM orders WHERE id = ? AND customer_id = ?')
    .get(orderId, custId) as { id: number; order_status: string } | undefined;

  if (!order) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }
  if (order.order_status !== 'Menunggu pembayaran') {
    res.status(400).json({ error: 'Pesanan ini tidak lagi menunggu pembayaran.' });
    return;
  }
  db.prepare(
    "UPDATE orders SET order_status = 'Pembayaran berhasil', payment_status = 'Lunas', updated_at = datetime('now') WHERE id = ?"
  ).run(orderId);
  res.json({ ok: true });
});

app.put('/api/customer/orders/:id/confirm-received', requireCustomer, (req: AuthedRequest, res: Response) => {
  const orderId = Number(req.params.id);
  const custId = req.auth!.actorId;
  const order = db
    .prepare('SELECT id, order_status FROM orders WHERE id = ? AND customer_id = ?')
    .get(orderId, custId) as { id: number; order_status: string } | undefined;

  if (!order) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }
  if (order.order_status !== 'Pesanan dikirim') {
    res.status(400).json({ error: 'Pesanan hanya dapat diselesaikan setelah berstatus dikirim.' });
    return;
  }
  db.prepare(
    "UPDATE orders SET order_status = 'Pesanan selesai', payment_status = 'Lunas', updated_at = datetime('now') WHERE id = ?"
  ).run(orderId);
  recalculateCustomerSegment(custId);
  res.json({ ok: true });
});

app.put('/api/customer/orders/:id/cancel', requireCustomer, (req: AuthedRequest, res: Response) => {
  const orderId = Number(req.params.id);
  const custId = req.auth!.actorId;
  const order = db
    .prepare('SELECT id, order_status FROM orders WHERE id = ? AND customer_id = ?')
    .get(orderId, custId) as { id: number; order_status: string } | undefined;

  if (!order) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }
  if (order.order_status !== 'Menunggu pembayaran') {
    res.status(400).json({ error: 'Pesanan yang sudah dibayar atau diproses hanya dapat dibatalkan oleh tim CS/karyawan.' });
    return;
  }

  const cancelTx = db.transaction(() => {
    const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(orderId) as {
      product_id: number;
      quantity: number;
    }[];
    const restoreStock = db.prepare('UPDATE products SET stock = stock + ?, sold_count = MAX(0, sold_count - ?) WHERE id = ?');
    for (const it of items) {
      restoreStock.run(it.quantity, it.quantity, it.product_id);
    }
    db.prepare(
      "UPDATE orders SET order_status = 'Pesanan dibatalkan', updated_at = datetime('now') WHERE id = ?"
    ).run(orderId);
    recalculateCustomerSegment(custId);
  });
  cancelTx();
  res.json({ ok: true });
});

app.post('/api/customer/reviews', requireCustomer, (req: AuthedRequest, res: Response) => {
  const custId = req.auth!.actorId;
  const { orderId, productId, rating, comment } = req.body ?? {};
  const ordId = Number(orderId);
  const prodId = Number(productId);
  const stars = Number(rating);

  if (!Number.isInteger(stars) || stars < 1 || stars > 5 || typeof comment !== 'string' || !comment.trim()) {
    res.status(400).json({ error: 'Berikan rating 1-5 bintang dan ulasan tertulis.' });
    return;
  }

  const order = db
    .prepare("SELECT id FROM orders WHERE id = ? AND customer_id = ? AND order_status = 'Pesanan selesai'")
    .get(ordId, custId);
  if (!order) {
    res.status(403).json({ error: 'Ulasan hanya dapat dikirim untuk pesanan Anda yang sudah selesai.' });
    return;
  }

  const orderedItem = db
    .prepare('SELECT id FROM order_items WHERE order_id = ? AND product_id = ?')
    .get(ordId, prodId);
  if (!orderedItem) {
    res.status(400).json({ error: 'Produk tidak terdapat dalam pesanan tersebut.' });
    return;
  }

  db.prepare(
    `INSERT INTO reviews (product_id, customer_id, order_id, rating, comment)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(order_id, product_id, customer_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment`
  ).run(prodId, custId, ordId, stars, comment.trim());

  res.status(201).json({ ok: true });
});

app.post('/api/customer/tickets', requireCustomer, (req: AuthedRequest, res: Response) => {
  const custId = req.auth!.actorId;
  const { orderNumber, type, subject, message } = req.body ?? {};
  const allowedTypes = ['Keluhan', 'Pertanyaan', 'Pengembalian Barang'];
  if (!allowedTypes.includes(type) || typeof subject !== 'string' || !subject.trim() || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Jenis layanan, subjek, dan pesan wajib diisi.' });
    return;
  }
  db.prepare(
    `INSERT INTO customer_tickets (customer_id, order_number, type, subject, message, status)
     VALUES (?, ?, ?, ?, ?, 'Terbuka')`
  ).run(
    custId,
    typeof orderNumber === 'string' ? orderNumber.trim() : '',
    type,
    subject.trim(),
    message.trim()
  );
  res.status(201).json({ ok: true });
});

function parseRoutineRow(row: {
  id: number;
  customer_id: number;
  title: string;
  skin_type: string;
  concerns_json: string;
  am_product_ids_json: string;
  pm_product_ids_json: string;
  created_at: string;
}) {
  const safeParse = <T>(raw: string, fallback: T): T => {
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  };
  return {
    id: row.id,
    customer_id: row.customer_id,
    title: row.title,
    skin_type: row.skin_type,
    concerns: safeParse<string[]>(row.concerns_json, []),
    am_product_ids: safeParse<number[]>(row.am_product_ids_json, []),
    pm_product_ids: safeParse<number[]>(row.pm_product_ids_json, []),
    created_at: row.created_at,
  };
}

function getCustomerRoutines(customerId: number) {
  const rows = db
    .prepare('SELECT * FROM saved_routines WHERE customer_id = ? ORDER BY id DESC')
    .all(customerId) as {
    id: number;
    customer_id: number;
    title: string;
    skin_type: string;
    concerns_json: string;
    am_product_ids_json: string;
    pm_product_ids_json: string;
    created_at: string;
  }[];
  return rows.map(parseRoutineRow);
}

app.get('/api/customer/routines', requireCustomer, (req: AuthedRequest, res: Response) => {
  const routines = getCustomerRoutines(req.auth!.actorId);
  res.json({ routines });
});

app.post('/api/customer/routines', requireCustomer, (req: AuthedRequest, res: Response) => {
  const custId = req.auth!.actorId;
  const { title, skinType, concerns, amProductIds, pmProductIds } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim() || typeof skinType !== 'string' || !skinType.trim()) {
    res.status(400).json({ error: 'Judul rutinitas dan jenis kulit wajib diisi.' });
    return;
  }
  const cleanConcerns = Array.isArray(concerns)
    ? concerns.filter((c): c is string => typeof c === 'string' && c.trim().length > 0).slice(0, 10)
    : [];
  const cleanAmIds = Array.isArray(amProductIds)
    ? amProductIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)
    : [];
  const cleanPmIds = Array.isArray(pmProductIds)
    ? pmProductIds.map(Number).filter((id) => Number.isInteger(id) && id > 0)
    : [];

  if (cleanAmIds.length === 0 && cleanPmIds.length === 0) {
    res.status(400).json({ error: 'Rutinitas harus memiliki minimal satu produk.' });
    return;
  }

  const info = db
    .prepare(
      `INSERT INTO saved_routines (customer_id, title, skin_type, concerns_json, am_product_ids_json, pm_product_ids_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      custId,
      title.trim(),
      skinType.trim(),
      JSON.stringify(cleanConcerns),
      JSON.stringify(cleanAmIds),
      JSON.stringify(cleanPmIds)
    );

  res.status(201).json({
    id: Number(info.lastInsertRowid),
    routines: getCustomerRoutines(custId),
  });
});

app.delete('/api/customer/routines/:id', requireCustomer, (req: AuthedRequest, res: Response) => {
  const custId = req.auth!.actorId;
  const routineId = Number(req.params.id);
  const existing = db
    .prepare('SELECT id FROM saved_routines WHERE id = ? AND customer_id = ?')
    .get(routineId, custId);
  if (!existing) {
    res.status(404).json({ error: 'Rutinitas tidak ditemukan.' });
    return;
  }
  db.prepare('DELETE FROM saved_routines WHERE id = ? AND customer_id = ?').run(routineId, custId);
  res.json({ routines: getCustomerRoutines(custId) });
});

// ======================= EMPLOYEE CRM ROUTES =======================

app.get('/api/crm/dashboard', requireEmployee, (req: AuthedRequest, res: Response) => {
  const totalCustomers = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
  const totalTransactions = (
    db.prepare("SELECT COUNT(*) as c FROM orders WHERE order_status != 'Pesanan dibatalkan'").get() as { c: number }
  ).c;
  const totalSales = (
    db
      .prepare("SELECT COALESCE(SUM(total_amount), 0) as s FROM orders WHERE order_status != 'Pesanan dibatalkan'")
      .get() as { s: number }
  ).s;
  const totalProductsSold = (
    db
      .prepare(
        `SELECT COALESCE(SUM(oi.quantity), 0) as q
         FROM order_items oi
         JOIN orders o ON oi.order_id = o.id
         WHERE o.order_status != 'Pesanan dibatalkan'`
      )
      .get() as { q: number }
  ).q;
  const processingOrders = (
    db
      .prepare(
        "SELECT COUNT(*) as c FROM orders WHERE order_status IN ('Menunggu pembayaran', 'Pembayaran berhasil', 'Pesanan diproses', 'Pesanan dikirim')"
      )
      .get() as { c: number }
  ).c;
  const newCustomers = (
    db
      .prepare("SELECT COUNT(*) as c FROM customers WHERE segment = 'New Customer' OR created_at >= datetime('now', '-30 days')")
      .get() as { c: number }
  ).c;

  // Daily series (last 10 distinct order days or date buckets)
  const dailySeries = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as label,
        COALESCE(SUM(total_amount), 0) as revenue,
        COUNT(*) as orders
       FROM orders
       WHERE order_status != 'Pesanan dibatalkan'
       GROUP BY substr(created_at, 1, 10)
       ORDER BY label ASC
       LIMIT 14`
    )
    .all();

  const weeklySeries = db
    .prepare(
      `SELECT strftime('%Y-W%W', created_at) as label,
        COALESCE(SUM(total_amount), 0) as revenue,
        COUNT(*) as orders
       FROM orders
       WHERE order_status != 'Pesanan dibatalkan'
       GROUP BY strftime('%Y-W%W', created_at)
       ORDER BY label ASC
       LIMIT 8`
    )
    .all();

  const monthlySeries = db
    .prepare(
      `SELECT strftime('%Y-%m', created_at) as label,
        COALESCE(SUM(total_amount), 0) as revenue,
        COUNT(*) as orders
       FROM orders
       WHERE order_status != 'Pesanan dibatalkan'
       GROUP BY strftime('%Y-%m', created_at)
       ORDER BY label ASC
       LIMIT 12`
    )
    .all();

  const segmentCounts = db
    .prepare('SELECT segment, COUNT(*) as count FROM customers GROUP BY segment')
    .all();

  const recentOrders = db
    .prepare(
      `SELECT o.id, o.order_number, o.total_amount, o.order_status, o.payment_method, o.created_at, c.name as customer_name
       FROM orders o
       JOIN customers c ON o.customer_id = c.id
       ORDER BY o.created_at DESC
       LIMIT 6`
    )
    .all();

  const topProducts = db
    .prepare(
      `SELECT p.id, p.name, p.price, p.stock, p.sold_count, c.name as category_name
       FROM products p
       JOIN categories c ON p.category_id = c.id
       ORDER BY p.sold_count DESC
       LIMIT 5`
    )
    .all();

  res.json({
    metrics: {
      totalCustomers,
      totalTransactions,
      totalSales,
      totalProductsSold,
      processingOrders,
      newCustomers,
    },
    charts: {
      daily: dailySeries,
      weekly: weeklySeries,
      monthly: monthlySeries,
    },
    segmentCounts,
    recentOrders,
    topProducts,
  });
});

app.get('/api/crm/customers', requireEmployee, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT c.id, c.name, c.username, c.email, c.phone, c.skin_type, c.is_verified, c.segment, c.status,
        c.loyalty_points, c.created_at, c.last_order_at,
        COUNT(CASE WHEN o.order_status != 'Pesanan dibatalkan' THEN 1 END) as order_count,
        COALESCE(SUM(CASE WHEN o.order_status != 'Pesanan dibatalkan' THEN o.total_amount ELSE 0 END), 0) as total_spent
       FROM customers c
       LEFT JOIN orders o ON c.id = o.customer_id
       GROUP BY c.id
       ORDER BY total_spent DESC, c.created_at DESC`
    )
    .all();
  res.json({ customers: rows });
});

app.get('/api/crm/customers/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const custId = Number(req.params.id);
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(custId) as Record<string, unknown> | undefined;
  if (!customer) {
    res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
    return;
  }
  const orders = db
    .prepare('SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC')
    .all(custId) as (Record<string, unknown> & { id: number })[];
  const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const enrichedOrders = orders.map((o) => ({ ...o, items: getItems.all(o.id) }));
  const addresses = db.prepare('SELECT * FROM customer_addresses WHERE customer_id = ?').all(custId);

  res.json({
    customer: sanitizeCustomerRow(customer),
    orders: enrichedOrders,
    addresses,
  });
});

app.put('/api/crm/customers/:id/status', requireEmployee, (req: AuthedRequest, res: Response) => {
  const custId = Number(req.params.id);
  const { status, segment } = req.body ?? {};
  if (typeof status === 'string' && ['Aktif', 'Nonaktif'].includes(status)) {
    db.prepare('UPDATE customers SET status = ? WHERE id = ?').run(status, custId);
  }
  if (
    typeof segment === 'string' &&
    ['New Customer', 'Regular Customer', 'Loyal Customer', 'Potential Customer', 'Inactive Customer'].includes(segment)
  ) {
    db.prepare('UPDATE customers SET segment = ? WHERE id = ?').run(segment, custId);
  }
  res.json({ ok: true });
});

app.post('/api/crm/segments/recalculate', requireEmployee, (_req: AuthedRequest, res: Response) => {
  const all = db.prepare('SELECT id FROM customers').all() as { id: number }[];
  for (const c of all) {
    recalculateCustomerSegment(c.id);
  }
  res.json({ ok: true, updatedCount: all.length });
});

app.get('/api/crm/orders', requireEmployee, (_req: AuthedRequest, res: Response) => {
  const ordersRaw = db
    .prepare(
      `SELECT o.*, c.name as customer_name, c.email as customer_email, c.phone as customer_phone, c.segment as customer_segment
       FROM orders o
       JOIN customers c ON o.customer_id = c.id
       ORDER BY o.created_at DESC`
    )
    .all() as (Record<string, unknown> & { id: number; address_snapshot_json: string })[];

  const getItems = db.prepare('SELECT * FROM order_items WHERE order_id = ?');
  const orders = ordersRaw.map((o) => ({
    ...o,
    address: JSON.parse(o.address_snapshot_json || '{}'),
    items: getItems.all(o.id),
  }));
  res.json({ orders });
});

app.put('/api/crm/orders/:id/status', requireEmployee, (req: AuthedRequest, res: Response) => {
  const orderId = Number(req.params.id);
  const { orderStatus, shippingCourier, trackingNumber, paymentStatus } = req.body ?? {};
  const allowedStatuses = [
    'Menunggu pembayaran',
    'Pembayaran berhasil',
    'Pesanan diproses',
    'Pesanan dikirim',
    'Pesanan selesai',
    'Pesanan dibatalkan',
  ];

  const existing = db
    .prepare('SELECT id, customer_id, order_status FROM orders WHERE id = ?')
    .get(orderId) as { id: number; customer_id: number; order_status: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    return;
  }

  if (typeof orderStatus !== 'string' || !allowedStatuses.includes(orderStatus)) {
    res.status(400).json({ error: 'Status pesanan tidak valid.' });
    return;
  }

  const tx = db.transaction(() => {
    // Restore stock if transitioning into cancelled
    if (orderStatus === 'Pesanan dibatalkan' && existing.order_status !== 'Pesanan dibatalkan') {
      const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?').all(orderId) as {
        product_id: number;
        quantity: number;
      }[];
      const restore = db.prepare('UPDATE products SET stock = stock + ?, sold_count = MAX(0, sold_count - ?) WHERE id = ?');
      for (const it of items) {
        restore.run(it.quantity, it.quantity, it.product_id);
      }
    }

    let nextPayStatus = typeof paymentStatus === 'string' && paymentStatus ? paymentStatus : undefined;
    if (!nextPayStatus) {
      if (['Pembayaran berhasil', 'Pesanan diproses', 'Pesanan dikirim', 'Pesanan selesai'].includes(orderStatus)) {
        nextPayStatus = 'Lunas';
      } else if (orderStatus === 'Pesanan dibatalkan') {
        nextPayStatus = 'Dibatalkan';
      }
    }

    db.prepare(
      `UPDATE orders
       SET order_status = ?,
           shipping_courier = COALESCE(NULLIF(?, ''), shipping_courier),
           tracking_number = COALESCE(?, tracking_number),
           payment_status = COALESCE(?, payment_status),
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      orderStatus,
      typeof shippingCourier === 'string' ? shippingCourier.trim() : '',
      typeof trackingNumber === 'string' ? trackingNumber.trim() : null,
      nextPayStatus ?? null,
      orderId
    );

    recalculateCustomerSegment(existing.customer_id);
  });

  tx();
  res.json({ ok: true });
});

app.post('/api/crm/products', requireEmployee, (req: AuthedRequest, res: Response) => {
  const {
    category_id,
    name,
    description,
    price,
    discount_percent,
    stock,
    key_ingredients,
    benefits,
    suitable_skin_types,
    how_to_use,
    image_url,
    is_featured,
    is_new,
  } = req.body ?? {};

  if (!category_id || !name || !price) {
    res.status(400).json({ error: 'Kategori, nama produk, dan harga wajib diisi.' });
    return;
  }

  const cleanSlug = `${slugify(String(name))}-${crypto.randomInt(100, 999)}`;
  const info = db
    .prepare(
      `INSERT INTO products (
        category_id, name, slug, description, price, discount_percent, stock,
        key_ingredients, benefits, suitable_skin_types, how_to_use, image_url, is_featured, is_new
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(category_id),
      String(name).trim(),
      cleanSlug,
      String(description || '').trim(),
      Math.max(1000, Number(price)),
      Math.min(90, Math.max(0, Number(discount_percent || 0))),
      Math.max(0, Number(stock || 0)),
      String(key_ingredients || '').trim(),
      String(benefits || '').trim(),
      String(suitable_skin_types || 'Semua Jenis Kulit').trim(),
      String(how_to_use || '').trim(),
      String(image_url || '/src/assets/images/skincare_serum_bottle_1796113693355.jpg').trim(),
      Boolean(is_featured) ? 1 : 0,
      Boolean(is_new) ? 1 : 0
    );

  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.put('/api/crm/products/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const prodId = Number(req.params.id);
  const {
    category_id,
    name,
    description,
    price,
    discount_percent,
    stock,
    key_ingredients,
    benefits,
    suitable_skin_types,
    how_to_use,
    image_url,
    is_featured,
    is_new,
  } = req.body ?? {};

  const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(prodId);
  if (!existing) {
    res.status(404).json({ error: 'Produk tidak ditemukan.' });
    return;
  }

  db.prepare(
    `UPDATE products
     SET category_id = ?, name = ?, description = ?, price = ?, discount_percent = ?, stock = ?,
         key_ingredients = ?, benefits = ?, suitable_skin_types = ?, how_to_use = ?, image_url = ?,
         is_featured = ?, is_new = ?
     WHERE id = ?`
  ).run(
    Number(category_id),
    String(name).trim(),
    String(description || '').trim(),
    Math.max(1000, Number(price)),
    Math.min(90, Math.max(0, Number(discount_percent || 0))),
    Math.max(0, Number(stock || 0)),
    String(key_ingredients || '').trim(),
    String(benefits || '').trim(),
    String(suitable_skin_types || 'Semua Jenis Kulit').trim(),
    String(how_to_use || '').trim(),
    String(image_url || '/src/assets/images/skincare_serum_bottle_1796113693355.jpg').trim(),
    Boolean(is_featured) ? 1 : 0,
    Boolean(is_new) ? 1 : 0,
    prodId
  );

  res.json({ ok: true });
});

app.delete('/api/crm/products/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const prodId = Number(req.params.id);
  const inOrders = db.prepare('SELECT COUNT(*) as c FROM order_items WHERE product_id = ?').get(prodId) as { c: number };
  if (inOrders.c > 0) {
    // Set stock to 0 instead of breaking historical order foreign keys
    db.prepare('UPDATE products SET stock = 0, is_featured = 0 WHERE id = ?').run(prodId);
    res.json({ ok: true, archived: true });
    return;
  }
  db.prepare('DELETE FROM products WHERE id = ?').run(prodId);
  res.json({ ok: true });
});

app.post('/api/crm/categories', requireEmployee, (req: AuthedRequest, res: Response) => {
  const { name, description } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim()) {
    res.status(400).json({ error: 'Nama kategori wajib diisi.' });
    return;
  }
  const cleanName = name.trim();
  const slug = slugify(cleanName);
  const maxOrder = (db.prepare('SELECT COALESCE(MAX(display_order), 0) as m FROM categories').get() as { m: number }).m;
  const info = db
    .prepare('INSERT INTO categories (name, slug, description, display_order) VALUES (?, ?, ?, ?)')
    .run(cleanName, slug, typeof description === 'string' ? description.trim() : '', maxOrder + 1);
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.delete('/api/crm/categories/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const catId = Number(req.params.id);
  const prodCount = (db.prepare('SELECT COUNT(*) as c FROM products WHERE category_id = ?').get(catId) as { c: number }).c;
  if (prodCount > 0) {
    res.status(400).json({ error: 'Kategori masih memiliki produk aktif. Pindahkan produk terlebih dahulu.' });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(catId);
  res.json({ ok: true });
});

app.get('/api/crm/marketing', requireEmployee, (_req: AuthedRequest, res: Response) => {
  const promos = db.prepare('SELECT * FROM promos ORDER BY id DESC').all();
  const campaigns = db.prepare('SELECT * FROM campaigns ORDER BY created_at DESC').all();
  const loyaltyPrograms = db.prepare('SELECT * FROM loyalty_programs ORDER BY min_points ASC').all();

  // Automated purchase-history recommendations per customer
  const customerRecommendations = db
    .prepare(
      `SELECT c.id, c.name, c.segment, c.skin_type,
        COUNT(DISTINCT o.id) as order_count,
        GROUP_CONCAT(DISTINCT oi.product_name) as bought_products
       FROM customers c
       LEFT JOIN orders o ON c.id = o.customer_id AND o.order_status != 'Pesanan dibatalkan'
       LEFT JOIN order_items oi ON o.id = oi.order_id
       GROUP BY c.id
       ORDER BY order_count DESC`
    )
    .all();

  res.json({ promos, campaigns, loyaltyPrograms, customerRecommendations });
});

app.post('/api/crm/promos', requireEmployee, (req: AuthedRequest, res: Response) => {
  const { code, title, description, discount_type, discount_value, min_purchase, target_segment, valid_until } =
    req.body ?? {};
  if (!code || !title || !discount_value) {
    res.status(400).json({ error: 'Kode, judul, dan nilai diskon wajib diisi.' });
    return;
  }
  const cleanCode = String(code).trim().toUpperCase();
  const exists = db.prepare('SELECT id FROM promos WHERE upper(code) = ?').get(cleanCode);
  if (exists) {
    res.status(409).json({ error: 'Kode promo sudah digunakan.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO promos (code, title, description, discount_type, discount_value, min_purchase, target_segment, is_active, valid_until)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`
    )
    .run(
      cleanCode,
      String(title).trim(),
      String(description || '').trim(),
      discount_type === 'fixed' ? 'fixed' : 'percent',
      Number(discount_value),
      Math.max(0, Number(min_purchase || 0)),
      String(target_segment || 'Semua').trim(),
      String(valid_until || '2026-12-31').trim()
    );
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.put('/api/crm/promos/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const promoId = Number(req.params.id);
  const { is_active } = req.body ?? {};
  db.prepare('UPDATE promos SET is_active = ? WHERE id = ?').run(Boolean(is_active) ? 1 : 0, promoId);
  res.json({ ok: true });
});

app.delete('/api/crm/promos/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const promoId = Number(req.params.id);
  db.prepare('DELETE FROM promos WHERE id = ?').run(promoId);
  res.json({ ok: true });
});

app.post('/api/crm/campaigns', requireEmployee, (req: AuthedRequest, res: Response) => {
  const { title, target_segment, channel, message, promo_code } = req.body ?? {};
  if (!title || !target_segment || !message) {
    res.status(400).json({ error: 'Judul kampanye, segmen target, dan pesan wajib diisi.' });
    return;
  }
  const targetCount =
    target_segment === 'Semua'
      ? (db.prepare('SELECT COUNT(*) as c FROM customers WHERE status = ?').get('Aktif') as { c: number }).c
      : (
          db
            .prepare('SELECT COUNT(*) as c FROM customers WHERE segment = ? AND status = ?')
            .get(String(target_segment), 'Aktif') as { c: number }
        ).c;

  const info = db
    .prepare(
      `INSERT INTO campaigns (title, target_segment, channel, message, promo_code, sent_count, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Terkirim')`
    )
    .run(
      String(title).trim(),
      String(target_segment).trim(),
      String(channel || 'Email & WhatsApp').trim(),
      String(message).trim(),
      String(promo_code || '').trim().toUpperCase(),
      targetCount
    );
  res.status(201).json({ id: Number(info.lastInsertRowid), sent_count: targetCount });
});

app.put('/api/crm/loyalty/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { name, min_points, discount_perk, description, is_active } = req.body ?? {};
  db.prepare(
    'UPDATE loyalty_programs SET name = ?, min_points = ?, discount_perk = ?, description = ?, is_active = ? WHERE id = ?'
  ).run(
    String(name).trim(),
    Math.max(0, Number(min_points || 0)),
    String(discount_perk).trim(),
    String(description || '').trim(),
    Boolean(is_active) ? 1 : 0,
    id
  );
  res.json({ ok: true });
});

app.get('/api/crm/cs', requireEmployee, (_req: AuthedRequest, res: Response) => {
  const tickets = db
    .prepare(
      `SELECT t.*, c.name as customer_name, c.email as customer_email, c.phone as customer_phone
       FROM customer_tickets t
       JOIN customers c ON t.customer_id = c.id
       ORDER BY CASE t.status WHEN 'Terbuka' THEN 1 WHEN 'Diproses' THEN 2 ELSE 3 END, t.created_at DESC`
    )
    .all();

  const reviews = db
    .prepare(
      `SELECT r.*, c.name as customer_name, c.skin_type as customer_skin_type, p.name as product_name
       FROM reviews r
       JOIN customers c ON r.customer_id = c.id
       JOIN products p ON r.product_id = p.id
       ORDER BY r.created_at DESC`
    )
    .all();

  res.json({ tickets, reviews });
});

app.put('/api/crm/tickets/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const ticketId = Number(req.params.id);
  const { status, employee_response } = req.body ?? {};
  if (!['Terbuka', 'Diproses', 'Selesai'].includes(status)) {
    res.status(400).json({ error: 'Status tiket tidak valid.' });
    return;
  }
  db.prepare(
    "UPDATE customer_tickets SET status = ?, employee_response = ?, updated_at = datetime('now') WHERE id = ?"
  ).run(status, typeof employee_response === 'string' ? employee_response.trim() : '', ticketId);
  res.json({ ok: true });
});

app.put('/api/crm/reviews/:id/reply', requireEmployee, (req: AuthedRequest, res: Response) => {
  const reviewId = Number(req.params.id);
  const { reply } = req.body ?? {};
  db.prepare('UPDATE reviews SET employee_reply = ? WHERE id = ?').run(
    typeof reply === 'string' ? reply.trim() : '',
    reviewId
  );
  res.json({ ok: true });
});

app.get('/api/crm/reports', requireEmployee, (_req: AuthedRequest, res: Response) => {
  const bestSellers = db
    .prepare(
      `SELECT p.id, p.name, c.name as category_name, p.price, p.discount_percent, p.stock, p.sold_count,
        COALESCE((SELECT SUM(oi.subtotal) FROM order_items oi JOIN orders o ON oi.order_id = o.id WHERE oi.product_id = p.id AND o.order_status != 'Pesanan dibatalkan'), 0) as revenue
       FROM products p
       JOIN categories c ON p.category_id = c.id
       ORDER BY p.sold_count DESC`
    )
    .all();

  const paymentBreakdown = db
    .prepare(
      `SELECT payment_method, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as total
       FROM orders
       WHERE order_status != 'Pesanan dibatalkan'
       GROUP BY payment_method
       ORDER BY total DESC`
    )
    .all();

  const segmentAnalysis = db
    .prepare(
      `SELECT c.segment, COUNT(DISTINCT c.id) as customer_count,
        COUNT(CASE WHEN o.order_status != 'Pesanan dibatalkan' THEN 1 END) as order_count,
        COALESCE(SUM(CASE WHEN o.order_status != 'Pesanan dibatalkan' THEN o.total_amount ELSE 0 END), 0) as total_revenue
       FROM customers c
       LEFT JOIN orders o ON c.id = o.customer_id
       GROUP BY c.segment`
    )
    .all();

  const skinTypeAnalysis = db
    .prepare(
      `SELECT c.skin_type, COUNT(DISTINCT c.id) as customer_count,
        COALESCE(SUM(CASE WHEN o.order_status != 'Pesanan dibatalkan' THEN o.total_amount ELSE 0 END), 0) as total_revenue
       FROM customers c
       LEFT JOIN orders o ON c.id = o.customer_id
       GROUP BY c.skin_type
       ORDER BY customer_count DESC`
    )
    .all();

  const newAndLoyalCustomers = db
    .prepare(
      `SELECT c.id, c.name, c.email, c.segment, c.loyalty_points, c.created_at,
        COALESCE(SUM(CASE WHEN o.order_status != 'Pesanan dibatalkan' THEN o.total_amount ELSE 0 END), 0) as total_spent
       FROM customers c
       LEFT JOIN orders o ON c.id = o.customer_id
       WHERE c.segment IN ('New Customer', 'Loyal Customer')
       GROUP BY c.id
       ORDER BY c.segment ASC, total_spent DESC`
    )
    .all();

  res.json({
    bestSellers,
    paymentBreakdown,
    segmentAnalysis,
    skinTypeAnalysis,
    newAndLoyalCustomers,
  });
});

app.put('/api/crm/account', requireEmployee, (req: AuthedRequest, res: Response) => {
  const empId = req.auth!.actorId;
  const { name, email, username, currentPassword, newPassword } = req.body ?? {};
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(empId) as
    | { id: number; username: string; password_hash: string }
    | undefined;

  if (!emp) {
    res.status(404).json({ error: 'Akun karyawan tidak ditemukan.' });
    return;
  }

  const nextName = typeof name === 'string' && name.trim() ? name.trim() : undefined;
  const nextEmail = typeof email === 'string' && email.trim() ? email.trim() : undefined;
  const nextUsername = typeof username === 'string' && username.trim().length >= 3 ? username.trim() : undefined;

  if (nextUsername && nextUsername.toLowerCase() !== emp.username.toLowerCase()) {
    const conflict = db
      .prepare('SELECT id FROM employees WHERE lower(username) = ? AND id != ?')
      .get(nextUsername.toLowerCase(), empId);
    if (conflict) {
      res.status(409).json({ error: 'Username tersebut sudah dipakai karyawan lain.' });
      return;
    }
  }

  let nextHash = emp.password_hash;
  if (typeof newPassword === 'string' && newPassword.length > 0) {
    if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, emp.password_hash)) {
      res.status(400).json({ error: 'Password saat ini tidak sesuai.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'Password baru minimal 6 karakter.' });
      return;
    }
    nextHash = hashPassword(newPassword);
  }

  db.prepare(
    `UPDATE employees
     SET name = COALESCE(?, name),
         email = COALESCE(?, email),
         username = COALESCE(?, username),
         password_hash = ?
     WHERE id = ?`
  ).run(nextName ?? null, nextEmail ?? null, nextUsername ?? null, nextHash, empId);

  const updated = db.prepare('SELECT * FROM employees WHERE id = ?').get(empId) as Record<string, unknown>;
  res.json({ ok: true, employee: sanitizeEmployeeRow(updated) });
});

// ======================= BEAUTY CLINIC CRM ROUTES =======================

app.get('/api/clinic/treatments', (_req: Request, res: Response) => {
  const treatments = db
    .prepare('SELECT * FROM clinic_treatments WHERE active = 1 ORDER BY id ASC')
    .all();
  res.json({ treatments });
});

app.post('/api/clinic/inquiry', (req: Request, res: Response) => {
  const { fullName, phone, instagramUsername, treatmentId, interestedTreatment, appointmentDate, appointmentTime, notes } =
    req.body ?? {};
  if (typeof fullName !== 'string' || !fullName.trim() || typeof phone !== 'string' || !phone.trim()) {
    res.status(400).json({ error: 'Nama lengkap dan nomor telepon wajib diisi.' });
    return;
  }

  let treatmentName = typeof interestedTreatment === 'string' ? interestedTreatment.trim() : '';
  const tId = Number(treatmentId);
  if (Number.isInteger(tId) && tId > 0) {
    const tr = db.prepare('SELECT id, name FROM clinic_treatments WHERE id = ?').get(tId) as
      | { id: number; name: string }
      | undefined;
    if (tr) treatmentName = tr.name;
  }
  if (!treatmentName) treatmentName = 'Konsultasi Kulit GlowCare';

  const hasAppointment = typeof appointmentDate === 'string' && appointmentDate.trim().length > 0 && Number.isInteger(tId) && tId > 0;
  const leadStatus = hasAppointment ? 'APPOINTMENT_BOOKED' : 'NEW_MESSAGE';

  const info = db
    .prepare(
      `INSERT INTO clinic_leads (full_name, phone, instagram_username, interested_treatment, source, status, notes)
       VALUES (?, ?, ?, ?, 'WEBSITE', ?, ?)`
    )
    .run(
      fullName.trim(),
      phone.trim(),
      typeof instagramUsername === 'string' ? instagramUsername.trim() : '',
      treatmentName,
      leadStatus,
      typeof notes === 'string' ? notes.trim() : ''
    );

  const leadId = Number(info.lastInsertRowid);
  if (hasAppointment) {
    db.prepare(
      `INSERT INTO clinic_appointments (lead_id, treatment_id, appointment_date, appointment_time, assigned_staff, status, note)
       VALUES (?, ?, ?, ?, 'Menunggu Penugasan Staff', 'SCHEDULED', ?)`
    ).run(
      leadId,
      tId,
      String(appointmentDate).trim(),
      typeof appointmentTime === 'string' && appointmentTime.trim() ? appointmentTime.trim() : '10:00',
      typeof notes === 'string' ? notes.trim() : ''
    );
  }

  res.status(201).json({ ok: true, leadId, booked: hasAppointment });
});

app.get('/api/crm/clinic/stats', requireEmployee, (_req: AuthedRequest, res: Response) => {
  const leads = db.prepare('SELECT * FROM clinic_leads ORDER BY created_at DESC').all() as {
    id: number;
    status: string;
    interested_treatment: string;
  }[];
  const totalLeads = leads.length;
  const pendingStatuses = new Set(['NEW_MESSAGE', 'INFO_SENT', 'WAITING_APPOINTMENT']);
  const convertedStatuses = new Set(['APPOINTMENT_BOOKED', 'COMPLETED']);

  const pendingLeads = leads.filter((l) => pendingStatuses.has(l.status)).length;
  const convertedLeads = leads.filter((l) => convertedStatuses.has(l.status)).length;
  const conversionRate = totalLeads > 0 ? Math.round((convertedLeads / totalLeads) * 100) : 0;

  const funnel: Record<string, number> = {
    NEW_MESSAGE: 0,
    INFO_SENT: 0,
    WAITING_APPOINTMENT: 0,
    APPOINTMENT_BOOKED: 0,
    NO_SHOW: 0,
    COMPLETED: 0,
  };
  const treatmentCounts: Record<string, number> = {};
  for (const l of leads) {
    if (l.status in funnel) funnel[l.status] += 1;
    if (l.interested_treatment) {
      treatmentCounts[l.interested_treatment] = (treatmentCounts[l.interested_treatment] || 0) + 1;
    }
  }

  let mostPopularTreatment = '-';
  let topCount = 0;
  for (const [name, cnt] of Object.entries(treatmentCounts)) {
    if (cnt > topCount) {
      topCount = cnt;
      mostPopularTreatment = name;
    }
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayAppointments = (
    db
      .prepare("SELECT COUNT(*) as c FROM clinic_appointments WHERE appointment_date = ? AND status != 'CANCELLED'")
      .get(todayStr) as { c: number }
  ).c;

  const upcomingAppointments = db
    .prepare(
      `SELECT a.*, l.full_name as lead_name, l.phone as lead_phone, t.name as treatment_name
       FROM clinic_appointments a
       JOIN clinic_leads l ON a.lead_id = l.id
       JOIN clinic_treatments t ON a.treatment_id = t.id
       WHERE a.appointment_date >= ? AND a.status IN ('SCHEDULED', 'CONFIRMED')
       ORDER BY a.appointment_date ASC, a.appointment_time ASC
       LIMIT 6`
    )
    .all(todayStr);

  res.json({
    totalLeads,
    pendingLeads,
    todayAppointments,
    conversionRate,
    funnel,
    mostPopularTreatment,
    latestLeads: leads.slice(0, 5),
    upcomingAppointments,
  });
});

app.get('/api/crm/clinic/leads', requireEmployee, (_req: AuthedRequest, res: Response) => {
  const leads = db.prepare('SELECT * FROM clinic_leads ORDER BY id DESC').all();
  res.json({ leads });
});

app.post('/api/crm/clinic/leads', requireEmployee, (req: AuthedRequest, res: Response) => {
  const { full_name, phone, instagram_username, interested_treatment, source, status, notes } = req.body ?? {};
  if (!full_name || !phone || !interested_treatment) {
    res.status(400).json({ error: 'Nama lengkap, telepon, dan treatment yang diminati wajib diisi.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO clinic_leads (full_name, phone, instagram_username, interested_treatment, source, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(full_name).trim(),
      String(phone).trim(),
      String(instagram_username || '').trim(),
      String(interested_treatment).trim(),
      String(source || 'INSTAGRAM').trim(),
      String(status || 'NEW_MESSAGE').trim(),
      String(notes || '').trim()
    );
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.put('/api/crm/clinic/leads/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { full_name, phone, instagram_username, interested_treatment, source, status, notes } = req.body ?? {};
  db.prepare(
    `UPDATE clinic_leads
     SET full_name = ?, phone = ?, instagram_username = ?, interested_treatment = ?, source = ?, status = ?, notes = ?
     WHERE id = ?`
  ).run(
    String(full_name).trim(),
    String(phone).trim(),
    String(instagram_username || '').trim(),
    String(interested_treatment).trim(),
    String(source || 'INSTAGRAM').trim(),
    String(status || 'NEW_MESSAGE').trim(),
    String(notes || '').trim(),
    id
  );
  res.json({ ok: true });
});

app.patch('/api/crm/clinic/leads/:id/status', requireEmployee, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || req.query?.status || '').trim();
  const allowed = ['NEW_MESSAGE', 'INFO_SENT', 'WAITING_APPOINTMENT', 'APPOINTMENT_BOOKED', 'NO_SHOW', 'COMPLETED'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Status lead tidak valid.' });
    return;
  }
  db.prepare('UPDATE clinic_leads SET status = ? WHERE id = ?').run(status, id);
  res.json({ ok: true });
});

app.delete('/api/crm/clinic/leads/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM clinic_leads WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

app.get('/api/crm/clinic/treatments', requireEmployee, (req: AuthedRequest, res: Response) => {
  const activeOnly = req.query.activeOnly === 'true';
  const treatments = activeOnly
    ? db.prepare('SELECT * FROM clinic_treatments WHERE active = 1 ORDER BY id DESC').all()
    : db.prepare('SELECT * FROM clinic_treatments ORDER BY id DESC').all();
  res.json({ treatments });
});

app.post('/api/crm/clinic/treatments', requireEmployee, (req: AuthedRequest, res: Response) => {
  const { name, category, description, duration_minutes, base_price, active } = req.body ?? {};
  if (!name || !category) {
    res.status(400).json({ error: 'Nama treatment dan kategori wajib diisi.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO clinic_treatments (name, category, description, duration_minutes, base_price, active)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(name).trim(),
      String(category).trim(),
      String(description || '').trim(),
      Math.max(15, Number(duration_minutes || 60)),
      Math.max(0, Number(base_price || 0)),
      active === false ? 0 : 1
    );
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.put('/api/crm/clinic/treatments/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { name, category, description, duration_minutes, base_price, active } = req.body ?? {};
  db.prepare(
    `UPDATE clinic_treatments
     SET name = ?, category = ?, description = ?, duration_minutes = ?, base_price = ?, active = ?
     WHERE id = ?`
  ).run(
    String(name).trim(),
    String(category).trim(),
    String(description || '').trim(),
    Math.max(15, Number(duration_minutes || 60)),
    Math.max(0, Number(base_price || 0)),
    active === false || active === 0 ? 0 : 1,
    id
  );
  res.json({ ok: true });
});

app.delete('/api/crm/clinic/treatments/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const used = (db.prepare('SELECT COUNT(*) as c FROM clinic_appointments WHERE treatment_id = ?').get(id) as { c: number }).c;
  if (used > 0) {
    db.prepare('UPDATE clinic_treatments SET active = 0 WHERE id = ?').run(id);
    res.json({ ok: true, archived: true });
    return;
  }
  db.prepare('DELETE FROM clinic_treatments WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/crm/clinic/appointments', requireEmployee, (_req: AuthedRequest, res: Response) => {
  const appointments = db
    .prepare(
      `SELECT a.*, l.full_name as lead_name, l.phone as lead_phone, t.name as treatment_name
       FROM clinic_appointments a
       JOIN clinic_leads l ON a.lead_id = l.id
       JOIN clinic_treatments t ON a.treatment_id = t.id
       ORDER BY a.appointment_date DESC, a.appointment_time DESC`
    )
    .all();
  res.json({ appointments });
});

app.post('/api/crm/clinic/appointments', requireEmployee, (req: AuthedRequest, res: Response) => {
  const { lead_id, treatment_id, appointment_date, appointment_time, assigned_staff, status, note } = req.body ?? {};
  if (!lead_id || !treatment_id || !appointment_date) {
    res.status(400).json({ error: 'Prospek, layanan treatment, dan tanggal janji temu wajib diisi.' });
    return;
  }
  const info = db
    .prepare(
      `INSERT INTO clinic_appointments (lead_id, treatment_id, appointment_date, appointment_time, assigned_staff, status, note)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      Number(lead_id),
      Number(treatment_id),
      String(appointment_date).trim(),
      String(appointment_time || '10:00').trim(),
      String(assigned_staff || '').trim(),
      String(status || 'SCHEDULED').trim(),
      String(note || '').trim()
    );

  // Sync lead status to APPOINTMENT_BOOKED when appointment created
  db.prepare("UPDATE clinic_leads SET status = 'APPOINTMENT_BOOKED' WHERE id = ? AND status IN ('NEW_MESSAGE', 'INFO_SENT', 'WAITING_APPOINTMENT')").run(
    Number(lead_id)
  );
  res.status(201).json({ id: Number(info.lastInsertRowid) });
});

app.put('/api/crm/clinic/appointments/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const { lead_id, treatment_id, appointment_date, appointment_time, assigned_staff, status, note } = req.body ?? {};
  db.prepare(
    `UPDATE clinic_appointments
     SET lead_id = ?, treatment_id = ?, appointment_date = ?, appointment_time = ?, assigned_staff = ?, status = ?, note = ?
     WHERE id = ?`
  ).run(
    Number(lead_id),
    Number(treatment_id),
    String(appointment_date).trim(),
    String(appointment_time || '10:00').trim(),
    String(assigned_staff || '').trim(),
    String(status || 'SCHEDULED').trim(),
    String(note || '').trim(),
    id
  );
  if (status === 'COMPLETED') {
    db.prepare("UPDATE clinic_leads SET status = 'COMPLETED' WHERE id = ?").run(Number(lead_id));
  }
  res.json({ ok: true });
});

app.patch('/api/crm/clinic/appointments/:id/status', requireEmployee, (req: AuthedRequest, res: Response) => {
  const id = Number(req.params.id);
  const status = String(req.body?.status || req.query?.status || '').trim();
  const allowed = ['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'];
  if (!allowed.includes(status)) {
    res.status(400).json({ error: 'Status appointment tidak valid.' });
    return;
  }
  db.prepare('UPDATE clinic_appointments SET status = ? WHERE id = ?').run(status, id);
  res.json({ ok: true });
});

app.delete('/api/crm/clinic/appointments/:id', requireEmployee, (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM clinic_appointments WHERE id = ?').run(Number(req.params.id));
  res.json({ ok: true });
});

// ======================= VITE / STATIC SERVING =======================

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`GlowCare Skincare server listening on http://localhost:${port}`);
  });
}

startServer();
