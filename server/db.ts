import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import QRCode from 'qrcode';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'maya_billing.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT,
      mobile TEXT,
      auth_provider TEXT NOT NULL DEFAULT 'demo',
      role TEXT NOT NULL DEFAULT 'user',
      status TEXT NOT NULL DEFAULT 'active',
      plan_id TEXT NOT NULL DEFAULT 'plan_free',
      plan_expiry TEXT,
      created_at TEXT NOT NULL,
      last_login TEXT
    );

    CREATE TABLE IF NOT EXISTS businesses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      business_name TEXT NOT NULL,
      business_mobile TEXT NOT NULL,
      business_email TEXT,
      gst_number TEXT,
      gst_status TEXT NOT NULL DEFAULT 'Non-GST',
      address TEXT NOT NULL,
      village_city TEXT,
      district TEXT,
      state TEXT,
      pin_code TEXT,
      logo_data TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      name TEXT NOT NULL,
      purchase_price REAL NOT NULL DEFAULT 0,
      selling_price REAL NOT NULL DEFAULT 0,
      category TEXT NOT NULL DEFAULT 'General',
      gst_rate REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'Pcs',
      stock_qty INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      address TEXT,
      email TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      customer_id TEXT,
      invoice_number TEXT NOT NULL,
      invoice_date TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      customer_mobile TEXT NOT NULL,
      customer_address TEXT,
      subtotal REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 0,
      gst_amount REAL NOT NULL DEFAULT 0,
      grand_total REAL NOT NULL DEFAULT 0,
      paid_amount REAL NOT NULL DEFAULT 0,
      balance_amount REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      payment_status TEXT NOT NULL DEFAULT 'Paid',
      notes TEXT,
      pdf_saved INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS invoice_items (
      id TEXT PRIMARY KEY,
      invoice_id TEXT NOT NULL,
      product_id TEXT,
      product_name TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      price REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      gst_rate REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      business_id TEXT NOT NULL,
      invoice_id TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'Cash',
      reference_no TEXT,
      notes TEXT,
      paid_at TEXT NOT NULL,
      FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE,
      FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      duration_days INTEGER NOT NULL DEFAULT 365,
      duration_label TEXT NOT NULL DEFAULT 'Year',
      max_products INTEGER NOT NULL DEFAULT -1,
      features_json TEXT NOT NULL DEFAULT '[]',
      is_popular INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      business_id TEXT,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      price REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      starts_at TEXT NOT NULL,
      expires_at TEXT,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS upgrade_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      business_id TEXT,
      user_name TEXT NOT NULL,
      business_name TEXT,
      plan_id TEXT NOT NULL,
      plan_name TEXT NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      transaction_ref TEXT NOT NULL,
      screenshot_data TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      admin_note TEXT,
      created_at TEXT NOT NULL,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS qr_code_settings (
      id TEXT PRIMARY KEY,
      qr_image_data TEXT,
      upi_id TEXT NOT NULL DEFAULT '',
      payment_instructions TEXT NOT NULL DEFAULT '',
      plan_price_label TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS owner_settings (
      id TEXT PRIMARY KEY,
      app_name TEXT NOT NULL DEFAULT 'MAYA BILLING APP',
      app_tagline TEXT NOT NULL DEFAULT 'Smart Billing, Smart Business',
      app_logo_data TEXT,
      primary_color TEXT NOT NULL DEFAULT '#0057d9',
      theme_mode TEXT NOT NULL DEFAULT 'light',
      pdf_footer TEXT NOT NULL DEFAULT 'Powered by MAYA BILLING APP',
      pdf_template TEXT NOT NULL DEFAULT 'classic-blue',
      invoice_prefix TEXT NOT NULL DEFAULT 'MAYA',
      show_gst_label INTEGER NOT NULL DEFAULT 1,
      show_watermark INTEGER NOT NULL DEFAULT 0,
      terms_text TEXT NOT NULL DEFAULT 'Goods once sold will not be taken back. Thank you for your business!',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS owner_credentials (
      id TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS signatures (
      id TEXT PRIMARY KEY,
      business_id TEXT,
      owner_global INTEGER NOT NULL DEFAULT 0,
      signature_data TEXT,
      label TEXT NOT NULL DEFAULT 'Owner Signature',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      actor_type TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT,
      role TEXT NOT NULL,
      business_id TEXT,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_codes (
      mobile TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_biz ON products(business_id);
    CREATE INDEX IF NOT EXISTS idx_customers_biz ON customers(business_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_biz ON invoices(business_id);
    CREATE INDEX IF NOT EXISTS idx_payments_biz ON payments(business_id);
    CREATE INDEX IF NOT EXISTS idx_items_inv ON invoice_items(invoice_id);
  `);
}

export async function seedInitialData() {
  const now = new Date().toISOString();

  // Owner settings
  const hasSettings = db.prepare(`SELECT id FROM owner_settings WHERE id = 'default'`).get();
  if (!hasSettings) {
    db.prepare(
      `INSERT INTO owner_settings (id, app_name, app_tagline, primary_color, theme_mode, pdf_footer, pdf_template, invoice_prefix, show_gst_label, show_watermark, terms_text, updated_at)
       VALUES ('default', 'MAYA BILLING APP', 'Smart Billing, Smart Business', '#0057d9', 'light', 'Powered by MAYA BILLING APP', 'classic-blue', 'MAYA', 1, 0, 'Goods once sold will not be taken back. Thank you for your business!', ?)`
    ).run(now);
  }

  // Plans
  const planCount = (db.prepare(`SELECT COUNT(*) as c FROM plans`).get() as { c: number }).c;
  if (planCount === 0) {
    const insertPlan = db.prepare(
      `INSERT INTO plans (id, name, price, duration_days, duration_label, max_products, features_json, is_popular, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertPlan.run(
      'plan_free',
      'Free Plan',
      0,
      36500,
      'Life Time',
      25,
      JSON.stringify(['Basic GST & Non-GST Billing', 'Customer Management', 'Invoice History & PDF', 'Up to 25 Products']),
      0,
      1,
      1
    );
    insertPlan.run(
      'plan_premium',
      'Premium Plan',
      499,
      365,
      'Year',
      -1,
      JSON.stringify(['All Billing Features', 'Unlimited Products & Customers', 'Remove Watermark', 'Advanced Sales Reports', 'Custom Templates & Signature', 'Priority Support']),
      1,
      1,
      2
    );
  }

  // QR Code settings
  const hasQr = db.prepare(`SELECT id FROM qr_code_settings WHERE id = 'default'`).get();
  if (!hasQr) {
    const upiId = 'raviarya@okaxis';
    const upiUri = `upi://pay?pa=${upiId}&pn=MAYA%20BILLING%20APP&am=499&cu=INR&tn=Premium%20Plan%20Upgrade`;
    const qrDataUrl = await QRCode.toDataURL(upiUri, {
      width: 320,
      margin: 2,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
    db.prepare(
      `INSERT INTO qr_code_settings (id, qr_image_data, upi_id, payment_instructions, plan_price_label, is_active, updated_at)
       VALUES ('default', ?, ?, 'Scan QR with PhonePe, GPay, or Paytm & pay. Upload screenshot and enter UTR reference number below.', '₹499 / Year', 1, ?)`
    ).run(qrDataUrl, upiId, now);
  }

  // Global owner signature placeholder (empty until uploaded/drawn, ready to toggle)
  const hasGlobalSig = db.prepare(`SELECT id FROM signatures WHERE owner_global = 1`).get();
  if (!hasGlobalSig) {
    db.prepare(
      `INSERT INTO signatures (id, business_id, owner_global, signature_data, label, is_enabled, updated_at)
       VALUES ('sig_owner_global', NULL, 1, NULL, 'Owner Signature', 1, ?)`
    ).run(now);
  }

  // Demo user + Maya Electronics business matching the reference mockups
  const hasDemoUser = db.prepare(`SELECT id FROM users WHERE id = 'user_demo'`).get();
  if (!hasDemoUser) {
    const insertUser = db.prepare(
      `INSERT INTO users (id, name, email, mobile, auth_provider, role, status, plan_id, plan_expiry, created_at, last_login)
       VALUES (?, ?, ?, ?, ?, 'user', ?, ?, ?, ?, ?)`
    );
    insertUser.run('user_demo', 'Ravi Arya', 'mayaelectronics@gmail.com', '9876543210', 'demo', 'active', 'plan_free', null, now, now);
    insertUser.run('user_sample_2', 'Amit Sharma', 'sharmatraders@gmail.com', '9811223344', 'google', 'active', 'plan_premium', new Date(Date.now() + 300 * 86400_000).toISOString(), now, now);
    insertUser.run('user_sample_3', 'Sunita Devi', 'sunitakiranas@gmail.com', '9933445566', 'mobile', 'inactive', 'plan_free', null, now, null);

    const insertBiz = db.prepare(
      `INSERT INTO businesses (id, user_id, business_name, business_mobile, business_email, gst_number, gst_status, address, village_city, district, state, pin_code, logo_data, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'active', ?, ?)`
    );
    insertBiz.run(
      'biz_demo',
      'user_demo',
      'Maya Electronics',
      '9876543210',
      'mayaelectronics@gmail.com',
      '22ABCDE1234F1Z5',
      'GST Registered',
      'Pairamathina Middle School ke Samane',
      'Sono',
      'Jamui',
      'Bihar',
      '811314',
      now,
      now
    );
    insertBiz.run(
      'biz_sample_2',
      'user_sample_2',
      'Sharma Hardware & Traders',
      '9811223344',
      'sharmatraders@gmail.com',
      '10ABCDE9876K1Z2',
      'GST Registered',
      'Station Road, Main Market',
      'Jhajha',
      'Jamui',
      'Bihar',
      '811308',
      now,
      now
    );

    // Demo subscriptions
    const insertSub = db.prepare(
      `INSERT INTO subscriptions (id, user_id, business_id, plan_id, plan_name, price, status, starts_at, expires_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
    );
    insertSub.run('sub_demo', 'user_demo', 'biz_demo', 'plan_free', 'Free Plan', 0, now, null, now);
    insertSub.run('sub_sample_2', 'user_sample_2', 'biz_sample_2', 'plan_premium', 'Premium Plan', 499, now, new Date(Date.now() + 300 * 86400_000).toISOString(), now);

    // Demo Products
    const insertProd = db.prepare(
      `INSERT INTO products (id, business_id, name, purchase_price, selling_price, category, gst_rate, unit, stock_qty, created_at, updated_at)
       VALUES (?, 'biz_demo', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertProd.run('prod_1', 'Ceiling Fan 1200mm', 1420, 1825, 'Fans & Cooling', 18, 'Pcs', 28, now, now);
    insertProd.run('prod_2', 'LED Bulb 9W Pack', 65, 110, 'Lighting', 12, 'Pcs', 140, now, now);
    insertProd.run('prod_3', 'Mixer Grinder 750W', 2350, 3150, 'Appliances', 18, 'Pcs', 12, now, now);
    insertProd.run('prod_4', 'Stabilizer 4KVA', 3100, 4200, 'Power Backup', 18, 'Pcs', 9, now, now);
    insertProd.run('prod_5', 'Electric Iron 1000W', 580, 850, 'Appliances', 18, 'Pcs', 34, now, now);
    insertProd.run('prod_6', 'Switchboard 6 Module', 290, 440, 'Electricals', 18, 'Set', 50, now, now);
    insertProd.run('prod_7', 'Extension Cord 4-Way', 220, 360, 'Accessories', 18, 'Pcs', 45, now, now);
    insertProd.run('prod_8', 'Inverter Battery 150Ah', 10500, 12900, 'Power Backup', 28, 'Pcs', 6, now, now);

    // Demo Customers
    const insertCust = db.prepare(
      `INSERT INTO customers (id, business_id, name, mobile, address, email, created_at, updated_at)
       VALUES (?, 'biz_demo', ?, ?, ?, ?, ?, ?)`
    );
    insertCust.run('cust_1', 'Vijay Kumar', '9876543210', 'Sono, Jamui, Bihar', 'vijay@example.com', now, now);
    insertCust.run('cust_2', 'Manoj Verma', '9431209876', 'Chakai Road, Jamui', '', now, now);
    insertCust.run('cust_3', 'Priya Singh', '8877665544', 'Jhajha Bazaar, Jamui', 'priya@example.com', now, now);
    insertCust.run('cust_4', 'Ramesh Prasad', '9123456789', 'Keshopur, Sono', '', now, now);

    // Demo Invoices
    const today = new Date().toISOString().slice(0, 10);
    const yesterday = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);
    const twoDaysAgo = new Date(Date.now() - 2 * 86400_000).toISOString().slice(0, 10);
    const fiveDaysAgo = new Date(Date.now() - 5 * 86400_000).toISOString().slice(0, 10);

    const insertInv = db.prepare(
      `INSERT INTO invoices (id, business_id, customer_id, invoice_number, invoice_date, customer_name, customer_mobile, customer_address, subtotal, discount, gst_rate, gst_amount, grand_total, paid_amount, balance_amount, payment_method, payment_status, notes, pdf_saved, created_at)
       VALUES (?, 'biz_demo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    );
    const insertItem = db.prepare(
      `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, quantity, price, discount, gst_rate, total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertPay = db.prepare(
      `INSERT INTO payments (id, business_id, invoice_id, amount, payment_method, reference_no, notes, paid_at)
       VALUES (?, 'biz_demo', ?, ?, ?, ?, ?, ?)`
    );

    // Invoice 1 (Matches mockup: Fan ₹1,825 + 18% GST = ₹2,154, Paid ₹2,000, Bal ₹154)
    insertInv.run('inv_1', 'cust_1', 'MAYA-1001', today, 'Vijay Kumar', '9876543210', 'Sono, Jamui, Bihar', 1825, 0, 18, 329, 2154, 2000, 154, 'UPI', 'Partially Paid', '1 year warranty on motor', now);
    insertItem.run('item_1', 'inv_1', 'prod_1', 'Ceiling Fan 1200mm', 1, 1825, 0, 18, 1825);
    insertPay.run('pay_1', 'inv_1', 2000, 'UPI', 'UTR4321098765', 'Initial UPI payment', now);

    // Invoice 2 (Today Paid)
    insertInv.run('inv_2', 'cust_2', 'MAYA-1002', today, 'Manoj Verma', '9431209876', 'Chakai Road, Jamui', 10346, 0, 18, 1862, 12208, 12208, 0, 'Cash', 'Paid', 'Delivered at shop', now);
    insertItem.run('item_2', 'inv_2', 'prod_3', 'Mixer Grinder 750W', 2, 3150, 0, 18, 6300);
    insertItem.run('item_3', 'inv_2', 'prod_4', 'Stabilizer 4KVA', 1, 4046, 0, 18, 4046);
    insertPay.run('pay_2', 'inv_2', 12208, 'Cash', '', 'Full cash payment', now);

    // Invoice 3 (Yesterday Paid)
    insertInv.run('inv_3', 'cust_3', 'MAYA-1003', yesterday, 'Priya Singh', '8877665544', 'Jhajha Bazaar, Jamui', 12900, 0, 18, 2322, 15222, 15222, 0, 'Bank Transfer', 'Paid', 'NEFT received', now);
    insertItem.run('item_4', 'inv_3', 'prod_8', 'Inverter Battery 150Ah', 1, 12900, 0, 18, 12900);
    insertPay.run('pay_3', 'inv_3', 15222, 'Bank Transfer', 'NEFT998812', 'Battery order', yesterday + 'T11:30:00.000Z');

    // Invoice 4 (Two days ago Unpaid)
    insertInv.run('inv_4', 'cust_4', 'MAYA-1004', twoDaysAgo, 'Ramesh Prasad', '9123456789', 'Keshopur, Sono', 3400, 100, 18, 594, 3894, 0, 3894, 'Cash', 'Unpaid', 'Credit for 1 week', now);
    insertItem.run('item_5', 'inv_4', 'prod_5', 'Electric Iron 1000W', 4, 850, 0, 18, 3400);

    // Invoice 5 (Five days ago Paid)
    insertInv.run('inv_5', 'cust_1', 'MAYA-1005', fiveDaysAgo, 'Vijay Kumar', '9876543210', 'Sono, Jamui, Bihar', 2950, 0, 12, 354, 3304, 3304, 0, 'UPI', 'Paid', '', now);
    insertItem.run('item_6', 'inv_5', 'prod_2', 'LED Bulb 9W Pack', 15, 110, 0, 12, 1650);
    insertItem.run('item_7', 'inv_5', 'prod_6', 'Switchboard 6 Module', 3, 433.33, 0, 12, 1300);
    insertPay.run('pay_4', 'inv_5', 3304, 'UPI', 'UPI776511', 'Settled via GPay', fiveDaysAgo + 'T15:10:00.000Z');

    // Sample Upgrade Request
    db.prepare(
      `INSERT INTO upgrade_requests (id, user_id, business_id, user_name, business_name, plan_id, plan_name, amount, transaction_ref, screenshot_data, status, admin_note, created_at, reviewed_at)
       VALUES ('upg_sample_1', 'user_demo', 'biz_demo', 'Ravi Arya', 'Maya Electronics', 'plan_premium', 'Premium Plan', 499, '436289104512', NULL, 'pending', NULL, ?, NULL)`
    ).run(now);

    // Initial activity logs
    const insertLog = db.prepare(
      `INSERT INTO activity_logs (id, actor_type, actor_id, actor_name, action, entity_type, entity_id, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertLog.run('log_init_1', 'system', 'sys', 'System', 'INIT', 'database', 'maya_billing', 'Initialized MAYA BILLING APP database and default plans', now);
    insertLog.run('log_init_2', 'user', 'user_demo', 'Ravi Arya', 'INVOICE_CREATED', 'invoice', 'inv_1', 'Created invoice MAYA-1001 for Vijay Kumar (₹2,154)', now);
    insertLog.run('log_init_3', 'user', 'user_demo', 'Ravi Arya', 'UPGRADE_REQUESTED', 'upgrade_request', 'upg_sample_1', 'Requested Premium Plan (₹499) · Ref: 436289104512', now);
  }
}

initSchema();
