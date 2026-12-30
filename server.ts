import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { db, uid, seedInitialData } from './server/db.ts';
import {
  hashSecret,
  verifySecret,
  timingSafeEqualString,
  createSession,
  deleteSession,
  updateSessionBusiness,
  setAuthCookie,
  clearAuthCookie,
  extractToken,
  requireUser,
  requireBusiness,
  requireOwner,
  isValidImageDataUrl,
  logActivity,
} from './server/auth.ts';
import crypto from 'node:crypto';

const isProd = process.env.NODE_ENV === 'production';

function resolvePort(): number {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--port' && args[i + 1]) {
      const n = Number(args[i + 1]);
      if (Number.isFinite(n) && n > 0) return n;
    }
    if (arg.startsWith('--port=')) {
      const n = Number(arg.slice('--port='.length));
      if (Number.isFinite(n) && n > 0) return n;
    }
  }
  if (isProd && process.env.PORT) {
    const n = Number(process.env.PORT);
    if (Number.isFinite(n) && n > 0) return n;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT || 0);
  if (Number.isFinite(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  if (process.env.DEFAULT_APP_PORT) {
    const n = Number(process.env.DEFAULT_APP_PORT);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return 3000;
}

const PORT = resolvePort();

function getOwnerSettings() {
  return db.prepare(`SELECT * FROM owner_settings WHERE id = 'default'`).get() as Record<string, unknown>;
}

function getQrSettings() {
  return db.prepare(`SELECT * FROM qr_code_settings WHERE id = 'default'`).get() as Record<string, unknown>;
}

function getActivePlans() {
  const rows = db.prepare(`SELECT * FROM plans ORDER BY sort_order ASC, price ASC`).all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    ...r,
    features: JSON.parse(String(r.features_json || '[]')),
    is_popular: Boolean(r.is_popular),
    is_active: Boolean(r.is_active),
  }));
}

function getUserPayload(userId: string) {
  const user = db.prepare(`SELECT id, name, email, mobile, auth_provider, role, status, plan_id, plan_expiry, created_at, last_login FROM users WHERE id = ?`).get(userId) as Record<string, unknown> | undefined;
  if (!user) return null;
  const business = db.prepare(`SELECT * FROM businesses WHERE user_id = ? LIMIT 1`).get(userId) as Record<string, unknown> | undefined;
  const plan = db.prepare(`SELECT * FROM plans WHERE id = ?`).get(String(user.plan_id)) as Record<string, unknown> | undefined;
  return {
    user: {
      ...user,
      plan_name: plan?.name || 'Free Plan',
    },
    business: business || null,
  };
}

function recalculateInvoiceStatus(grandTotal: number, paidAmount: number): { balance: number; status: 'Paid' | 'Unpaid' | 'Partially Paid' } {
  const balance = Math.max(0, Math.round((grandTotal - paidAmount) * 100) / 100);
  if (paidAmount <= 0) return { balance: grandTotal, status: 'Unpaid' };
  if (balance <= 0.01) return { balance: 0, status: 'Paid' };
  return { balance, status: 'Partially Paid' };
}

function getNextInvoiceNumber(businessId: string): string {
  const settings = getOwnerSettings();
  const prefix = String(settings?.invoice_prefix || 'MAYA').replace(/[^A-Za-z0-9]/g, '').toUpperCase() || 'MAYA';
  const countRow = db.prepare(`SELECT COUNT(*) as c FROM invoices WHERE business_id = ?`).get(businessId) as { c: number };
  let seq = 1001 + countRow.c;
  let candidate = `${prefix}-${seq}`;
  while (db.prepare(`SELECT id FROM invoices WHERE business_id = ? AND invoice_number = ?`).get(businessId, candidate)) {
    seq += 1;
    candidate = `${prefix}-${seq}`;
  }
  return candidate;
}

function getEffectiveSignature(businessId: string | null) {
  if (businessId) {
    const bizSig = db.prepare(`SELECT * FROM signatures WHERE business_id = ? LIMIT 1`).get(businessId) as Record<string, unknown> | undefined;
    if (bizSig && bizSig.signature_data) {
      return bizSig;
    }
  }
  const ownerSig = db.prepare(`SELECT * FROM signatures WHERE owner_global = 1 LIMIT 1`).get() as Record<string, unknown> | undefined;
  return ownerSig || null;
}

