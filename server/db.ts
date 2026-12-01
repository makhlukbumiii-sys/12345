import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';

const dbPath = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : path.resolve(process.cwd(), 'glowcare.db');

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      display_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL,
      price INTEGER NOT NULL,
      discount_percent INTEGER NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 0,
      sold_count INTEGER NOT NULL DEFAULT 0,
      key_ingredients TEXT NOT NULL,
      benefits TEXT NOT NULL,
      suitable_skin_types TEXT NOT NULL,
      how_to_use TEXT NOT NULL,
      image_url TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_new INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      skin_type TEXT NOT NULL DEFAULT 'Normal',
      is_verified INTEGER NOT NULL DEFAULT 0,
      verification_code TEXT NOT NULL DEFAULT '',
      reset_token TEXT NOT NULL DEFAULT '',
      segment TEXT NOT NULL DEFAULT 'New Customer',
      status TEXT NOT NULL DEFAULT 'Aktif',
      loyalty_points INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_order_at TEXT
    );

    CREATE TABLE IF NOT EXISTS customer_addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      recipient_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      address_line TEXT NOT NULL,
      city TEXT NOT NULL,
      postal_code TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS wishlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(customer_id, product_id),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(customer_id, product_id),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'CRM Administrator',
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      address_snapshot_json TEXT NOT NULL,
      subtotal INTEGER NOT NULL,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      shipping_cost INTEGER NOT NULL DEFAULT 0,
      total_amount INTEGER NOT NULL,
      voucher_code TEXT NOT NULL DEFAULT '',
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL DEFAULT 'Belum dibayar',
      shipping_courier TEXT NOT NULL DEFAULT 'GlowExpress Reguler',
      tracking_number TEXT NOT NULL DEFAULT '',
      order_status TEXT NOT NULL DEFAULT 'Menunggu pembayaran',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      product_image TEXT NOT NULL,
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      subtotal INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      customer_id INTEGER NOT NULL,
      order_id INTEGER NOT NULL,
      rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
      comment TEXT NOT NULL,
      employee_reply TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(order_id, product_id, customer_id),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS promos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      discount_type TEXT NOT NULL CHECK(discount_type IN ('percent', 'fixed')),
      discount_value INTEGER NOT NULL,
      min_purchase INTEGER NOT NULL DEFAULT 0,
      target_segment TEXT NOT NULL DEFAULT 'Semua',
      is_active INTEGER NOT NULL DEFAULT 1,
      valid_until TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      target_segment TEXT NOT NULL,
      channel TEXT NOT NULL,
      message TEXT NOT NULL,
      promo_code TEXT NOT NULL DEFAULT '',
      sent_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Terkirim',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS loyalty_programs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      min_points INTEGER NOT NULL,
      discount_perk TEXT NOT NULL,
      description TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS customer_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      order_number TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL CHECK(type IN ('Keluhan', 'Pertanyaan', 'Pengembalian Barang')),
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Terbuka',
      employee_response TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      actor_type TEXT NOT NULL CHECK(actor_type IN ('customer', 'employee')),
      actor_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clinic_treatments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      duration_minutes INTEGER NOT NULL DEFAULT 60,
      base_price INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clinic_leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      instagram_username TEXT NOT NULL DEFAULT '',
      interested_treatment TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'WEBSITE',
      status TEXT NOT NULL DEFAULT 'NEW_MESSAGE',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS clinic_appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER NOT NULL,
      treatment_id INTEGER NOT NULL,
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL DEFAULT '10:00',
      assigned_staff TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'SCHEDULED',
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (lead_id) REFERENCES clinic_leads(id) ON DELETE CASCADE,
      FOREIGN KEY (treatment_id) REFERENCES clinic_treatments(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS saved_routines (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      skin_type TEXT NOT NULL,
      concerns_json TEXT NOT NULL DEFAULT '[]',
      am_product_ids_json TEXT NOT NULL DEFAULT '[]',
      pm_product_ids_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
    );
  `);

  seedInitialData();
  seedClinicData();
}

export function recalculateCustomerSegment(customerId: number): string {
  const customer = db
    .prepare('SELECT id, created_at, last_order_at FROM customers WHERE id = ?')
    .get(customerId) as { id: number; created_at: string; last_order_at: string | null } | undefined;

  if (!customer) return 'New Customer';

  const stats = db
    .prepare(
      `SELECT
        COUNT(*) as order_count,
        COALESCE(SUM(total_amount), 0) as total_spent,
        MAX(created_at) as latest_order
      FROM orders
      WHERE customer_id = ? AND order_status != 'Pesanan dibatalkan'`
    )
    .get(customerId) as { order_count: number; total_spent: number; latest_order: string | null };

  const cartCountRow = db
    .prepare('SELECT COUNT(*) as c FROM cart_items WHERE customer_id = ?')
    .get(customerId) as { c: number };
  const wishCountRow = db
    .prepare('SELECT COUNT(*) as c FROM wishlist WHERE customer_id = ?')
    .get(customerId) as { c: number };

  const now = Date.now();
  const createdMs = new Date(customer.created_at.replace(' ', 'T') + 'Z').getTime() || now;
  const daysSinceJoin = Math.floor((now - createdMs) / (1000 * 60 * 60 * 24));
  const latestStr = stats.latest_order || customer.last_order_at;
  const latestMs = latestStr ? new Date(latestStr.replace(' ', 'T') + 'Z').getTime() : null;
  const daysSinceLastOrder = latestMs ? Math.floor((now - latestMs) / (1000 * 60 * 60 * 24)) : null;

  let segment = 'New Customer';
  if (stats.order_count > 0 && daysSinceLastOrder !== null && daysSinceLastOrder > 60) {
    segment = 'Inactive Customer';
  } else if (stats.order_count >= 4 || stats.total_spent >= 1500000) {
    segment = 'Loyal Customer';
  } else if (stats.order_count >= 2 || stats.total_spent >= 500000) {
    segment = 'Regular Customer';
  } else if (
    (stats.order_count === 0 && (cartCountRow.c > 0 || wishCountRow.c > 0 || daysSinceJoin > 14)) ||
    (stats.order_count === 1 && daysSinceJoin > 21)
  ) {
    segment = 'Potential Customer';
  } else {
    segment = 'New Customer';
  }

  db.prepare('UPDATE customers SET segment = ?, last_order_at = COALESCE(?, last_order_at) WHERE id = ?').run(
    segment,
    stats.latest_order,
    customerId
  );

  return segment;
}

function seedInitialData(): void {
  const empCount = (db.prepare('SELECT COUNT(*) as c FROM employees').get() as { c: number }).c;
  if (empCount === 0) {
    db.prepare(
      'INSERT INTO employees (username, name, email, role, password_hash) VALUES (?, ?, ?, ?, ?)'
    ).run('Walawe', 'Walawe Admin', 'admin@glowcare.id', 'Administrator CRM', hashPassword('Walawe'));
  } else {
    const existingDemo = db
      .prepare('SELECT id, password_hash FROM employees WHERE lower(username) = ?')
      .get('walawe') as { id: number; password_hash: string } | undefined;
    if (existingDemo && verifyPassword('makhluk', existingDemo.password_hash)) {
      db.prepare('UPDATE employees SET password_hash = ? WHERE id = ?').run(
        hashPassword('Walawe'),
        existingDemo.id
      );
    }
  }

  const catCount = (db.prepare('SELECT COUNT(*) as c FROM categories').get() as { c: number }).c;
  if (catCount > 0) return;

  const insertCat = db.prepare(
    'INSERT INTO categories (name, slug, description, display_order) VALUES (?, ?, ?, ?)'
  );
  const categoriesData = [
    ['Facial Wash', 'facial-wash', 'Pembersih wajah lembut dengan pH seimbang tanpa rasa tertarik.', 1],
    ['Toner', 'toner', 'Toner hidrasi dan eksfoliasi ringan untuk menyeimbangkan kulit.', 2],
    ['Serum', 'serum', 'Konsentrat bahan aktif tinggi untuk mencerahkan dan merawat skin barrier.', 3],
    ['Moisturizer', 'moisturizer', 'Pelembap ringan untuk mengunci hidrasi sepanjang hari.', 4],
    ['Sunscreen', 'sunscreen', 'Perlindungan sinar UVA/UVB SPF 50+ PA++++ tanpa whitecast.', 5],
    ['Night Cream', 'night-cream', 'Krim malam intensif untuk regenerasi sel kulit saat tidur.', 6],
    ['Body Care', 'body-care', 'Perawatan tubuh lembut dengan aroma floral pastel yang menenangkan.', 7],
  ] as const;

  const categoryMap: Record<string, number> = {};
  for (const [name, slug, desc, order] of categoriesData) {
    const info = insertCat.run(name, slug, desc, order);
    categoryMap[slug] = Number(info.lastInsertRowid);
  }

  const imgCleanser = '/src/assets/images/skincare_cleanser_toner_1796113694196.jpg';
  const imgSerum = '/src/assets/images/skincare_serum_bottle_1796113693355.jpg';
  const imgMoisturizer = '/src/assets/images/skincare_moisturizer_jar_1796113694532.jpg';
  const imgSunscreen = '/src/assets/images/skincare_sunscreen_tube_1796113694593.jpg';
  const imgBody = '/src/assets/images/skincare_body_care_1796113696168.jpg';

  const insertProd = db.prepare(`
    INSERT INTO products (
      category_id, name, slug, description, price, discount_percent, stock, sold_count,
      key_ingredients, benefits, suitable_skin_types, how_to_use, image_url, is_featured, is_new, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const productsData = [
    [
      categoryMap['facial-wash'],
      'GlowCare Rose Amino Gentle Facial Wash',
      'rose-amino-gentle-facial-wash',
      'Pembersih wajah berbasis asam amino dengan ekstrak kelopak mawar damask dan gliserin nabati yang membersihkan kotoran serta minyak berlebih tanpa merusak lapisan pelindung alami kulit.',
      89000,
      10,
      85,
      342,
      'Amino Acid Surfactant, Damask Rose Water, Panthenol (Pro-Vitamin B5), Glycerin',
      'Membersihkan pori-pori secara lembut, menjaga pH kulit 5.5, dan memberikan sensasi lembap seketika.',
      'Semua Jenis Kulit, Sensitif, Kering, Normal',
      'Basahi wajah dengan air hangat, busakan 1-2 pump di telapak tangan, pijat lembut selama 30 detik lalu bilas hingga bersih.',
      imgCleanser,
      1,
      0,
      '2026-10-05 09:00:00',
    ],
    [
      categoryMap['facial-wash'],
      'GlowCare Tea Tree Salicylic Foam Cleanser',
      'tea-tree-salicylic-foam-cleanser',
      'Sabun cuci muka dengan busa mikro lembut untuk kulit berminyak dan rentan berjerawat, membantu meredakan kemerahan sekaligus mengontrol sebum berlebih.',
      95000,
      0,
      62,
      215,
      'Salicylic Acid 0.5%, Tea Tree Oil, Centella Asiatica, Zinc PCA',
      'Mengurangi komedo dan bakteri penyebab jerawat, menenangkan kulit meradang, serta mengontrol minyak.',
      'Berminyak, Berjerawat, Kombinasi',
      'Gunakan pagi dan malam hari pada wajah yang basah, hindari area mata, bilas dengan air bersih.',
      imgCleanser,
      0,
      1,
      '2026-11-18 10:00:00',
    ],
    [
      categoryMap['toner'],
      'GlowCare Lavender Hydra Soothing Toner',
      'lavender-hydra-soothing-toner',
      'Toner hidrasi bertekstur ringan dengan air bunga lavender dan 5 jenis Hyaluronic Acid yang langsung meresap untuk menenangkan kulit lelah dan dehidrasi.',
      115000,
      15,
      74,
      289,
      '5x Hyaluronic Acid, Lavender Floral Water, Allantoin, Beta-Glucan',
      'Menghidrasi hingga ke lapisan epidermis, menenangkan kulit sensitif, dan menyiapkan kulit menyerap serum.',
      'Kering, Sensitif, Normal, Kombinasi',
      'Tuangkan secukupnya ke telapak tangan atau kapas lembut, tepuk-tepuk perlahan ke seluruh wajah setelah mencuci muka.',
      imgCleanser,
      1,
      0,
      '2026-10-12 09:00:00',
    ],
    [
      categoryMap['toner'],
      'GlowCare PHA Gentle Glow Exfoliating Toner',
      'pha-gentle-glow-exfoliating-toner',
      'Toner eksfoliasi harian dengan PHA 4% yang sangat ramah bagi kulit sensitif untuk mengangkat sel kulit mati dan meratakan tekstur wajah.',
      129000,
      10,
      48,
      164,
      'Gluconolactone (PHA) 4%, Niacinamide 2%, Witch Hazel, Aloe Vera',
      'Menghaluskan tekstur kulit kasar, membantu menyamarkan noda bekas jerawat, dan mencerahkan kulit kusam.',
      'Berminyak, Kombinasi, Normal, Berjerawat',
      'Gunakan 3-4 kali seminggu pada malam hari menggunakan kapas lembut, usap perlahan dari tengah ke arah luar wajah.',
      imgCleanser,
      0,
      1,
      '2026-11-20 11:00:00',
    ],
    [
      categoryMap['serum'],
      'GlowCare Niacinamide 10% Brightening Serum',
      'niacinamide-10-brightening-serum',
      'Serum pencerah andalan dengan 10% Niacinamide murni, Zinc PCA, dan Alpha Arbutin untuk mengatasi kulit kusam, pori tampak besar, serta noda hitam.',
      149000,
      15,
      110,
      528,
      'Niacinamide 10%, Alpha Arbutin 2%, Zinc PCA 1%, Hyaluronic Acid',
      'Mencerahkan warna kulit tidak merata, mengontrol produksi minyak, dan menyamarkan hiperpigmentasi.',
      'Semua Jenis Kulit, Berminyak, Kombinasi, Berjerawat',
      'Teteskan 3-4 tetes pada wajah yang bersih setelah toner, ratakan dan tepuk lembut hingga meresap.',
      imgSerum,
      1,
      0,
      '2026-09-20 08:00:00',
    ],
    [
      categoryMap['serum'],
      'GlowCare Ceramide Barrier Repair Serum',
      'ceramide-barrier-repair-serum',
      'Serum pemulih skin barrier dengan 5X Ceramide, Centella Asiatica, dan Squalane untuk memperkuat pertahanan kulit yang rusak atau iritasi.',
      165000,
      10,
      64,
      390,
      '5X Ceramide Complex, Centella Asiatica 5%, Squalane, Madecassoside',
      'Memperbaiki skin barrier rusak, mengurangi kemerahan, dan menjaga kelembapan kulit hingga 24 jam.',
      'Sensitif, Kering, Normal, Berjerawat',
      'Gunakan pagi dan malam sebelum pelembap sebanyak 2-3 tetes pada kulit yang sedikit lembap.',
      imgSerum,
      1,
      0,
      '2026-10-01 08:00:00',
    ],
    [
      categoryMap['serum'],
      'GlowCare Peptide Bakuchiol Youth Serum',
      'peptide-bakuchiol-youth-serum',
      'Serum anti-aging lembut berbahan dasar Bakuchiol nabati dan Multi-Peptide yang membantu menjaga elastisitas kulit tanpa iritasi retinol.',
      179000,
      0,
      42,
      118,
      'Bakuchiol 1%, Copper Tripeptide-1, Collagen Amino Acids, Vitamin E',
      'Menyamarkan garis halus, mengencangkan tampilan kulit, dan memberikan efek glowing kenyal.',
      'Normal, Kering, Sensitif, Kombinasi',
      'Aplikasikan 3 tetes setiap malam setelah toner sebelum krim malam.',
      imgSerum,
      0,
      1,
      '2026-11-24 14:00:00',
    ],
    [
      categoryMap['moisturizer'],
      'GlowCare Pearl & Lavender Cloud Moisturizer',
      'pearl-lavender-cloud-moisturizer',
      'Pelembap bertekstur gel-krim selembut awan dengan ekstrak mutiara dan lavender yang mengunci hidrasi tanpa rasa lengket atau menyumbat pori.',
      139000,
      10,
      92,
      412,
      'Hydrolyzed Pearl Extract, Lavender Oil, Ceramide NP, Niacinamide',
      'Memberikan hidrasi mendalam, mencerahkan tampilan kulit kusam, dan menjaga keseimbangan air-minyak.',
      'Normal, Kombinasi, Kering, Sensitif',
      'Ambil seukuran mutiara dengan spatula, oleskan merata ke seluruh wajah dan leher pada pagi dan malam hari.',
      imgMoisturizer,
      1,
      0,
      '2026-10-08 09:00:00',
    ],
    [
      categoryMap['moisturizer'],
      'GlowCare Cica Oil-Free Gel Moisturizer',
      'cica-oil-free-gel-moisturizer',
      'Pelembap gel bebas minyak dengan sensasi dingin untuk kulit berminyak dan berjerawat, menenangkan kulit panas dan mencegah kilap berlebih.',
      125000,
      5,
      78,
      276,
      'Centella Asiatica, Panthenol, Green Tea Extract, Hyaluronic Acid',
      'Melembapkan tanpa rasa berminyak, meredakan jerawat aktif, dan menjaga pori tetap bersih.',
      'Berminyak, Berjerawat, Kombinasi',
      'Oleskan tipis merata pada wajah dan leher setelah pemakaian serum pagi dan malam.',
      imgMoisturizer,
      0,
      1,
      '2026-11-15 10:00:00',
    ],
    [
      categoryMap['sunscreen'],
      'GlowCare Daily UV Defense Fluid SPF 50+ PA++++',
      'daily-uv-defense-fluid-spf50',
      'Tabir surya ringan berbasis air dengan perlindungan spektrum luas UVA/UVB tanpa whitecast, nyaman dipakai di bawah riasan.',
      109000,
      15,
      120,
      610,
      'UV Filters SPF 50+ PA++++, Hyaluronic Acid, Vitamin E, Chamomile',
      'Melindungi kulit dari penuaan dini dan flek hitam akibat sinar matahari tanpa membuat wajah kusam.',
      'Semua Jenis Kulit, Berminyak, Kering, Kombinasi, Sensitif',
      'Oleskan sebanyak 2 ruas jari ke wajah dan leher 15 menit sebelum beraktivitas di luar ruangan. Ulangi setiap 3 jam.',
      imgSunscreen,
      1,
      0,
      '2026-09-15 08:00:00',
    ],
    [
      categoryMap['sunscreen'],
      'GlowCare Tone-Up Lavender Mineral Sunscreen',
      'tone-up-lavender-mineral-sunscreen',
      'Sunscreen fisik lembut dengan rona ungu pastel alami yang menetralkan kulit kusam dan kekuningan secara instan.',
      119000,
      0,
      55,
      184,
      'Zinc Oxide, Titanium Dioxide, Niacinamide, Lavender Extract',
      'Melindungi kulit sensitif dari paparan UV sekaligus memberi efek cerah merata natural.',
      'Sensitif, Normal, Kering, Kombinasi',
      'Ratakan secukupnya pada tahap akhir perawatan pagi sebelum menggunakan bedak atau makeup.',
      imgSunscreen,
      0,
      1,
      '2026-11-22 09:00:00',
    ],
    [
      categoryMap['night-cream'],
      'GlowCare Restorative Rosehip Night Cream',
      'restorative-rosehip-night-cream',
      'Krim malam kaya nutrisi dengan minyak rosehip organik, shea butter, dan peptide untuk memaksimalkan pemulihan kulit selama tidur.',
      159000,
      10,
      53,
      231,
      'Rosehip Seed Oil, Shea Butter, Tripeptide, Ceramide EOP',
      'Mengembalikan kekenyalan kulit di pagi hari, melembapkan area kering, dan membantu regenerasi kulit.',
      'Kering, Normal, Sensitif',
      'Gunakan sebagai langkah terakhir skincare malam dengan memijat wajah ke arah atas.',
      imgMoisturizer,
      1,
      0,
      '2026-10-18 11:00:00',
    ],
    [
      categoryMap['body-care'],
      'GlowCare Soothing Oat & Rose Body Lotion',
      'soothing-oat-rose-body-lotion',
      'Losion tubuh lembut dengan colloidal oatmeal, aloe vera, dan aroma mawar pastel yang cepat meresap tanpa lengket.',
      99000,
      10,
      80,
      268,
      'Colloidal Oatmeal, Rose Water, Shea Butter, Niacinamide 3%',
      'Melembapkan kulit tubuh kering selama 12 jam, mencerahkan warna kulit, dan menenangkan gatal ringan.',
      'Semua Jenis Kulit, Kering, Sensitif, Normal',
      'Usapkan merata ke seluruh tubuh setiap selesai mandi pagi dan malam.',
      imgBody,
      0,
      0,
      '2026-10-22 10:00:00',
    ],
    [
      categoryMap['body-care'],
      'GlowCare Botanical Sugar & Rose Body Scrub',
      'botanical-sugar-rose-body-scrub',
      'Lulur eksfoliasi tubuh dengan butiran gula halus, shea butter, dan kelopak mawar untuk kulit tubuh halus bercahaya.',
      112000,
      0,
      46,
      149,
      'Fine Cane Sugar, Shea Butter, Sweet Almond Oil, Rosehip Oil',
      'Mengangkat sel kulit mati pada siku, lutut, dan seluruh tubuh tanpa membuat kulit kering.',
      'Semua Jenis Kulit, Normal, Kering',
      'Pijatkan lembut pada kulit tubuh yang basah dengan gerakan memutar selama 3-5 menit, lalu bilas hingga bersih.',
      imgBody,
      0,
      1,
      '2026-11-19 15:00:00',
    ],
  ] as const;

  for (const row of productsData) {
    insertProd.run(...row);
  }

  // Seed Customers across all 5 segments
  const insertCust = db.prepare(`
    INSERT INTO customers (name, username, email, phone, password_hash, skin_type, is_verified, segment, status, loyalty_points, created_at, last_order_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const demoCustPass = hashPassword('glowcare123');
  const customersSeed = [
    ['Alya Putri Maharani', 'alyaputri', 'alya.putri@email.com', '081234567801', demoCustPass, 'Kombinasi', 1, 'Loyal Customer', 'Aktif', 480, '2026-07-10 08:00:00', '2026-11-28 14:20:00'],
    ['Nadia Kusuma Dewi', 'nadiakusuma', 'nadia.kusuma@email.com', '081298765402', demoCustPass, 'Kering', 1, 'Loyal Customer', 'Aktif', 350, '2026-08-02 10:15:00', '2026-11-25 11:10:00'],
    ['Rania Salsabila', 'raniasalsa', 'rania.salsa@email.com', '081345678903', demoCustPass, 'Berminyak', 1, 'Regular Customer', 'Aktif', 190, '2026-09-14 09:30:00', '2026-11-22 16:40:00'],
    ['Clarissa Wijaya', 'clarissaw', 'clarissa.wijaya@email.com', '081567890104', demoCustPass, 'Sensitif', 1, 'Regular Customer', 'Aktif', 140, '2026-10-03 13:00:00', '2026-11-29 09:05:00'],
    ['Keisha Rahmawati', 'keisharahma', 'keisha.rahma@email.com', '081789012305', demoCustPass, 'Berjerawat', 1, 'Potential Customer', 'Aktif', 40, '2026-11-05 11:45:00', null],
    ['Mawar Lestari', 'mawarlestari', 'mawar.lestari@email.com', '081890123406', demoCustPass, 'Normal', 1, 'Inactive Customer', 'Aktif', 90, '2026-06-15 09:00:00', '2026-08-20 12:00:00'],
    ['Sinta Permata', 'sintapermata', 'sinta.permata@email.com', '081901234507', demoCustPass, 'Normal', 1, 'New Customer', 'Aktif', 25, '2026-11-27 10:00:00', '2026-11-30 15:20:00'],
  ] as const;

  const custIds: number[] = [];
  for (const c of customersSeed) {
    const info = insertCust.run(...c);
    custIds.push(Number(info.lastInsertRowid));
  }

  const insertAddr = db.prepare(`
    INSERT INTO customer_addresses (customer_id, label, recipient_name, phone, address_line, city, postal_code, is_default)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAddr.run(custIds[0], 'Rumah', 'Alya Putri Maharani', '081234567801', 'Jl. Kemang Raya No. 45, Mampang Prapatan', 'Jakarta Selatan', '12730', 1);
  insertAddr.run(custIds[0], 'Kantor', 'Alya Putri Maharani', '081234567801', 'Menara Sudirman Lt. 12, Jl. Jend. Sudirman', 'Jakarta Pusat', '10220', 0);
  insertAddr.run(custIds[1], 'Rumah', 'Nadia Kusuma Dewi', '081298765402', 'Jl. Dago Pakar Barat No. 18', 'Bandung', '40198', 1);
  insertAddr.run(custIds[2], 'Apartemen', 'Rania Salsabila', '081345678903', 'Jl. Dharmahusada Indah Timur No. 9', 'Surabaya', '60115', 1);
  insertAddr.run(custIds[3], 'Rumah', 'Clarissa Wijaya', '081567890104', 'Jl. Kaliurang KM 6, Depok, Sleman', 'Yogyakarta', '55281', 1);
  insertAddr.run(custIds[4], 'Kos', 'Keisha Rahmawati', '081789012305', 'Jl. Setiabudi No. 22', 'Semarang', '50263', 1);
  insertAddr.run(custIds[5], 'Rumah', 'Mawar Lestari', '081890123406', 'Jl. Teuku Umar No. 101', 'Denpasar', '80113', 1);
  insertAddr.run(custIds[6], 'Rumah', 'Sinta Permata', '081901234507', 'Jl. Ahmad Yani No. 77', 'Bekasi', '17141', 1);

  // Seed Orders across recent dates for rich Daily/Weekly/Monthly analytics
  const insertOrder = db.prepare(`
    INSERT INTO orders (
      order_number, customer_id, address_snapshot_json, subtotal, discount_amount, shipping_cost,
      total_amount, voucher_code, payment_method, payment_status, shipping_courier, tracking_number,
      order_status, notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertOrderItem = db.prepare(`
    INSERT INTO order_items (order_id, product_id, product_name, product_image, unit_price, quantity, subtotal)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const sampleOrders = [
    {
      num: 'GC-20261102-1001',
      custIdx: 0,
      addr: { label: 'Rumah', recipient_name: 'Alya Putri Maharani', phone: '081234567801', address_line: 'Jl. Kemang Raya No. 45', city: 'Jakarta Selatan', postal_code: '12730' },
      items: [{ prodId: 5, name: 'GlowCare Niacinamide 10% Brightening Serum', img: imgSerum, price: 126650, qty: 2 }, { prodId: 10, name: 'GlowCare Daily UV Defense Fluid SPF 50+ PA++++', img: imgSunscreen, price: 92650, qty: 1 }],
      discount: 0,
      shipping: 15000,
      payment: 'QRIS / E-Wallet',
      payStatus: 'Lunas',
      courier: 'JNE Express',
      tracking: 'JNE882910441',
      status: 'Pesanan selesai',
      date: '2026-11-02 10:20:00',
    },
    {
      num: 'GC-20261110-1002',
      custIdx: 1,
      addr: { label: 'Rumah', recipient_name: 'Nadia Kusuma Dewi', phone: '081298765402', address_line: 'Jl. Dago Pakar Barat No. 18', city: 'Bandung', postal_code: '40198' },
      items: [{ prodId: 8, name: 'GlowCare Pearl & Lavender Cloud Moisturizer', img: imgMoisturizer, price: 125100, qty: 2 }, { prodId: 12, name: 'GlowCare Restorative Rosehip Night Cream', img: imgMoisturizer, price: 143100, qty: 1 }],
      discount: 25000,
      shipping: 15000,
      payment: 'Transfer Bank BCA',
      payStatus: 'Lunas',
      courier: 'SiCepat Reguler',
      tracking: 'SCP99018273',
      status: 'Pesanan selesai',
      date: '2026-11-10 14:15:00',
    },
    {
      num: 'GC-20261118-1003',
      custIdx: 0,
      addr: { label: 'Kantor', recipient_name: 'Alya Putri Maharani', phone: '081234567801', address_line: 'Menara Sudirman Lt. 12', city: 'Jakarta Pusat', postal_code: '10220' },
      items: [{ prodId: 6, name: 'GlowCare Ceramide Barrier Repair Serum', img: imgSerum, price: 148500, qty: 2 }, { prodId: 3, name: 'GlowCare Lavender Hydra Soothing Toner', img: imgCleanser, price: 97750, qty: 2 }],
      discount: 50000,
      shipping: 0,
      payment: 'QRIS / E-Wallet',
      payStatus: 'Lunas',
      courier: 'GlowExpress Reguler',
      tracking: 'GLW77120934',
      status: 'Pesanan selesai',
      date: '2026-11-18 09:40:00',
    },
    {
      num: 'GC-20261122-1004',
      custIdx: 2,
      addr: { label: 'Apartemen', recipient_name: 'Rania Salsabila', phone: '081345678903', address_line: 'Jl. Dharmahusada Indah Timur No. 9', city: 'Surabaya', postal_code: '60115' },
      items: [{ prodId: 2, name: 'GlowCare Tea Tree Salicylic Foam Cleanser', img: imgCleanser, price: 95000, qty: 1 }, { prodId: 9, name: 'GlowCare Cica Oil-Free Gel Moisturizer', img: imgMoisturizer, price: 118750, qty: 2 }],
      discount: 0,
      shipping: 20000,
      payment: 'Transfer Bank Mandiri',
      payStatus: 'Lunas',
      courier: 'J&T Express',
      tracking: 'JT551920188',
      status: 'Pesanan dikirim',
      date: '2026-11-22 16:40:00',
    },
    {
      num: 'GC-20261126-1005',
      custIdx: 0,
      addr: { label: 'Rumah', recipient_name: 'Alya Putri Maharani', phone: '081234567801', address_line: 'Jl. Kemang Raya No. 45', city: 'Jakarta Selatan', postal_code: '12730' },
      items: [{ prodId: 13, name: 'GlowCare Soothing Oat & Rose Body Lotion', img: imgBody, price: 89100, qty: 2 }, { prodId: 14, name: 'GlowCare Botanical Sugar & Rose Body Scrub', img: imgBody, price: 112000, qty: 1 }],
      discount: 30000,
      shipping: 0,
      payment: 'QRIS / E-Wallet',
      payStatus: 'Lunas',
      courier: 'GlowExpress Reguler',
      tracking: 'GLW88192031',
      status: 'Pesanan selesai',
      date: '2026-11-26 11:30:00',
    },
    {
      num: 'GC-20261128-1006',
      custIdx: 3,
      addr: { label: 'Rumah', recipient_name: 'Clarissa Wijaya', phone: '081567890104', address_line: 'Jl. Kaliurang KM 6', city: 'Yogyakarta', postal_code: '55281' },
      items: [{ prodId: 1, name: 'GlowCare Rose Amino Gentle Facial Wash', img: imgCleanser, price: 80100, qty: 2 }, { prodId: 6, name: 'GlowCare Ceramide Barrier Repair Serum', img: imgSerum, price: 148500, qty: 1 }],
      discount: 0,
      shipping: 18000,
      payment: 'COD (Bayar di Tempat)',
      payStatus: 'Bayar di Tempat',
      courier: 'J&T Express',
      tracking: '',
      status: 'Pesanan diproses',
      date: '2026-11-28 15:10:00',
    },
    {
      num: 'GC-20261129-1007',
      custIdx: 1,
      addr: { label: 'Rumah', recipient_name: 'Nadia Kusuma Dewi', phone: '081298765402', address_line: 'Jl. Dago Pakar Barat No. 18', city: 'Bandung', postal_code: '40198' },
      items: [{ prodId: 7, name: 'GlowCare Peptide Bakuchiol Youth Serum', img: imgSerum, price: 179000, qty: 2 }, { prodId: 10, name: 'GlowCare Daily UV Defense Fluid SPF 50+ PA++++', img: imgSunscreen, price: 92650, qty: 2 }],
      discount: 50000,
      shipping: 0,
      payment: 'Transfer Bank BCA',
      payStatus: 'Lunas',
      courier: 'SiCepat Reguler',
      tracking: '',
      status: 'Pembayaran berhasil',
      date: '2026-11-29 19:20:00',
    },
    {
      num: 'GC-20261130-1008',
      custIdx: 6,
      addr: { label: 'Rumah', recipient_name: 'Sinta Permata', phone: '081901234507', address_line: 'Jl. Ahmad Yani No. 77', city: 'Bekasi', postal_code: '17141' },
      items: [{ prodId: 5, name: 'GlowCare Niacinamide 10% Brightening Serum', img: imgSerum, price: 126650, qty: 1 }, { prodId: 1, name: 'GlowCare Rose Amino Gentle Facial Wash', img: imgCleanser, price: 80100, qty: 1 }],
      discount: 20000,
      shipping: 12000,
      payment: 'QRIS / E-Wallet',
      payStatus: 'Menunggu konfirmasi',
      courier: 'GlowExpress Reguler',
      tracking: '',
      status: 'Menunggu pembayaran',
      date: '2026-11-30 15:20:00',
    },
    {
      num: 'GC-20260820-0988',
      custIdx: 5,
      addr: { label: 'Rumah', recipient_name: 'Mawar Lestari', phone: '081890123406', address_line: 'Jl. Teuku Umar No. 101', city: 'Denpasar', postal_code: '80113' },
      items: [{ prodId: 8, name: 'GlowCare Pearl & Lavender Cloud Moisturizer', img: imgMoisturizer, price: 125100, qty: 1 }],
      discount: 0,
      shipping: 25000,
      payment: 'Transfer Bank Mandiri',
      payStatus: 'Lunas',
      courier: 'JNE Express',
      tracking: 'JNE11223344',
      status: 'Pesanan selesai',
      date: '2026-08-20 12:00:00',
    },
  ];

  const orderIds: number[] = [];
  for (const o of sampleOrders) {
    const subtotal = o.items.reduce((acc, it) => acc + it.price * it.qty, 0);
    const total = Math.max(0, subtotal - o.discount + o.shipping);
    const info = insertOrder.run(
      o.num,
      custIds[o.custIdx],
      JSON.stringify(o.addr),
      subtotal,
      o.discount,
      o.shipping,
      total,
      o.discount > 0 ? 'GLOWCARE' : '',
      o.payment,
      o.payStatus,
      o.courier,
      o.tracking,
      o.status,
      '',
      o.date,
      o.date
    );
    const orderId = Number(info.lastInsertRowid);
    orderIds.push(orderId);
    for (const it of o.items) {
      insertOrderItem.run(orderId, it.prodId, it.name, it.img, it.price, it.qty, it.price * it.qty);
    }
  }

  // Seed initial product reviews
  const insertReview = db.prepare(`
    INSERT INTO reviews (product_id, customer_id, order_id, rating, comment, employee_reply, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertReview.run(5, custIds[0], orderIds[0], 5, 'Teksturnya cepat meresap, tidak lengket sama sekali. Bekas jerawat memudar dalam 2 minggu pemakaian rutin!', 'Terima kasih Kak Alya atas ulasannya! Senang sekali serum Niacinamide cocok untuk kulit kombinasi kakak.', '2026-11-06 10:00:00');
  insertReview.run(10, custIds[0], orderIds[0], 5, 'Sunscreen terbaik! Benar-benar zero whitecast dan nyaman banget di bawah cushion.', '', '2026-11-06 10:05:00');
  insertReview.run(8, custIds[1], orderIds[1], 5, 'Aroma lavendernya lembut banget, bikin kulit keringku langsung lembap dan kenyal sampai pagi.', 'Terima kasih Kak Nadia, semoga rangkaian Cloud Moisturizer terus menjaga kelembapan kulit kakak.', '2026-11-14 08:30:00');
  insertReview.run(12, custIds[1], orderIds[1], 4, 'Krim malamnya kaya nutrisi, bangun tidur wajah terasa jauh lebih halus.', '', '2026-11-14 08:35:00');
  insertReview.run(6, custIds[0], orderIds[2], 5, 'Penyelamat saat skin barrier lagi kemerahan! Sehari pakai langsung terasa tenang.', '', '2026-11-21 12:00:00');
  insertReview.run(3, custIds[0], orderIds[2], 5, 'Tonernya menyegarkan dan sangat menghidrasi tanpa perih di kulit.', '', '2026-11-21 12:04:00');

  // Seed Wishlist for Potential Customer
  db.prepare('INSERT INTO wishlist (customer_id, product_id) VALUES (?, ?)').run(custIds[4], 2);
  db.prepare('INSERT INTO wishlist (customer_id, product_id) VALUES (?, ?)').run(custIds[4], 9);

  // Seed Promos & Vouchers
  const insertPromo = db.prepare(`
    INSERT INTO promos (code, title, description, discount_type, discount_value, min_purchase, target_segment, is_active, valid_until)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertPromo.run('PASTEL15', 'Diskon Pastel Glow 15%', 'Potongan 15% untuk semua pelanggan dengan minimal belanja Rp 200.000.', 'percent', 15, 200000, 'Semua', 1, '2026-12-31');
  insertPromo.run('GLOWNEW20', 'Voucher Pelanggan Baru 20%', 'Sambutan spesial pelanggan baru GlowCare, diskon 20% tanpa minimal belanja.', 'percent', 20, 0, 'New Customer', 1, '2026-12-31');
  insertPromo.run('LOYAL50K', 'Apresiasi Loyal Member Rp 50.000', 'Potongan langsung Rp 50.000 khusus pelanggan Loyal Customer minimal belanja Rp 300.000.', 'fixed', 50000, 300000, 'Loyal Customer', 1, '2026-12-31');
  insertPromo.run('COMEBACK30', 'Voucher Kembali Glow Rp 30.000', 'Rindu merawat kulit bersama kami? Nikmati potongan Rp 30.000 untuk Inactive Customer.', 'fixed', 30000, 150000, 'Inactive Customer', 1, '2026-12-31');

  // Seed Loyalty Programs
  const insertLoyalty = db.prepare(`
    INSERT INTO loyalty_programs (name, min_points, discount_perk, description, is_active)
    VALUES (?, ?, ?, ?, ?)
  `);
  insertLoyalty.run('Rose Quartz Member', 0, 'Gratis Ongkir min. Rp 250.000', 'Tingkat awal untuk setiap pelanggan terdaftar GlowCare Skincare.', 1);
  insertLoyalty.run('Lavender Glow Tier', 200, 'Voucher Eksklusif Rp 30.000 / bulan', 'Untuk pelanggan aktif dengan akumulasi minimal 200 poin loyalitas.', 1);
  insertLoyalty.run('Diamond Aura VIP', 450, 'Diskon Prioritas 15% + Kado Ulang Tahun', 'Apresiasi tertinggi bagi pelanggan setia GlowCare Skincare.', 1);

  // Seed Marketing Campaigns
  const insertCampaign = db.prepare(`
    INSERT INTO campaigns (title, target_segment, channel, message, promo_code, sent_count, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertCampaign.run(
    'Kampanye Akhir Tahun Pastel Radiance',
    'Loyal Customer',
    'Email & WhatsApp',
    'Terima kasih telah setia merawat kulit bersama GlowCare. Gunakan kode LOYAL50K untuk potongan Rp 50.000!',
    'LOYAL50K',
    2,
    'Terkirim',
    '2026-11-25 10:00:00'
  );
  insertCampaign.run(
    'Reaktivasi Kulit Sehat November',
    'Inactive Customer',
    'Email',
    'Sudah lama tidak berkunjung ke GlowCare? Dapatkan potongan spesial Rp 30.000 dengan kode COMEBACK30.',
    'COMEBACK30',
    1,
    'Terkirim',
    '2026-11-27 09:00:00'
  );

  // Seed Customer Service Tickets
  const insertTicket = db.prepare(`
    INSERT INTO customer_tickets (customer_id, order_number, type, subject, message, status, employee_response, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertTicket.run(
    custIds[2],
    'GC-20261122-1004',
    'Pertanyaan',
    'Estimasi tiba paket ke Surabaya Timur',
    'Halo tim GlowCare, paket saya dengan resi JT551920188 kira-kira tiba kapan ya?',
    'Diproses',
    'Halo Kak Rania, paket sedang dalam transit di hub Surabaya dan estimasi tiba besok sore.',
    '2026-11-24 11:00:00',
    '2026-11-24 13:15:00'
  );
  insertTicket.run(
    custIds[3],
    'GC-20261128-1006',
    'Keluhan',
    'Ingin ubah catatan pengiriman COD',
    'Kak, tolong titipkan ke satpam kompleks ya kalau kurir tiba siang hari.',
    'Terbuka',
    '',
    '2026-11-29 08:45:00',
    '2026-11-29 08:45:00'
  );
  insertTicket.run(
    custIds[1],
    'GC-20261110-1002',
    'Pengembalian Barang',
    'Pompa botol sedikit macet pada pembelian sebelumnya',
    'Salah satu tutup jar agak longgar saat diterima, namun isi produk masih aman tersegel.',
    'Selesai',
    'Mohon maaf atas ketidaknyamanannya Kak Nadia. Kami telah mengirimkan tutup pengganti dan voucher kompensasi ke akun kakak.',
    '2026-11-12 10:00:00',
    '2026-11-13 14:00:00'
  );

  // Sync segments
  for (const cid of custIds) {
    recalculateCustomerSegment(cid);
  }
}

function seedClinicData(): void {
  const treatCount = (db.prepare('SELECT COUNT(*) as c FROM clinic_treatments').get() as { c: number }).c;
  if (treatCount > 0) return;

  const insertTreatment = db.prepare(`
    INSERT INTO clinic_treatments (name, category, description, duration_minutes, base_price, active)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const treatmentsSeed = [
    ['Pastel Glass Skin Facial', 'Facial & Hydration', 'Perawatan wajah mendalam dengan infusi hyaluronic acid dan niacinamide untuk kulit kenyal bercahaya.', 60, 350000, 1],
    ['Lavender Barrier Soothing Therapy', 'Calming & Repair', 'Terapi khusus menenangkan kulit sensitif, kemerahan, dan memperbaiki skin barrier dengan ceramide dingin.', 45, 320000, 1],
    ['Acne Clear Salicylic Peeling', 'Acne Care', 'Eksfoliasi medis lembut untuk membersihkan komedo, meredakan jerawat aktif, dan mengontrol sebum.', 45, 290000, 1],
    ['Brightening Laser & Vitamin C Infusion', 'Brightening', 'Perawatan pencerahan noda hitam dan warna kulit tidak merata tanpa masa pemulihan lama.', 50, 550000, 1],
    ['Collagen Youth Lifting Treatment', 'Anti-Aging', 'Stimulasi kolagen alami dengan peptide dan pijat kontur wajah untuk kulit lebih kencang.', 75, 650000, 1],
  ] as const;

  const treatIds: number[] = [];
  for (const t of treatmentsSeed) {
    const info = insertTreatment.run(...t);
    treatIds.push(Number(info.lastInsertRowid));
  }

  const insertLead = db.prepare(`
    INSERT INTO clinic_leads (full_name, phone, instagram_username, interested_treatment, source, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const leadsSeed = [
    ['Alya Putri Maharani', '081234567801', '@alyaputri', 'Pastel Glass Skin Facial', 'INSTAGRAM', 'COMPLETED', 'Pelanggan loyal, sudah selesai perawatan sesi pertama dan puas.'],
    ['Nadia Kusuma Dewi', '081298765402', '@nadiakusuma', 'Lavender Barrier Soothing Therapy', 'WHATSAPP', 'APPOINTMENT_BOOKED', 'Kulit cenderung kering dan sensitif, booking jadwal sore.'],
    ['Rania Salsabila', '081345678903', '@raniasalsa', 'Acne Clear Salicylic Peeling', 'INSTAGRAM', 'WAITING_APPOINTMENT', 'Sudah dikirimkan info harga & persiapan sebelum peeling.'],
    ['Dinda Larasati', '081511223344', '@dindalaras', 'Brightening Laser & Vitamin C Infusion', 'WEBSITE', 'INFO_SENT', 'Menanyakan promo paket 3x sesi pencerahan.'],
    ['Tari Anggraini', '081722334455', '', 'Pastel Glass Skin Facial', 'REFERRAL', 'NEW_MESSAGE', 'Rekomendasi dari Kak Alya, perlu dihubungi tim CS hari ini.'],
    ['Bella Permata', '081833445566', '@bellapermata', 'Collagen Youth Lifting Treatment', 'PHONE', 'APPOINTMENT_BOOKED', 'Tertarik konsultasi langsung dengan dokter estetika.'],
  ] as const;

  const leadIds: number[] = [];
  for (const l of leadsSeed) {
    const info = insertLead.run(...l);
    leadIds.push(Number(info.lastInsertRowid));
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const tomorrowDate = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const insertAppt = db.prepare(`
    INSERT INTO clinic_appointments (lead_id, treatment_id, appointment_date, appointment_time, assigned_staff, status, note)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertAppt.run(leadIds[0], treatIds[0], todayStr, '10:00', 'dr. Clara & Beautician Hana', 'COMPLETED', 'Evaluasi hasil serum Niacinamide + facial selesai.');
  insertAppt.run(leadIds[1], treatIds[1], todayStr, '14:30', 'Beautician Hana', 'CONFIRMED', 'Konfirmasi kedatangan H-1 via WhatsApp.');
  insertAppt.run(leadIds[5], treatIds[4], tomorrowDate, '11:00', 'dr. Clara', 'SCHEDULED', 'Konsultasi awal anti-aging & rekomendasi skincare.');
}