async function start() {
  await seedInitialData();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  // ==================== PUBLIC CONFIG ====================
  app.get('/api/public/config', (_req, res) => {
    const settings = getOwnerSettings();
    const plans = getActivePlans().filter((p) => p.is_active);
    const qr = getQrSettings();
    const ownerSig = db.prepare(`SELECT is_enabled, label, signature_data FROM signatures WHERE owner_global = 1 LIMIT 1`).get() as Record<string, unknown> | undefined;
    const sms = getSmsConfigStatus();
    res.json({
      settings,
      plans,
      qr,
      ownerSignature: ownerSig || null,
      smsConfigured: sms.configured,
      smsProvider: sms.provider,
    });
  });

  function getSmsConfigStatus(): { configured: boolean; provider: 'Fast2SMS' | 'Twilio' | null } {
    if ((process.env.FAST2SMS_API_KEY || '').trim()) {
      return { configured: true, provider: 'Fast2SMS' };
    }
    const sid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
    const tok = (process.env.TWILIO_AUTH_TOKEN || '').trim();
    const from = (process.env.TWILIO_FROM_NUMBER || '').trim();
    if (sid && tok && from && /^AC[a-zA-Z0-9]{32}$/.test(sid)) {
      return { configured: true, provider: 'Twilio' };
    }
    return { configured: false, provider: null };
  }

  // ==================== USER AUTH ====================
  app.get('/api/auth/me', requireUser, (req, res) => {
    const payload = getUserPayload(req.auth!.userId!);
    if (!payload) {
      res.status(401).json({ error: 'User not found.' });
      return;
    }
    res.json(payload);
  });

  app.post('/api/auth/demo', (req, res) => {
    const now = new Date().toISOString();
    const demoUser = db.prepare(`SELECT id FROM users WHERE id = 'user_demo'`).get() as { id: string } | undefined;
    if (!demoUser) {
      res.status(404).json({ error: 'Demo account unavailable.' });
      return;
    }
    db.prepare(`UPDATE users SET status = 'active', last_login = ? WHERE id = 'user_demo'`).run(now);
    const biz = db.prepare(`SELECT id FROM businesses WHERE user_id = 'user_demo' LIMIT 1`).get() as { id: string } | undefined;
    const { token } = createSession('user', 'user_demo', biz?.id || null);
    setAuthCookie(res, req, token, 'maya_user_session', 7 * 86400);
    logActivity('user', 'user_demo', 'Ravi Arya', 'LOGIN', 'user', 'user_demo', 'Logged in via Demo Login');
    res.json({ token, ...getUserPayload('user_demo') });
  });

  app.post('/api/auth/google', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const name = String(req.body?.name || '').trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid Gmail or Google email address.' });
      return;
    }
    const displayName = name || email.split('@')[0].replace(/[._-]/g, ' ');
    const now = new Date().toISOString();
    let user = db.prepare(`SELECT id, status FROM users WHERE email = ? LIMIT 1`).get(email) as { id: string; status: string } | undefined;
    if (user && user.status !== 'active') {
      res.status(403).json({ error: 'This account has been deactivated by the owner.' });
      return;
    }
    if (!user) {
      const id = uid('user');
      db.prepare(
        `INSERT INTO users (id, name, email, mobile, auth_provider, role, status, plan_id, plan_expiry, created_at, last_login)
         VALUES (?, ?, ?, '', 'google', 'user', 'active', 'plan_free', NULL, ?, ?)`
      ).run(id, displayName, email, now, now);
      user = { id, status: 'active' };
      logActivity('user', id, displayName, 'SIGNUP', 'user', id, `New Google/Gmail login: ${email}`);
    } else {
      db.prepare(`UPDATE users SET last_login = ? WHERE id = ?`).run(now, user.id);
      logActivity('user', user.id, displayName, 'LOGIN', 'user', user.id, `Google/Gmail login: ${email}`);
    }
    const biz = db.prepare(`SELECT id FROM businesses WHERE user_id = ? LIMIT 1`).get(user.id) as { id: string } | undefined;
    const { token } = createSession('user', user.id, biz?.id || null);
    setAuthCookie(res, req, token, 'maya_user_session', 7 * 86400);
    res.json({ token, ...getUserPayload(user.id) });
  });

  function normalizeIndianMobile(raw: unknown): string {
    let digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 12 && digits.startsWith('91')) {
      digits = digits.slice(2);
    } else if (digits.length === 11 && digits.startsWith('0')) {
      digits = digits.slice(1);
    }
    return digits;
  }

  async function dispatchOtpSms(mobile10: string, code: string): Promise<{ mode: 'sms' | 'preview'; provider?: string; error?: string }> {
    const fast2smsKey = (process.env.FAST2SMS_API_KEY || '').trim();
    if (fast2smsKey) {
      try {
        const resp = await fetch('https://www.fast2sms.com/dev/bulkV2', {
          method: 'POST',
          headers: {
            authorization: fast2smsKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            route: 'otp',
            variables_values: code,
            numbers: mobile10,
          }),
        });
        const data = await resp.json().catch(() => ({})) as { return?: boolean; message?: string | string[] };
        if (resp.ok && data.return !== false) {
          return { mode: 'sms', provider: 'Fast2SMS' };
        }
        const msg = Array.isArray(data.message) ? data.message.join(', ') : (data.message || 'Fast2SMS rejected the request.');
        return { mode: 'preview', error: msg };
      } catch {
        return { mode: 'preview', error: 'Unable to reach Fast2SMS gateway.' };
      }
    }

    const twilioSid = (process.env.TWILIO_ACCOUNT_SID || '').trim();
    const twilioToken = (process.env.TWILIO_AUTH_TOKEN || '').trim();
    const twilioFrom = (process.env.TWILIO_FROM_NUMBER || '').trim();
    if (twilioSid && twilioToken && twilioFrom && /^AC[a-zA-Z0-9]{32}$/.test(twilioSid)) {
      try {
        const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
        const body = new URLSearchParams({
          To: `+91${mobile10}`,
          From: twilioFrom,
          Body: `Your MAYA BILLING APP login OTP is ${code}. Valid for 5 minutes. Do not share it.`,
        });
        const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: body.toString(),
        });
        if (resp.ok) {
          return { mode: 'sms', provider: 'Twilio' };
        }
        const errData = await resp.json().catch(() => ({})) as { message?: string };
        return { mode: 'preview', error: errData.message || 'Twilio rejected the SMS request.' };
      } catch {
        return { mode: 'preview', error: 'Unable to reach Twilio gateway.' };
      }
    }

    return { mode: 'preview' };
  }

  app.post('/api/auth/otp/send', async (req, res) => {
    const mobile = normalizeIndianMobile(req.body?.mobile);
    if (mobile.length !== 10 || !/^[6-9]\d{9}$/.test(mobile)) {
      res.status(400).json({ error: 'Enter a valid 10-digit Indian mobile number (without +91 or spaces).' });
      return;
    }
    const code = String(crypto.randomInt(100000, 999999));
    const { hash, salt } = hashSecret(code);
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    db.prepare(
      `INSERT INTO otp_codes (mobile, code_hash, salt, expires_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(mobile) DO UPDATE SET code_hash = excluded.code_hash, salt = excluded.salt, expires_at = excluded.expires_at`
    ).run(mobile, hash, salt, expiresAt);

    const delivery = await dispatchOtpSms(mobile, code);
    if (delivery.mode === 'sms') {
      res.json({
        sent: true,
        mobile,
        deliveryMode: 'sms',
        provider: delivery.provider,
        message: `OTP sent via ${delivery.provider} SMS to +91 ${mobile}. Valid for 5 minutes.`,
      });
      return;
    }

    res.json({
      sent: true,
      mobile,
      deliveryMode: 'preview',
      previewCode: code,
      smsError: delivery.error || null,
      message: `OTP generated for +91 ${mobile}. Valid for 5 minutes.`,
    });
  });

  app.post('/api/auth/otp/verify', (req, res) => {
    const mobile = normalizeIndianMobile(req.body?.mobile);
    const code = String(req.body?.otp || '').replace(/\D/g, '');
    if (mobile.length !== 10 || code.length !== 6) {
      res.status(400).json({ error: 'Provide a valid 10-digit mobile number and 6-digit OTP.' });
      return;
    }
    const row = db.prepare(`SELECT code_hash, salt, expires_at FROM otp_codes WHERE mobile = ?`).get(mobile) as { code_hash: string; salt: string; expires_at: string } | undefined;
    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'OTP expired or not found. Please request a new OTP.' });
      return;
    }
    if (!verifySecret(code, row.code_hash, row.salt)) {
      res.status(400).json({ error: 'Invalid OTP code. Please try again.' });
      return;
    }
    db.prepare(`DELETE FROM otp_codes WHERE mobile = ?`).run(mobile);
    const now = new Date().toISOString();
    let user = db.prepare(`SELECT id, name, status FROM users WHERE mobile = ? LIMIT 1`).get(mobile) as { id: string; name: string; status: string } | undefined;
    if (user && user.status !== 'active') {
      res.status(403).json({ error: 'This account has been deactivated by the owner.' });
      return;
    }
    if (!user) {
      const id = uid('user');
      const displayName = `Business ${mobile.slice(-4)}`;
      db.prepare(
        `INSERT INTO users (id, name, email, mobile, auth_provider, role, status, plan_id, plan_expiry, created_at, last_login)
         VALUES (?, ?, '', ?, 'mobile', 'user', 'active', 'plan_free', NULL, ?, ?)`
      ).run(id, displayName, mobile, now, now);
      user = { id, name: displayName, status: 'active' };
      logActivity('user', id, displayName, 'SIGNUP', 'user', id, `New mobile OTP signup: ${mobile}`);
    } else {
      db.prepare(`UPDATE users SET last_login = ? WHERE id = ?`).run(now, user.id);
      logActivity('user', user.id, user.name, 'LOGIN', 'user', user.id, `Mobile OTP login: ${mobile}`);
    }
    const biz = db.prepare(`SELECT id FROM businesses WHERE user_id = ? LIMIT 1`).get(user.id) as { id: string } | undefined;
    const { token } = createSession('user', user.id, biz?.id || null);
    setAuthCookie(res, req, token, 'maya_user_session', 7 * 86400);
    res.json({ token, ...getUserPayload(user.id) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const { token } = extractToken(req, 'user');
    if (token) deleteSession(token);
    clearAuthCookie(res, req, 'maya_user_session');
    res.json({ ok: true });
  });

  // ==================== BUSINESS PROFILE ====================
  app.get('/api/business', requireUser, (req, res) => {
    const biz = db.prepare(`SELECT * FROM businesses WHERE user_id = ? LIMIT 1`).get(req.auth!.userId!);
    const sig = biz ? getEffectiveSignature((biz as { id: string }).id) : null;
    res.json({ business: biz || null, signature: sig });
  });

  function saveBusinessSignatureHelper(bizId: string, b: Record<string, unknown>, now: string) {
    if (!b.signature_data && !b.remove_signature && b.signature_enabled === undefined && b.signature_label === undefined) {
      return;
    }
    const existingSig = db.prepare(`SELECT id, signature_data, label, is_enabled FROM signatures WHERE business_id = ? LIMIT 1`).get(bizId) as { id: string; signature_data: string | null; label: string; is_enabled: number } | undefined;
    let nextData: string | null = existingSig?.signature_data || null;
    if (b.remove_signature) {
      nextData = null;
    } else if (b.signature_data) {
      if (isValidImageDataUrl(b.signature_data)) {
        nextData = b.signature_data;
      }
    }
    const nextLabel = String(b.signature_label ?? existingSig?.label ?? 'Owner Signature').trim() || 'Owner Signature';
    const nextEnabled = b.signature_enabled === false || b.signature_enabled === 0 ? 0 : (b.signature_enabled === true || b.signature_enabled === 1 ? 1 : (existingSig?.is_enabled ?? 1));
    if (existingSig) {
      db.prepare(`UPDATE signatures SET signature_data=?, label=?, is_enabled=?, updated_at=? WHERE id=?`).run(nextData, nextLabel, nextEnabled, now, existingSig.id);
    } else {
      db.prepare(`INSERT INTO signatures (id, business_id, owner_global, signature_data, label, is_enabled, updated_at) VALUES (?, ?, 0, ?, ?, ?, ?)`).run(uid('sig'), bizId, nextData, nextLabel, nextEnabled, now);
    }
  }

  app.post('/api/business', requireUser, (req, res) => {
    const b = req.body || {};
    const businessName = String(b.business_name || '').trim();
    const businessMobile = normalizeIndianMobile(b.business_mobile);
    const address = String(b.address || '').trim();
    if (!businessName) {
      res.status(400).json({ error: 'Business Name is required.' });
      return;
    }
    if (businessMobile.length !== 10 || !/^[6-9]\d{9}$/.test(businessMobile)) {
      res.status(400).json({ error: 'Valid 10-digit Business Mobile Number is required.' });
      return;
    }
    if (!address) {
      res.status(400).json({ error: 'Complete Business Address is required.' });
      return;
    }
    const logoData = b.logo_data ? (isValidImageDataUrl(b.logo_data) ? b.logo_data : null) : null;
    const now = new Date().toISOString();
    const existing = db.prepare(`SELECT id FROM businesses WHERE user_id = ? LIMIT 1`).get(req.auth!.userId!) as { id: string } | undefined;
    const gstStatus = b.gst_status === 'GST Registered' ? 'GST Registered' : 'Non-GST';

    if (existing) {
      db.prepare(
        `UPDATE businesses SET business_name=?, business_mobile=?, business_email=?, gst_number=?, gst_status=?,
         address=?, village_city=?, district=?, state=?, pin_code=?, logo_data=COALESCE(?, logo_data), updated_at=?
         WHERE id=?`
      ).run(
        businessName,
        businessMobile,
        String(b.business_email || '').trim(),
        String(b.gst_number || '').trim().toUpperCase(),
        gstStatus,
        address,
        String(b.village_city || '').trim(),
        String(b.district || '').trim(),
        String(b.state || '').trim(),
        String(b.pin_code || '').trim(),
        logoData,
        now,
        existing.id
      );
      if (b.remove_logo) {
        db.prepare(`UPDATE businesses SET logo_data = NULL WHERE id = ?`).run(existing.id);
      }
      saveBusinessSignatureHelper(existing.id, b, now);
      updateSessionBusiness(req.auth!.token, existing.id);
      logActivity('user', req.auth!.userId!, businessName, 'BUSINESS_UPDATED', 'business', existing.id, `Updated business details for ${businessName}`);
      const updated = db.prepare(`SELECT * FROM businesses WHERE id = ?`).get(existing.id);
      res.json({ business: updated });
      return;
    }

    const id = uid('biz');
    db.prepare(
      `INSERT INTO businesses (id, user_id, business_name, business_mobile, business_email, gst_number, gst_status, address, village_city, district, state, pin_code, logo_data, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`
    ).run(
      id,
      req.auth!.userId!,
      businessName,
      businessMobile,
      String(b.business_email || '').trim(),
      String(b.gst_number || '').trim().toUpperCase(),
      gstStatus,
      address,
      String(b.village_city || '').trim(),
      String(b.district || '').trim(),
      String(b.state || '').trim(),
      String(b.pin_code || '').trim(),
      logoData,
      now,
      now
    );
    saveBusinessSignatureHelper(id, b, now);
    updateSessionBusiness(req.auth!.token, id);
    db.prepare(`INSERT INTO subscriptions (id, user_id, business_id, plan_id, plan_name, price, status, starts_at, expires_at, updated_at) VALUES (?, ?, ?, 'plan_free', 'Free Plan', 0, 'active', ?, NULL, ?)`).run(uid('sub'), req.auth!.userId!, id, now, now);
    logActivity('user', req.auth!.userId!, businessName, 'BUSINESS_REGISTERED', 'business', id, `Registered new business: ${businessName}`);
    const created = db.prepare(`SELECT * FROM businesses WHERE id = ?`).get(id);
    res.status(201).json({ business: created });
  });

  app.put('/api/business', requireUser, (req, res) => {
    const b = req.body || {};
    const existing = db.prepare(`SELECT id FROM businesses WHERE user_id = ? LIMIT 1`).get(req.auth!.userId!) as { id: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Business not registered yet.' });
      return;
    }
    const businessName = String(b.business_name || '').trim();
    const businessMobile = normalizeIndianMobile(b.business_mobile);
    const address = String(b.address || '').trim();
    if (!businessName) {
      res.status(400).json({ error: 'Business Name is required.' });
      return;
    }
    if (businessMobile.length !== 10 || !/^[6-9]\d{9}$/.test(businessMobile)) {
      res.status(400).json({ error: 'Valid 10-digit Business Mobile Number is required.' });
      return;
    }
    if (!address) {
      res.status(400).json({ error: 'Complete Business Address is required.' });
      return;
    }
    const logoData = b.logo_data ? (isValidImageDataUrl(b.logo_data) ? b.logo_data : null) : null;
    const now = new Date().toISOString();
    const gstStatus = b.gst_status === 'GST Registered' ? 'GST Registered' : 'Non-GST';
    db.prepare(
      `UPDATE businesses SET business_name=?, business_mobile=?, business_email=?, gst_number=?, gst_status=?,
       address=?, village_city=?, district=?, state=?, pin_code=?, logo_data=COALESCE(?, logo_data), updated_at=?
       WHERE id=?`
    ).run(
      businessName,
      businessMobile,
      String(b.business_email || '').trim(),
      String(b.gst_number || '').trim().toUpperCase(),
      gstStatus,
      address,
      String(b.village_city || '').trim(),
      String(b.district || '').trim(),
      String(b.state || '').trim(),
      String(b.pin_code || '').trim(),
      logoData,
      now,
      existing.id
    );
    if (b.remove_logo) {
      db.prepare(`UPDATE businesses SET logo_data = NULL WHERE id = ?`).run(existing.id);
    }
    saveBusinessSignatureHelper(existing.id, b, now);
    logActivity('user', req.auth!.userId!, businessName, 'BUSINESS_UPDATED', 'business', existing.id, `Updated settings for ${businessName}`);
    const updated = db.prepare(`SELECT * FROM businesses WHERE id = ?`).get(existing.id);
    res.json({ business: updated });
  });

  app.get('/api/signature', requireBusiness, (req, res) => {
    const bizSig = db.prepare(`SELECT * FROM signatures WHERE business_id = ? LIMIT 1`).get(req.auth!.businessId!) || null;
    const ownerSig = db.prepare(`SELECT * FROM signatures WHERE owner_global = 1 LIMIT 1`).get() || null;
    res.json({ businessSignature: bizSig, ownerSignature: ownerSig, effective: getEffectiveSignature(req.auth!.businessId!) });
  });

  app.put('/api/signature', requireBusiness, (req, res) => {
    const { signature_data, is_enabled, label, remove } = req.body || {};
    const now = new Date().toISOString();
    const existing = db.prepare(`SELECT id FROM signatures WHERE business_id = ? LIMIT 1`).get(req.auth!.businessId!) as { id: string } | undefined;
    const cleanData = remove ? null : (signature_data ? (isValidImageDataUrl(signature_data) ? signature_data : undefined) : undefined);
    if (!remove && signature_data && cleanData === undefined) {
      res.status(400).json({ error: 'Invalid signature image format.' });
      return;
    }
    if (existing) {
      db.prepare(
        `UPDATE signatures SET signature_data = ?, label = ?, is_enabled = ?, updated_at = ? WHERE id = ?`
      ).run(
        remove ? null : (cleanData !== undefined ? cleanData : (db.prepare(`SELECT signature_data FROM signatures WHERE id = ?`).get(existing.id) as { signature_data: string | null }).signature_data),
        String(label || 'Owner Signature').trim(),
        is_enabled === false ? 0 : 1,
        now,
        existing.id
      );
    } else {
      db.prepare(
        `INSERT INTO signatures (id, business_id, owner_global, signature_data, label, is_enabled, updated_at)
         VALUES (?, ?, 0, ?, ?, ?, ?)`
      ).run(uid('sig'), req.auth!.businessId!, remove ? null : (cleanData || null), String(label || 'Owner Signature').trim(), is_enabled === false ? 0 : 1, now);
    }
    const updated = db.prepare(`SELECT * FROM signatures WHERE business_id = ? LIMIT 1`).get(req.auth!.businessId!);
    res.json({ businessSignature: updated, effective: getEffectiveSignature(req.auth!.businessId!) });
  });

  // ==================== DASHBOARD ====================
  app.get('/api/dashboard', requireBusiness, (req, res) => {
    const bizId = req.auth!.businessId!;
    const today = new Date().toISOString().slice(0, 10);

    const totals = db.prepare(
      `SELECT
        COALESCE(SUM(grand_total), 0) AS total_sales,
        COALESCE(SUM(CASE WHEN invoice_date = ? THEN grand_total ELSE 0 END), 0) AS today_sales,
        COUNT(*) AS total_invoices,
        COALESCE(SUM(paid_amount), 0) AS paid_amount,
        COALESCE(SUM(balance_amount), 0) AS unpaid_amount
       FROM invoices WHERE business_id = ?`
    ).get(today, bizId) as Record<string, number>;

    const customerCount = (db.prepare(`SELECT COUNT(*) as c FROM customers WHERE business_id = ?`).get(bizId) as { c: number }).c;
    const productCount = (db.prepare(`SELECT COUNT(*) as c FROM products WHERE business_id = ?`).get(bizId) as { c: number }).c;
    const recentInvoices = db.prepare(
      `SELECT id, invoice_number, invoice_date, customer_name, customer_mobile, grand_total, paid_amount, balance_amount, payment_status, payment_method
       FROM invoices WHERE business_id = ? ORDER BY created_at DESC LIMIT 6`
    ).all(bizId);

    const dailySales = db.prepare(
      `SELECT invoice_date as date, ROUND(SUM(grand_total), 2) as sales, ROUND(SUM(paid_amount), 2) as collected, COUNT(*) as count
       FROM invoices WHERE business_id = ?
       GROUP BY invoice_date ORDER BY invoice_date DESC LIMIT 10`
    ).all(bizId).reverse();

    res.json({
      stats: {
        totalSales: Number(totals.total_sales || 0),
        todaySales: Number(totals.today_sales || 0),
        totalInvoices: Number(totals.total_invoices || 0),
        paidAmount: Number(totals.paid_amount || 0),
        unpaidAmount: Number(totals.unpaid_amount || 0),
        totalCustomers: customerCount,
        totalProducts: productCount,
      },
      recentInvoices,
      dailySales,
    });
  });

  // ==================== PRODUCTS ====================
  app.get('/api/products', requireBusiness, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim();
    let sql = `SELECT * FROM products WHERE business_id = ?`;
    const params: (string | number)[] = [req.auth!.businessId!];
    if (q) {
      sql += ` AND (LOWER(name) LIKE ? OR LOWER(category) LIKE ?)`;
      params.push(`%${q}%`, `%${q}%`);
    }
    if (category && category !== 'All') {
      sql += ` AND category = ?`;
      params.push(category);
    }
    sql += ` ORDER BY updated_at DESC`;
    const products = db.prepare(sql).all(...params);
    res.json({ products });
  });

  app.post('/api/products', requireBusiness, (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const sellingPrice = Number(b.selling_price);
    const purchasePrice = Number(b.purchase_price || 0);
    if (!name || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
      res.status(400).json({ error: 'Valid product name and selling price are required.' });
      return;
    }
    // Check plan limit
    const user = db.prepare(`SELECT plan_id FROM users WHERE id = ?`).get(req.auth!.userId!) as { plan_id: string };
    const plan = db.prepare(`SELECT max_products, name FROM plans WHERE id = ?`).get(user.plan_id) as { max_products: number; name: string } | undefined;
    if (plan && plan.max_products > 0) {
      const count = (db.prepare(`SELECT COUNT(*) as c FROM products WHERE business_id = ?`).get(req.auth!.businessId!) as { c: number }).c;
      if (count >= plan.max_products) {
        res.status(403).json({ error: `Your ${plan.name} allows up to ${plan.max_products} products. Upgrade to Premium for unlimited products.` });
        return;
      }
    }
    const id = uid('prod');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO products (id, business_id, name, purchase_price, selling_price, category, gst_rate, unit, stock_qty, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      req.auth!.businessId!,
      name,
      Math.max(0, purchasePrice),
      Math.max(0, sellingPrice),
      String(b.category || 'General').trim(),
      Math.max(0, Math.min(100, Number(b.gst_rate || 0))),
      String(b.unit || 'Pcs').trim(),
      Math.max(0, Math.floor(Number(b.stock_qty || 0))),
      now,
      now
    );
    const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    logActivity('user', req.auth!.userId!, 'Business User', 'PRODUCT_ADDED', 'product', id, `Added product ${name}`);
    res.status(201).json({ product });
  });

  app.put('/api/products/:id', requireBusiness, (req, res) => {
    const id = req.params.id;
    const existing = db.prepare(`SELECT id FROM products WHERE id = ? AND business_id = ?`).get(id, req.auth!.businessId!);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const sellingPrice = Number(b.selling_price);
    if (!name || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
      res.status(400).json({ error: 'Valid product name and selling price are required.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE products SET name=?, purchase_price=?, selling_price=?, category=?, gst_rate=?, unit=?, stock_qty=?, updated_at=?
       WHERE id=? AND business_id=?`
    ).run(
      name,
      Math.max(0, Number(b.purchase_price || 0)),
      Math.max(0, sellingPrice),
      String(b.category || 'General').trim(),
      Math.max(0, Math.min(100, Number(b.gst_rate || 0))),
      String(b.unit || 'Pcs').trim(),
      Math.max(0, Math.floor(Number(b.stock_qty || 0))),
      now,
      id,
      req.auth!.businessId!
    );
    const product = db.prepare(`SELECT * FROM products WHERE id = ?`).get(id);
    res.json({ product });
  });

  app.delete('/api/products/:id', requireBusiness, (req, res) => {
    const resDel = db.prepare(`DELETE FROM products WHERE id = ? AND business_id = ?`).run(req.params.id, req.auth!.businessId!);
    if (resDel.changes === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ==================== CUSTOMERS ====================
  app.get('/api/customers', requireBusiness, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    let sql = `
      SELECT c.*,
        COUNT(i.id) as invoice_count,
        COALESCE(SUM(i.grand_total), 0) as total_billed,
        COALESCE(SUM(i.paid_amount), 0) as total_paid,
        COALESCE(SUM(i.balance_amount), 0) as pending_balance
      FROM customers c
      LEFT JOIN invoices i ON i.customer_id = c.id AND i.business_id = c.business_id
      WHERE c.business_id = ?
    `;
    const params: string[] = [req.auth!.businessId!];
    if (q) {
      sql += ` AND (LOWER(c.name) LIKE ? OR c.mobile LIKE ? OR LOWER(COALESCE(c.address,'')) LIKE ?)`;
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    sql += ` GROUP BY c.id ORDER BY c.updated_at DESC`;
    const customers = db.prepare(sql).all(...params);
    res.json({ customers });
  });

  app.get('/api/customers/:id/history', requireBusiness, (req, res) => {
    const customer = db.prepare(`SELECT * FROM customers WHERE id = ? AND business_id = ?`).get(req.params.id, req.auth!.businessId!);
    if (!customer) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const invoices = db.prepare(
      `SELECT * FROM invoices WHERE business_id = ? AND customer_id = ? ORDER BY created_at DESC`
    ).all(req.auth!.businessId!, req.params.id);
    res.json({ customer, invoices });
  });

  app.post('/api/customers', requireBusiness, (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const mobile = String(b.mobile || '').trim();
    if (!name || !mobile) {
      res.status(400).json({ error: 'Customer name and mobile number are required.' });
      return;
    }
    const id = uid('cust');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO customers (id, business_id, name, mobile, address, email, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.auth!.businessId!, name, mobile, String(b.address || '').trim(), String(b.email || '').trim(), now, now);
    const customer = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(id);
    res.status(201).json({ customer });
  });

  app.put('/api/customers/:id', requireBusiness, (req, res) => {
    const existing = db.prepare(`SELECT id FROM customers WHERE id = ? AND business_id = ?`).get(req.params.id, req.auth!.businessId!);
    if (!existing) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    const b = req.body || {};
    const name = String(b.name || '').trim();
    const mobile = String(b.mobile || '').trim();
    if (!name || !mobile) {
      res.status(400).json({ error: 'Customer name and mobile number are required.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE customers SET name=?, mobile=?, address=?, email=?, updated_at=? WHERE id=? AND business_id=?`
    ).run(name, mobile, String(b.address || '').trim(), String(b.email || '').trim(), now, req.params.id, req.auth!.businessId!);
    const customer = db.prepare(`SELECT * FROM customers WHERE id = ?`).get(req.params.id);
    res.json({ customer });
  });

  app.delete('/api/customers/:id', requireBusiness, (req, res) => {
    const resDel = db.prepare(`DELETE FROM customers WHERE id = ? AND business_id = ?`).run(req.params.id, req.auth!.businessId!);
    if (resDel.changes === 0) {
      res.status(404).json({ error: 'Customer not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ==================== INVOICES ====================
  app.get('/api/invoices', requireBusiness, (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim();
    let sql = `SELECT * FROM invoices WHERE business_id = ?`;
    const params: string[] = [req.auth!.businessId!];
    if (q) {
      sql += ` AND (LOWER(invoice_number) LIKE ? OR LOWER(customer_name) LIKE ? OR customer_mobile LIKE ?)`;
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (status && status !== 'All') {
      sql += ` AND payment_status = ?`;
      params.push(status);
    }
    sql += ` ORDER BY created_at DESC`;
    const invoices = db.prepare(sql).all(...params);
    res.json({ invoices });
  });

  app.get('/api/invoices/:id', requireBusiness, (req, res) => {
    const invoice = db.prepare(`SELECT * FROM invoices WHERE id = ? AND business_id = ?`).get(req.params.id, req.auth!.businessId!);
    if (!invoice) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const items = db.prepare(`SELECT * FROM invoice_items WHERE invoice_id = ?`).all(req.params.id);
    const payments = db.prepare(`SELECT * FROM payments WHERE invoice_id = ? ORDER BY paid_at DESC`).all(req.params.id);
    const business = db.prepare(`SELECT * FROM businesses WHERE id = ?`).get(req.auth!.businessId!);
    const signature = getEffectiveSignature(req.auth!.businessId!);
    const settings = getOwnerSettings();
    res.json({ invoice, items, payments, business, signature, settings });
  });

  app.post('/api/invoices', requireBusiness, (req, res) => {
    const b = req.body || {};
    const bizId = req.auth!.businessId!;
    const customerName = String(b.customer_name || '').trim();
    const customerMobile = String(b.customer_mobile || '').trim();
    const customerAddress = String(b.customer_address || '').trim();
    const rawItems = Array.isArray(b.items) ? b.items : [];

    if (!customerName || !customerMobile) {
      res.status(400).json({ error: 'Customer name and mobile number are required.' });
      return;
    }
    if (rawItems.length === 0) {
      res.status(400).json({ error: 'Add at least one product to create a bill.' });
      return;
    }

    // Recompute totals authoritatively on the server
    const cleanItems: Array<{ product_id: string | null; product_name: string; quantity: number; price: number; discount: number; gst_rate: number; total: number }> = [];
    let subtotal = 0;
    for (const item of rawItems) {
      const productName = String(item.product_name || '').trim();
      const quantity = Math.max(0.01, Number(item.quantity || 1));
      const price = Math.max(0, Number(item.price || 0));
      const itemDisc = Math.max(0, Number(item.discount || 0));
      const gstRate = Math.max(0, Math.min(100, Number(item.gst_rate || 0)));
      if (!productName) continue;
      const lineTotal = Math.max(0, Math.round((quantity * price - itemDisc) * 100) / 100);
      subtotal += lineTotal;
      cleanItems.push({
        product_id: item.product_id ? String(item.product_id) : null,
        product_name: productName,
        quantity,
        price,
        discount: itemDisc,
        gst_rate: gstRate,
        total: lineTotal,
      });
    }
    if (cleanItems.length === 0) {
      res.status(400).json({ error: 'Provide at least one valid product row.' });
      return;
    }

    subtotal = Math.round(subtotal * 100) / 100;
    const discount = Math.max(0, Math.min(subtotal, Number(b.discount || 0)));
    const taxable = Math.max(0, subtotal - discount);
    const gstRate = Math.max(0, Math.min(100, Number(b.gst_rate || 0)));
    const gstAmount = Math.round((taxable * gstRate) / 100);
    const grandTotal = Math.round((taxable + gstAmount) * 100) / 100;
    const paidAmount = Math.max(0, Math.min(grandTotal, Number(b.paid_amount || 0)));
    const { balance, status } = recalculateInvoiceStatus(grandTotal, paidAmount);
    const paymentMethod = ['Cash', 'UPI', 'Bank Transfer', 'Other'].includes(b.payment_method) ? b.payment_method : 'Cash';
    const now = new Date().toISOString();
    const invoiceDate = /^\d{4}-\d{2}-\d{2}$/.test(String(b.invoice_date || '')) ? String(b.invoice_date) : now.slice(0, 10);

    // Ensure customer exists or link existing
    let customerId = b.customer_id ? String(b.customer_id) : '';
    if (customerId) {
      const checkCust = db.prepare(`SELECT id FROM customers WHERE id = ? AND business_id = ?`).get(customerId, bizId);
      if (!checkCust) customerId = '';
    }
    if (!customerId) {
      const found = db.prepare(`SELECT id FROM customers WHERE business_id = ? AND mobile = ? LIMIT 1`).get(bizId, customerMobile) as { id: string } | undefined;
      if (found) {
        customerId = found.id;
      } else {
        customerId = uid('cust');
        db.prepare(
          `INSERT INTO customers (id, business_id, name, mobile, address, email, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, '', ?, ?)`
        ).run(customerId, bizId, customerName, customerMobile, customerAddress, now, now);
      }
    }

    const invoiceId = uid('inv');
    const invoiceNumber = getNextInvoiceNumber(bizId);

    db.prepare(
      `INSERT INTO invoices (id, business_id, customer_id, invoice_number, invoice_date, customer_name, customer_mobile, customer_address, subtotal, discount, gst_rate, gst_amount, grand_total, paid_amount, balance_amount, payment_method, payment_status, notes, pdf_saved, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    ).run(
      invoiceId,
      bizId,
      customerId,
      invoiceNumber,
      invoiceDate,
      customerName,
      customerMobile,
      customerAddress,
      subtotal,
      discount,
      gstRate,
      gstAmount,
      grandTotal,
      paidAmount,
      balance,
      paymentMethod,
      status,
      String(b.notes || '').trim(),
      now
    );

    const insertItem = db.prepare(
      `INSERT INTO invoice_items (id, invoice_id, product_id, product_name, quantity, price, discount, gst_rate, total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of cleanItems) {
      insertItem.run(uid('item'), invoiceId, item.product_id, item.product_name, item.quantity, item.price, item.discount, item.gst_rate, item.total);
      if (item.product_id) {
        db.prepare(`UPDATE products SET stock_qty = MAX(0, stock_qty - ?) WHERE id = ? AND business_id = ?`).run(Math.round(item.quantity), item.product_id, bizId);
      }
    }

    if (paidAmount > 0) {
      db.prepare(
        `INSERT INTO payments (id, business_id, invoice_id, amount, payment_method, reference_no, notes, paid_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Payment received on billing', ?)`
      ).run(uid('pay'), bizId, invoiceId, paidAmount, paymentMethod, String(b.reference_no || '').trim(), now);
    }

    logActivity('user', req.auth!.userId!, customerName, 'INVOICE_CREATED', 'invoice', invoiceId, `Invoice ${invoiceNumber} · ₹${grandTotal} (${status})`);

    const invoice = db.prepare(`SELECT * FROM invoices WHERE id = ?`).get(invoiceId);
    const items = db.prepare(`SELECT * FROM invoice_items WHERE invoice_id = ?`).all(invoiceId);
    const business = db.prepare(`SELECT * FROM businesses WHERE id = ?`).get(bizId);
    const signature = getEffectiveSignature(bizId);
    const settings = getOwnerSettings();
    res.status(201).json({ invoice, items, business, signature, settings });
  });

  app.delete('/api/invoices/:id', requireBusiness, (req, res) => {
    const resDel = db.prepare(`DELETE FROM invoices WHERE id = ? AND business_id = ?`).run(req.params.id, req.auth!.businessId!);
    if (resDel.changes === 0) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    res.json({ ok: true });
  });

  // ==================== PAYMENTS ====================
  app.get('/api/payments', requireBusiness, (req, res) => {
    const payments = db.prepare(
      `SELECT p.*, i.invoice_number, i.customer_name, i.grand_total, i.payment_status
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       WHERE p.business_id = ?
       ORDER BY p.paid_at DESC`
    ).all(req.auth!.businessId!);
    const unpaidInvoices = db.prepare(
      `SELECT * FROM invoices WHERE business_id = ? AND balance_amount > 0 ORDER BY created_at DESC`
    ).all(req.auth!.businessId!);
    res.json({ payments, unpaidInvoices });
  });

  app.post('/api/payments', requireBusiness, (req, res) => {
    const { invoice_id, amount, payment_method, reference_no, notes } = req.body || {};
    const payAmount = Math.round(Number(amount || 0) * 100) / 100;
    if (!invoice_id || !Number.isFinite(payAmount) || payAmount <= 0) {
      res.status(400).json({ error: 'Valid invoice and payment amount required.' });
      return;
    }
    const inv = db.prepare(`SELECT * FROM invoices WHERE id = ? AND business_id = ?`).get(String(invoice_id), req.auth!.businessId!) as Record<string, unknown> | undefined;
    if (!inv) {
      res.status(404).json({ error: 'Invoice not found.' });
      return;
    }
    const currentPaid = Number(inv.paid_amount || 0);
    const grandTotal = Number(inv.grand_total || 0);
    const maxPayable = Math.max(0, Math.round((grandTotal - currentPaid) * 100) / 100);
    if (payAmount > maxPayable + 0.01) {
      res.status(400).json({ error: `Payment exceeds remaining balance of ₹${maxPayable}.` });
      return;
    }
    const method = ['Cash', 'UPI', 'Bank Transfer', 'Other'].includes(payment_method) ? payment_method : 'Cash';
    const now = new Date().toISOString();
    const id = uid('pay');
    db.prepare(
      `INSERT INTO payments (id, business_id, invoice_id, amount, payment_method, reference_no, notes, paid_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, req.auth!.businessId!, String(invoice_id), payAmount, method, String(reference_no || '').trim(), String(notes || '').trim(), now);

    const newPaid = Math.min(grandTotal, Math.round((currentPaid + payAmount) * 100) / 100);
    const { balance, status } = recalculateInvoiceStatus(grandTotal, newPaid);
    db.prepare(`UPDATE invoices SET paid_amount=?, balance_amount=?, payment_status=?, payment_method=? WHERE id=?`).run(newPaid, balance, status, method, String(invoice_id));

    logActivity('user', req.auth!.userId!, 'Business User', 'PAYMENT_RECORDED', 'payment', id, `Received ₹${payAmount} via ${method} for ${inv.invoice_number}`);
    const updatedInvoice = db.prepare(`SELECT * FROM invoices WHERE id = ?`).get(String(invoice_id));
    res.status(201).json({ invoice: updatedInvoice });
  });

  // ==================== REPORTS ====================
  app.get('/api/reports', requireBusiness, (req, res) => {
    const bizId = req.auth!.businessId!;
    const daily = db.prepare(
      `SELECT invoice_date as date, ROUND(SUM(grand_total), 2) as sales, ROUND(SUM(paid_amount), 2) as paid, ROUND(SUM(balance_amount), 2) as balance, COUNT(*) as count
       FROM invoices WHERE business_id = ? GROUP BY invoice_date ORDER BY invoice_date ASC LIMIT 30`
    ).all(bizId);

    const byMethod = db.prepare(
      `SELECT payment_method as method, ROUND(SUM(amount), 2) as total, COUNT(*) as count
       FROM payments WHERE business_id = ? GROUP BY payment_method`
    ).all(bizId);

    const byStatus = db.prepare(
      `SELECT payment_status as status, COUNT(*) as count, ROUND(SUM(grand_total), 2) as amount
       FROM invoices WHERE business_id = ? GROUP BY payment_status`
    ).all(bizId);

    const topProducts = db.prepare(
      `SELECT ii.product_name as name, ROUND(SUM(ii.quantity), 2) as qty, ROUND(SUM(ii.total), 2) as revenue
       FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.business_id = ?
       GROUP BY ii.product_name
       ORDER BY revenue DESC LIMIT 10`
    ).all(bizId);

    res.json({ daily, byMethod, byStatus, topProducts });
  });

  // ==================== UPGRADE WORKFLOW ====================
  app.get('/api/upgrade/info', requireUser, (req, res) => {
    const plans = getActivePlans().filter((p) => p.is_active);
    const qr = getQrSettings();
    const user = db.prepare(`SELECT id, plan_id, plan_expiry FROM users WHERE id = ?`).get(req.auth!.userId!) as Record<string, unknown>;
    const requests = db.prepare(`SELECT * FROM upgrade_requests WHERE user_id = ? ORDER BY created_at DESC`).all(req.auth!.userId!);
    const subscription = db.prepare(`SELECT * FROM subscriptions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1`).get(req.auth!.userId!) || null;
    res.json({ plans, qr, currentPlanId: user.plan_id, planExpiry: user.plan_expiry, subscription, requests });
  });

  app.post('/api/upgrade/request', requireUser, (req, res) => {
    const { plan_id, transaction_ref, screenshot_data } = req.body || {};
    const plan = db.prepare(`SELECT * FROM plans WHERE id = ? AND is_active = 1`).get(String(plan_id || '')) as Record<string, unknown> | undefined;
    if (!plan) {
      res.status(404).json({ error: 'Selected plan is unavailable.' });
      return;
    }
    const txRef = String(transaction_ref || '').trim();
    if (!txRef || txRef.length < 4) {
      res.status(400).json({ error: 'Please enter a valid UPI transaction / UTR reference number.' });
      return;
    }
    const validShot = screenshot_data ? (isValidImageDataUrl(screenshot_data) ? screenshot_data : undefined) : null;
    if (screenshot_data && validShot === undefined) {
      res.status(400).json({ error: 'Invalid screenshot image format. Use PNG, JPG, or WEBP.' });
      return;
    }
    const user = db.prepare(`SELECT name FROM users WHERE id = ?`).get(req.auth!.userId!) as { name: string };
    const biz = db.prepare(`SELECT id, business_name FROM businesses WHERE user_id = ? LIMIT 1`).get(req.auth!.userId!) as { id: string; business_name: string } | undefined;
    const id = uid('upg');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO upgrade_requests (id, user_id, business_id, user_name, business_name, plan_id, plan_name, amount, transaction_ref, screenshot_data, status, admin_note, created_at, reviewed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, NULL)`
    ).run(id, req.auth!.userId!, biz?.id || null, user.name, biz?.business_name || '', String(plan.id), String(plan.name), Number(plan.price), txRef, validShot || null, now);

    logActivity('user', req.auth!.userId!, user.name, 'UPGRADE_REQUESTED', 'upgrade_request', id, `Requested ${plan.name} (₹${plan.price}) · Ref: ${txRef}`);
    const requestRow = db.prepare(`SELECT * FROM upgrade_requests WHERE id = ?`).get(id);
    res.status(201).json({ request: requestRow });
  });

  // ==================== OWNER ADMIN AUTH ====================
  function getOwnerAuthMode() {
    const envPass = (process.env.OWNER_PASSWORD || '').trim();
    const cred = db.prepare(`SELECT password_hash, salt FROM owner_credentials WHERE id = 'owner'`).get() as { password_hash: string; salt: string } | undefined;
    return { envPass, cred };
  }

  app.get('/api/owner/status', (req, res) => {
    const { envPass, cred } = getOwnerAuthMode();
    const { token } = extractToken(req, 'owner');
    let authenticated = false;
    if (token) {
      const s = db.prepare(`SELECT role, expires_at FROM sessions WHERE token = ?`).get(token) as { role: string; expires_at: string } | undefined;
      if (s && s.role === 'owner' && new Date(s.expires_at).getTime() > Date.now()) {
        authenticated = true;
      }
    }
    res.json({
      needsSetup: !envPass && !cred,
      envManaged: Boolean(envPass),
      authenticated,
    });
  });

  app.post('/api/owner/setup', (req, res) => {
    const { envPass, cred } = getOwnerAuthMode();
    if (envPass || cred) {
      res.status(409).json({ error: 'Owner password is already configured.' });
      return;
    }
    const password = String(req.body?.password || '');
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const { hash, salt } = hashSecret(password);
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO owner_credentials (id, password_hash, salt, updated_at) VALUES ('owner', ?, ?, ?)`).run(hash, salt, now);
    const { token } = createSession('owner', null, null, 24);
    setAuthCookie(res, req, token, 'maya_owner_session', 86400);
    logActivity('owner', 'owner', 'Super Owner', 'OWNER_SETUP', 'owner', 'owner', 'Initial owner password claimed securely');
    res.status(201).json({ token, authenticated: true });
  });

  app.post('/api/owner/login', (req, res) => {
    const password = String(req.body?.password || '');
    if (!password) {
      res.status(400).json({ error: 'Please enter the owner password.' });
      return;
    }
    const { envPass, cred } = getOwnerAuthMode();
    let valid = false;
    if (envPass) {
      valid = timingSafeEqualString(password, envPass);
    } else if (cred) {
      valid = verifySecret(password, cred.password_hash, cred.salt);
    } else {
      res.status(409).json({ error: 'Owner account not initialized yet. Complete initial setup first.' });
      return;
    }
    if (!valid) {
      res.status(401).json({ error: 'Incorrect owner password.' });
      return;
    }
    const { token } = createSession('owner', null, null, 24);
    setAuthCookie(res, req, token, 'maya_owner_session', 86400);
    logActivity('owner', 'owner', 'Super Owner', 'OWNER_LOGIN', 'owner', 'owner', 'Owner signed in to Super Admin Dashboard');
    res.json({ token, authenticated: true });
  });

  app.post('/api/owner/logout', (req, res) => {
    const { token } = extractToken(req, 'owner');
    if (token) deleteSession(token);
    clearAuthCookie(res, req, 'maya_owner_session');
    res.json({ ok: true });
  });

  app.post('/api/owner/change-password', requireOwner, (req, res) => {
    const { envPass, cred } = getOwnerAuthMode();
    if (envPass) {
      res.status(400).json({ error: 'Password is managed via OWNER_PASSWORD environment secret. Update it in Secrets settings.' });
      return;
    }
    const current = String(req.body?.currentPassword || '');
    const next = String(req.body?.newPassword || '');
    if (!cred || !verifySecret(current, cred.password_hash, cred.salt)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (next.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    const { hash, salt } = hashSecret(next);
    db.prepare(`UPDATE owner_credentials SET password_hash=?, salt=?, updated_at=? WHERE id='owner'`).run(hash, salt, new Date().toISOString());
    logActivity('owner', 'owner', 'Super Owner', 'PASSWORD_CHANGED', 'owner', 'owner', 'Owner admin password changed');
    res.json({ ok: true });
  });

  // ==================== OWNER DASHBOARD & MANAGEMENT ====================
  app.get('/api/owner/dashboard', requireOwner, (_req, res) => {
    const totalUsers = (db.prepare(`SELECT COUNT(*) as c FROM users`).get() as { c: number }).c;
    const activeUsers = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE status = 'active'`).get() as { c: number }).c;
    const inactiveUsers = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE status != 'active'`).get() as { c: number }).c;
    const totalBusinesses = (db.prepare(`SELECT COUNT(*) as c FROM businesses`).get() as { c: number }).c;
    const totalInvoices = (db.prepare(`SELECT COUNT(*) as c FROM invoices`).get() as { c: number }).c;
    const totalProducts = (db.prepare(`SELECT COUNT(*) as c FROM products`).get() as { c: number }).c;
    const totalCustomers = (db.prepare(`SELECT COUNT(*) as c FROM customers`).get() as { c: number }).c;
    const upgradeRequests = (db.prepare(`SELECT COUNT(*) as c FROM upgrade_requests WHERE status = 'pending'`).get() as { c: number }).c;
    const pendingPayments = (db.prepare(`SELECT COALESCE(SUM(balance_amount), 0) as s FROM invoices WHERE balance_amount > 0`).get() as { s: number }).s;
    const premiumSubscriptions = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE plan_id != 'plan_free'`).get() as { c: number }).c;
    const totalRevenue = (db.prepare(`SELECT COALESCE(SUM(amount), 0) as s FROM upgrade_requests WHERE status = 'approved'`).get() as { s: number }).s;
    const totalBillingVolume = (db.prepare(`SELECT COALESCE(SUM(grand_total), 0) as s FROM invoices`).get() as { s: number }).s;

    const recentUpgrades = db.prepare(`SELECT * FROM upgrade_requests ORDER BY created_at DESC LIMIT 5`).all();
    const recentLogs = db.prepare(`SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 8`).all();

    res.json({
      stats: {
        totalUsers,
        activeUsers,
        inactiveUsers,
        totalBusinesses,
        totalInvoices,
        totalProducts,
        totalCustomers,
        upgradeRequests,
        pendingPayments: Number(pendingPayments || 0),
        premiumSubscriptions,
        totalRevenue: Number(totalRevenue || 0),
        totalBillingVolume: Number(totalBillingVolume || 0),
      },
      recentUpgrades,
      recentLogs,
    });
  });

  // Users
  app.get('/api/owner/users', requireOwner, (_req, res) => {
    const users = db.prepare(`
      SELECT u.*, p.name as plan_name, b.business_name
      FROM users u
      LEFT JOIN plans p ON p.id = u.plan_id
      LEFT JOIN businesses b ON b.user_id = u.id
      ORDER BY u.created_at DESC
    `).all();
    res.json({ users });
  });

  app.post('/api/owner/users', requireOwner, (req, res) => {
    const { name, email, mobile, plan_id } = req.body || {};
    if (!String(name || '').trim()) {
      res.status(400).json({ error: 'User name is required.' });
      return;
    }
    const id = uid('user');
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, name, email, mobile, auth_provider, role, status, plan_id, plan_expiry, created_at, last_login)
       VALUES (?, ?, ?, ?, 'admin', 'user', 'active', ?, NULL, ?, NULL)`
    ).run(id, String(name).trim(), String(email || '').trim(), String(mobile || '').trim(), String(plan_id || 'plan_free'), now);
    logActivity('owner', 'owner', 'Super Owner', 'USER_CREATED', 'user', id, `Created user ${name}`);
    res.status(201).json({ id });
  });

  app.patch('/api/owner/users/:id', requireOwner, (req, res) => {
    const { status, plan_id, plan_expiry, name, mobile, email } = req.body || {};
    const existing = db.prepare(`SELECT * FROM users WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    db.prepare(
      `UPDATE users SET name=?, email=?, mobile=?, status=?, plan_id=?, plan_expiry=? WHERE id=?`
    ).run(
      name !== undefined ? String(name).trim() : String(existing.name || ''),
      email !== undefined ? String(email).trim() : String(existing.email || ''),
      mobile !== undefined ? String(mobile).trim() : String(existing.mobile || ''),
      status === 'inactive' ? 'inactive' : (status === 'active' ? 'active' : String(existing.status || 'active')),
      plan_id ? String(plan_id) : String(existing.plan_id || 'plan_free'),
      plan_expiry !== undefined ? (plan_expiry ? String(plan_expiry) : null) : (existing.plan_expiry ? String(existing.plan_expiry) : null),
      req.params.id
    );
    logActivity('owner', 'owner', 'Super Owner', 'USER_UPDATED', 'user', req.params.id, `Updated user ${existing.name} (${status || existing.status})`);
    res.json({ ok: true });
  });

  app.delete('/api/owner/users/:id', requireOwner, (req, res) => {
    db.prepare(`DELETE FROM users WHERE id = ?`).run(req.params.id);
    logActivity('owner', 'owner', 'Super Owner', 'USER_DELETED', 'user', req.params.id, 'Deleted user account');
    res.json({ ok: true });
  });

  // Businesses
  app.get('/api/owner/businesses', requireOwner, (_req, res) => {
    const businesses = db.prepare(`
      SELECT b.*, u.name as owner_name, u.plan_id,
        (SELECT COUNT(*) FROM invoices i WHERE i.business_id = b.id) as invoice_count,
        (SELECT COALESCE(SUM(grand_total),0) FROM invoices i WHERE i.business_id = b.id) as total_sales
      FROM businesses b
      LEFT JOIN users u ON u.id = b.user_id
      ORDER BY b.created_at DESC
    `).all();
    res.json({ businesses });
  });

  app.patch('/api/owner/businesses/:id', requireOwner, (req, res) => {
    const { status, business_name, gst_status } = req.body || {};
    const existing = db.prepare(`SELECT * FROM businesses WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Business not found.' });
      return;
    }
    db.prepare(`UPDATE businesses SET status=?, business_name=?, gst_status=?, updated_at=? WHERE id=?`).run(
      status === 'inactive' ? 'inactive' : (status === 'active' ? 'active' : String(existing.status || 'active')),
      business_name ? String(business_name).trim() : String(existing.business_name || ''),
      gst_status ? String(gst_status) : String(existing.gst_status || 'Non-GST'),
      new Date().toISOString(),
      req.params.id
    );
    logActivity('owner', 'owner', 'Super Owner', 'BUSINESS_UPDATED', 'business', req.params.id, `Set ${existing.business_name} status to ${status || existing.status}`);
    res.json({ ok: true });
  });

  app.delete('/api/owner/businesses/:id', requireOwner, (req, res) => {
    db.prepare(`DELETE FROM businesses WHERE id = ?`).run(req.params.id);
    logActivity('owner', 'owner', 'Super Owner', 'BUSINESS_DELETED', 'business', req.params.id, 'Removed business');
    res.json({ ok: true });
  });

  // Cross-business products, customers, invoices
  app.get('/api/owner/products', requireOwner, (_req, res) => {
    const products = db.prepare(`SELECT p.*, b.business_name FROM products p LEFT JOIN businesses b ON b.id = p.business_id ORDER BY p.created_at DESC LIMIT 200`).all();
    res.json({ products });
  });
  app.delete('/api/owner/products/:id', requireOwner, (req, res) => {
    db.prepare(`DELETE FROM products WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
  });

  app.get('/api/owner/customers', requireOwner, (_req, res) => {
    const customers = db.prepare(`
      SELECT c.*, b.business_name, COALESCE(SUM(i.balance_amount),0) as pending_balance
      FROM customers c
      LEFT JOIN businesses b ON b.id = c.business_id
      LEFT JOIN invoices i ON i.customer_id = c.id
      GROUP BY c.id ORDER BY c.created_at DESC LIMIT 200
    `).all();
    res.json({ customers });
  });

  app.get('/api/owner/invoices', requireOwner, (_req, res) => {
    const invoices = db.prepare(`
      SELECT i.*, b.business_name FROM invoices i LEFT JOIN businesses b ON b.id = i.business_id ORDER BY i.created_at DESC LIMIT 200
    `).all();
    res.json({ invoices });
  });
  app.delete('/api/owner/invoices/:id', requireOwner, (req, res) => {
    db.prepare(`DELETE FROM invoices WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
  });

  // App & PDF Settings
  app.get('/api/owner/settings', requireOwner, (_req, res) => {
    res.json({ settings: getOwnerSettings() });
  });

  app.put('/api/owner/settings', requireOwner, (req, res) => {
    const b = req.body || {};
    const cur = getOwnerSettings();
    let logoData = cur.app_logo_data as string | null;
    if (b.remove_logo) {
      logoData = null;
    } else if (b.app_logo_data) {
      if (!isValidImageDataUrl(b.app_logo_data)) {
        res.status(400).json({ error: 'Invalid logo image format.' });
        return;
      }
      logoData = b.app_logo_data;
    }
    const color = /^#[0-9a-fA-F]{6}$/.test(String(b.primary_color || '')) ? String(b.primary_color) : String(cur.primary_color);
    db.prepare(
      `UPDATE owner_settings SET app_name=?, app_tagline=?, app_logo_data=?, primary_color=?, theme_mode=?, pdf_footer=?, pdf_template=?, invoice_prefix=?, show_gst_label=?, show_watermark=?, terms_text=?, updated_at=? WHERE id='default'`
    ).run(
      String(b.app_name ?? cur.app_name).trim() || 'MAYA BILLING APP',
      String(b.app_tagline ?? cur.app_tagline).trim(),
      logoData,
      color,
      b.theme_mode === 'dark' ? 'dark' : 'light',
      String(b.pdf_footer ?? cur.pdf_footer).trim() || 'Powered by MAYA BILLING APP',
      ['classic-blue', 'minimal-slate', 'emerald-pro'].includes(b.pdf_template) ? b.pdf_template : String(cur.pdf_template),
      String(b.invoice_prefix ?? cur.invoice_prefix).trim().toUpperCase().slice(0, 8) || 'MAYA',
      b.show_gst_label === false || b.show_gst_label === 0 ? 0 : 1,
      b.show_watermark === true || b.show_watermark === 1 ? 1 : 0,
      String(b.terms_text ?? cur.terms_text).trim(),
      new Date().toISOString()
    );
    logActivity('owner', 'owner', 'Super Owner', 'SETTINGS_UPDATED', 'owner_settings', 'default', 'Updated application / PDF settings');
    res.json({ settings: getOwnerSettings() });
  });

  // Global Owner Signature
  app.get('/api/owner/signature', requireOwner, (_req, res) => {
    const sig = db.prepare(`SELECT * FROM signatures WHERE owner_global = 1 LIMIT 1`).get();
    res.json({ signature: sig });
  });

  app.put('/api/owner/signature', requireOwner, (req, res) => {
    const { signature_data, label, is_enabled, remove } = req.body || {};
    const cur = db.prepare(`SELECT * FROM signatures WHERE owner_global = 1 LIMIT 1`).get() as Record<string, unknown>;
    let nextData = cur.signature_data as string | null;
    if (remove) {
      nextData = null;
    } else if (signature_data) {
      if (!isValidImageDataUrl(signature_data)) {
        res.status(400).json({ error: 'Invalid signature format. Use PNG, JPG, or WEBP.' });
        return;
      }
      nextData = signature_data;
    }
    db.prepare(`UPDATE signatures SET signature_data=?, label=?, is_enabled=?, updated_at=? WHERE owner_global = 1`).run(
      nextData,
      String(label ?? cur.label ?? 'Owner Signature').trim(),
      is_enabled === false || is_enabled === 0 ? 0 : 1,
      new Date().toISOString()
    );
    logActivity('owner', 'owner', 'Super Owner', 'SIGNATURE_UPDATED', 'signature', 'sig_owner_global', remove ? 'Removed global owner signature' : 'Updated global owner signature');
    res.json({ signature: db.prepare(`SELECT * FROM signatures WHERE owner_global = 1 LIMIT 1`).get() });
  });

  // QR Code Payment Settings
  app.get('/api/owner/qr', requireOwner, (_req, res) => {
    res.json({ qr: getQrSettings() });
  });

  app.put('/api/owner/qr', requireOwner, (req, res) => {
    const { qr_image_data, upi_id, payment_instructions, plan_price_label, is_active, remove } = req.body || {};
    const cur = getQrSettings();
    let nextQr = cur.qr_image_data as string | null;
    if (remove) {
      nextQr = null;
    } else if (qr_image_data) {
      if (!isValidImageDataUrl(qr_image_data)) {
        res.status(400).json({ error: 'Invalid QR image format.' });
        return;
      }
      nextQr = qr_image_data;
    }
    db.prepare(
      `UPDATE qr_code_settings SET qr_image_data=?, upi_id=?, payment_instructions=?, plan_price_label=?, is_active=?, updated_at=? WHERE id='default'`
    ).run(
      nextQr,
      String(upi_id ?? cur.upi_id).trim(),
      String(payment_instructions ?? cur.payment_instructions).trim(),
      String(plan_price_label ?? cur.plan_price_label).trim(),
      is_active === false || is_active === 0 ? 0 : 1,
      new Date().toISOString()
    );
    logActivity('owner', 'owner', 'Super Owner', 'QR_UPDATED', 'qr_code_settings', 'default', remove ? 'Removed payment QR code' : `Updated payment QR settings (${upi_id ?? cur.upi_id})`);
    res.json({ qr: getQrSettings() });
  });

  // Plans CRUD
  app.get('/api/owner/plans', requireOwner, (_req, res) => {
    res.json({ plans: getActivePlans() });
  });

  app.post('/api/owner/plans', requireOwner, (req, res) => {
    const b = req.body || {};
    const name = String(b.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Plan name is required.' });
      return;
    }
    const id = uid('plan');
    const features = Array.isArray(b.features) ? b.features.map((f: unknown) => String(f).trim()).filter(Boolean) : [];
    db.prepare(
      `INSERT INTO plans (id, name, price, duration_days, duration_label, max_products, features_json, is_popular, is_active, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      name,
      Math.max(0, Number(b.price || 0)),
      Math.max(1, Math.floor(Number(b.duration_days || 365))),
      String(b.duration_label || 'Year').trim(),
      Number(b.max_products ?? -1),
      JSON.stringify(features),
      b.is_popular ? 1 : 0,
      b.is_active === false ? 0 : 1,
      Math.floor(Number(b.sort_order || 10))
    );
    logActivity('owner', 'owner', 'Super Owner', 'PLAN_CREATED', 'plan', id, `Created plan ${name} (₹${b.price || 0})`);
    res.status(201).json({ plans: getActivePlans() });
  });

  app.put('/api/owner/plans/:id', requireOwner, (req, res) => {
    const existing = db.prepare(`SELECT * FROM plans WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Plan not found.' });
      return;
    }
    const b = req.body || {};
    const features = Array.isArray(b.features) ? b.features.map((f: unknown) => String(f).trim()).filter(Boolean) : JSON.parse(String(existing.features_json || '[]'));
    db.prepare(
      `UPDATE plans SET name=?, price=?, duration_days=?, duration_label=?, max_products=?, features_json=?, is_popular=?, is_active=? WHERE id=?`
    ).run(
      String(b.name ?? existing.name).trim(),
      Math.max(0, Number(b.price ?? existing.price)),
      Math.max(1, Math.floor(Number(b.duration_days ?? existing.duration_days))),
      String(b.duration_label ?? existing.duration_label).trim(),
      Number(b.max_products ?? existing.max_products),
      JSON.stringify(features),
      b.is_popular !== undefined ? (b.is_popular ? 1 : 0) : Number(existing.is_popular || 0),
      b.is_active !== undefined ? (b.is_active ? 1 : 0) : Number(existing.is_active || 0),
      req.params.id
    );
    logActivity('owner', 'owner', 'Super Owner', 'PLAN_UPDATED', 'plan', req.params.id, `Updated plan ${b.name ?? existing.name}`);
    res.json({ plans: getActivePlans() });
  });

  app.delete('/api/owner/plans/:id', requireOwner, (req, res) => {
    if (req.params.id === 'plan_free') {
      res.status(400).json({ error: 'Default Free Plan cannot be deleted.' });
      return;
    }
    db.prepare(`DELETE FROM plans WHERE id = ?`).run(req.params.id);
    res.json({ plans: getActivePlans() });
  });

  // Upgrade Requests Approval / Rejection
  app.get('/api/owner/upgrades', requireOwner, (_req, res) => {
    const requests = db.prepare(`SELECT * FROM upgrade_requests ORDER BY created_at DESC`).all();
    res.json({ requests });
  });

  app.post('/api/owner/upgrades/:id/review', requireOwner, (req, res) => {
    const { decision, admin_note } = req.body || {};
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Decision must be approved or rejected.' });
      return;
    }
    const reqRow = db.prepare(`SELECT * FROM upgrade_requests WHERE id = ?`).get(req.params.id) as Record<string, unknown> | undefined;
    if (!reqRow) {
      res.status(404).json({ error: 'Upgrade request not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(`UPDATE upgrade_requests SET status=?, admin_note=?, reviewed_at=? WHERE id=?`).run(decision, String(admin_note || '').trim(), now, req.params.id);

    if (decision === 'approved') {
      const plan = db.prepare(`SELECT * FROM plans WHERE id = ?`).get(String(reqRow.plan_id)) as Record<string, unknown> | undefined;
      const days = Number(plan?.duration_days || 365);
      const expiry = days >= 36500 ? null : new Date(Date.now() + days * 86400_000).toISOString();
      db.prepare(`UPDATE users SET plan_id=?, plan_expiry=? WHERE id=?`).run(String(reqRow.plan_id), expiry, String(reqRow.user_id));
      db.prepare(
        `INSERT INTO subscriptions (id, user_id, business_id, plan_id, plan_name, price, status, starts_at, expires_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
      ).run(uid('sub'), String(reqRow.user_id), reqRow.business_id ? String(reqRow.business_id) : null, String(reqRow.plan_id), String(reqRow.plan_name), Number(reqRow.amount), now, expiry, now);
    }

    logActivity('owner', 'owner', 'Super Owner', decision === 'approved' ? 'UPGRADE_APPROVED' : 'UPGRADE_REJECTED', 'upgrade_request', req.params.id, `${decision.toUpperCase()} ${reqRow.plan_name} for ${reqRow.user_name}`);
    res.json({ ok: true, request: db.prepare(`SELECT * FROM upgrade_requests WHERE id = ?`).get(req.params.id) });
  });

  // Subscriptions
  app.get('/api/owner/subscriptions', requireOwner, (_req, res) => {
    const subscriptions = db.prepare(`
      SELECT s.*, u.name as user_name, u.email, b.business_name
      FROM subscriptions s
      LEFT JOIN users u ON u.id = s.user_id
      LEFT JOIN businesses b ON b.id = s.business_id
      ORDER BY s.updated_at DESC
    `).all();
    res.json({ subscriptions });
  });

  // Owner Analytics Reports
  app.get('/api/owner/reports', requireOwner, (_req, res) => {
    const planBreakdown = db.prepare(`
      SELECT p.name as plan, COUNT(u.id) as users
      FROM plans p LEFT JOIN users u ON u.plan_id = p.id
      GROUP BY p.id
    `).all();
    const dailyBilling = db.prepare(`
      SELECT invoice_date as date, ROUND(SUM(grand_total), 2) as volume, COUNT(*) as invoices
      FROM invoices GROUP BY invoice_date ORDER BY invoice_date ASC LIMIT 30
    `).all();
    const upgradeBreakdown = db.prepare(`
      SELECT status, COUNT(*) as count, ROUND(SUM(amount), 2) as amount
      FROM upgrade_requests GROUP BY status
    `).all();
    res.json({ planBreakdown, dailyBilling, upgradeBreakdown });
  });

  // Activity Logs
  app.get('/api/owner/logs', requireOwner, (_req, res) => {
    const logs = db.prepare(`SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 200`).all();
    res.json({ logs });
  });

  // Backup & Restore
  app.get('/api/owner/backup', requireOwner, (_req, res) => {
    const tables = ['users', 'businesses', 'products', 'customers', 'invoices', 'invoice_items', 'payments', 'plans', 'subscriptions', 'upgrade_requests', 'qr_code_settings', 'owner_settings', 'signatures', 'activity_logs'];
    const dump: Record<string, unknown[]> = {};
    for (const t of tables) {
      dump[t] = db.prepare(`SELECT * FROM ${t}`).all();
    }
    logActivity('owner', 'owner', 'Super Owner', 'BACKUP_EXPORTED', 'database', 'maya_billing', 'Exported full JSON database backup');
    res.json({ exportedAt: new Date().toISOString(), app: 'MAYA BILLING APP', data: dump });
  });

  app.post('/api/owner/restore', requireOwner, (req, res) => {
    const dump = req.body?.data;
    if (!dump || typeof dump !== 'object') {
      res.status(400).json({ error: 'Invalid backup file structure.' });
      return;
    }
    const allowed: Record<string, string[]> = {
      plans: ['id', 'name', 'price', 'duration_days', 'duration_label', 'max_products', 'features_json', 'is_popular', 'is_active', 'sort_order'],
      owner_settings: ['id', 'app_name', 'app_tagline', 'app_logo_data', 'primary_color', 'theme_mode', 'pdf_footer', 'pdf_template', 'invoice_prefix', 'show_gst_label', 'show_watermark', 'terms_text', 'updated_at'],
      qr_code_settings: ['id', 'qr_image_data', 'upi_id', 'payment_instructions', 'plan_price_label', 'is_active', 'updated_at'],
      signatures: ['id', 'business_id', 'owner_global', 'signature_data', 'label', 'is_enabled', 'updated_at'],
    };
    let restored = 0;
    for (const [table, cols] of Object.entries(allowed)) {
      const rows = dump[table];
      if (!Array.isArray(rows)) continue;
      const placeholders = cols.map(() => '?').join(', ');
      const stmt = db.prepare(`INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`);
      for (const row of rows) {
        if (row && typeof row === 'object') {
          stmt.run(
            ...cols.map((c) => {
              const v = (row as Record<string, unknown>)[c];
              if (v === null || v === undefined) return null;
              if (typeof v === 'string' || typeof v === 'number') return v;
              return String(v);
            })
          );
          restored += 1;
        }
      }
    }
    logActivity('owner', 'owner', 'Super Owner', 'BACKUP_RESTORED', 'database', 'maya_billing', `Restored ${restored} configuration records from backup`);
    res.json({ ok: true, restored });
  });

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'MAYA BILLING APP' });
  });

  // ==================== STATIC / VITE ====================
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MAYA BILLING APP listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
