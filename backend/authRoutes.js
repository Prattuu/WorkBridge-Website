const crypto = require('node:crypto');
const { normalizePhone10, checkDuplicateFraud } = require('./aadhaarVerifier');
const express = require('express');
const bcrypt = require('bcryptjs');
const { pool } = require('./db');

const router = express.Router();

const SESSION_COOKIE = 'wb_session';
const ROLE_SESSION_COOKIES = {
  worker: 'wb_worker_session',
  employer: 'wb_employer_session',
  admin: 'wb_admin_session',
};
const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 3;
const OTP_LOCK_WINDOW_MINUTES = 30;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizePhoneDigits(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function hashSha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function generateNumericOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

function isDevMode() {
  return process.env.NODE_ENV !== 'production';
}

function dashboardForRole(role) {
  if (role === 'worker') return '/worker-dashboard.html';
  if (role === 'employer') return '/employer-dashboard.html';
  return '/admin-dashboard.html';
}

function inferRequestedRole(req) {
  const explicitRole = String(req.headers['x-workbridge-role'] || '').trim().toLowerCase();
  if (ROLE_SESSION_COOKIES[explicitRole]) return explicitRole;

  const fullPath = `${req.baseUrl || ''}${req.path || ''}`.toLowerCase();
  if (fullPath.startsWith('/api/worker')) return 'worker';
  if (fullPath.startsWith('/api/employer')) return 'employer';
  if (fullPath.startsWith('/api/admin') || fullPath.startsWith('/api/kyc/admin')) return 'admin';

  const ref = String(req.headers.referer || '').toLowerCase();
  if (ref.includes('/worker-') || ref.includes('/worker/')) return 'worker';
  if (ref.includes('/employer-') || ref.includes('/employer/')) return 'employer';
  if (ref.includes('/admin-') || ref.includes('/admin/')) return 'admin';
  return null;
}

function shouldUseSecureCookies(req) {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  const forwardedProto = String(req?.get?.('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
  const isHttps = Boolean(req?.secure || forwardedProto === 'https');
  return process.env.NODE_ENV === 'production' && isHttps;
}

function extractAllSessionTokens(req) {
  const tokens = [];
  const authHeader = req?.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) tokens.push(bearer);
  }
  if (req?.cookies) {
    Object.values(ROLE_SESSION_COOKIES).forEach((name) => {
      if (req.cookies[name]) tokens.push(req.cookies[name]);
    });
    if (req.cookies[SESSION_COOKIE]) tokens.push(req.cookies[SESSION_COOKIE]);
  }
  return Array.from(new Set(tokens.filter(Boolean)));
}

function extractSessionToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const preferredRole = inferRequestedRole(req);
  if (preferredRole && req.cookies && req.cookies[ROLE_SESSION_COOKIES[preferredRole]]) {
    return req.cookies[ROLE_SESSION_COOKIES[preferredRole]];
  }
  if (req.cookies && req.cookies[SESSION_COOKIE]) {
    return req.cookies[SESSION_COOKIE];
  }
  return null;
}

async function createUserSession(res, user, req, remember = false) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSha256(rawToken);
  const ttlHours = remember ? 24 * 7 : 24;
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  await pool.query(
    `INSERT INTO user_sessions (user_id, session_token_hash, role, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      user.id,
      tokenHash,
      user.role,
      req.ip || null,
      String(req.get('user-agent') || '').slice(0, 255) || null,
      expiresAt,
    ]
  );

  const cookieOpts = {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookies(req),
    maxAge: ttlHours * 60 * 60 * 1000,
    path: '/',
  };
  res.cookie(SESSION_COOKIE, rawToken, cookieOpts);
  const roleCookie = ROLE_SESSION_COOKIES[user.role];
  if (roleCookie) {
    res.cookie(roleCookie, rawToken, cookieOpts);
  }

  return rawToken;
}

async function checkPhoneOtpSecurity(executor, { userId = null, phone = null }) {
  const normPhone = normalizePhoneDigits(phone);
  const [recentRows] = await executor.query(
    `SELECT id, user_id, phone, attempts, consumed_at, created_at
     FROM otp_verifications
     WHERE (phone = ? AND ? != '') OR user_id = ?
     ORDER BY id DESC
     LIMIT 20`,
    [normPhone, normPhone, userId || 0]
  );

  const cutoffMs = Date.now() - OTP_LOCK_WINDOW_MINUTES * 60 * 1000;
  const recent = (recentRows || []).filter((r) => {
    const t = r.created_at ? new Date(r.created_at).getTime() : Date.now();
    return Number.isFinite(t) && t >= cutoffMs;
  });
  const totalFailedAttempts = recent.reduce((sum, r) => sum + Number(r.attempts || 0), 0);
  const remainingAttempts = Math.max(0, MAX_OTP_ATTEMPTS - totalFailedAttempts);
  return {
    normPhone,
    totalFailedAttempts,
    remainingAttempts,
    locked: totalFailedAttempts >= MAX_OTP_ATTEMPTS,
  };
}

async function createOtpRecord(executor, userId, purpose, phone = null) {
  const otp = generateNumericOtp();
  const otpHash = hashSha256(otp);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);
  const normPhone = normalizePhoneDigits(phone);

  await executor.query(
    `UPDATE otp_verifications
     SET consumed_at = NOW()
     WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL`,
    [userId, purpose]
  );

  await executor.query(
    `INSERT INTO otp_verifications (user_id, phone, purpose, otp_code_hash, expires_at)
     VALUES (?, ?, ?, ?, ?)`,
    [userId, normPhone || null, purpose, otpHash, expiresAt]
  );

  return otp;
}

async function getRoleProfile(user) {
  if (user.role === 'worker') {
    const [rows] = await pool.query(
      'SELECT id, full_name, primary_skill, city, kyc_status, availability_status FROM workers WHERE user_id = ? LIMIT 1',
      [user.id]
    );
    return rows[0] || null;
  }
  if (user.role === 'employer') {
    const [rows] = await pool.query(
      'SELECT id, company_name, contact_name, city, verification_status FROM employers WHERE user_id = ? LIMIT 1',
      [user.id]
    );
    return rows[0] || null;
  }
  const [rows] = await pool.query(
    'SELECT id, full_name, admin_level FROM admins WHERE user_id = ? LIMIT 1',
    [user.id]
  );
  return rows[0] || null;
}

/**
 * Verify session cookie/token against user_sessions and attach req.user.
 */
async function requireAuth(req, res, next) {
  try {
    const rawToken = extractSessionToken(req);
    if (!rawToken) {
      return res.status(401).json({ ok: false, error: 'Authentication required.' });
    }

    const tokenHash = hashSha256(rawToken);
    const [rows] = await pool.query(
      `SELECT s.id AS session_id, s.user_id, s.role AS session_role, s.expires_at,
              u.email, u.phone, u.role, u.status, u.is_verified, u.last_seen_at
       FROM user_sessions s
       INNER JOIN users u ON u.id = s.user_id
       WHERE s.session_token_hash = ?
         AND s.revoked_at IS NULL
         AND s.expires_at > NOW()
       LIMIT 1`,
      [tokenHash]
    );

    const session = rows[0];
    if (!session) {
      return res.status(401).json({ ok: false, error: 'Session expired or invalid.' });
    }
    if (session.status === 'suspended') {
      return res.status(403).json({ ok: false, error: 'Account is suspended.' });
    }

    req.user = {
      id: session.user_id,
      sessionId: session.session_id,
      sessionTokenHash: tokenHash,
      email: session.email,
      phone: session.phone,
      role: session.role,
      status: session.status,
      isVerified: Boolean(session.is_verified),
    };

    pool.query('UPDATE users SET last_seen_at = NOW() WHERE id = ?', [session.user_id]).catch(() => {});
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Enforce role-based access control on protected routes.
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    requireAuth(req, res, (err) => {
      if (err) return next(err);
      if (!req.user || !allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
          ok: false,
          error: `Access denied. Required role: ${allowedRoles.join(' or ')}.`,
        });
      }
      return next();
    });
  };
}

// POST /api/auth/register/worker
router.post('/register/worker', async (req, res, next) => {
  const { fullName, email, phone, primarySkill, city, password, termsAccepted } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (termsAccepted === false || termsAccepted === 'false') {
    return res.status(400).json({ ok: false, error: 'Please accept the Terms & Conditions to register.' });
  }
  if (!fullName || !EMAIL_PATTERN.test(cleanEmail) || !phone || !password) {
    return res.status(400).json({ ok: false, error: 'Full name, valid email, mobile number, and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
  }

  let conn;
  try {
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
    }

    const phoneDup = await checkDuplicateFraud(pool, {
      userId: 0,
      workerId: 0,
      aadhaarHash: null,
      normalizedPhone: normalizePhone10(phone),
    });
    if (phoneDup.isDuplicate) {
      return res.status(409).json({ ok: false, fraudAlert: true, error: phoneDup.reason });
    }

    const sec = await checkPhoneOtpSecurity(pool, { phone });
    if (sec.locked) {
      return res.status(429).json({
        ok: false,
        error: 'Security limit reached: OTP cannot be tried more than 3 times on this phone number. Please wait 30 minutes.',
      });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [userRes] = await conn.query(
      `INSERT INTO users (email, phone, password_hash, role, status, is_verified, terms_accepted_at)
       VALUES (?, ?, ?, 'worker', 'pending', 0, NOW())`,
      [cleanEmail, String(phone).trim(), passwordHash]
    );
    const userId = userRes.insertId;

    await conn.query(
      `INSERT INTO workers (user_id, full_name, primary_skill, city)
       VALUES (?, ?, ?, ?)`,
      [userId, String(fullName).trim(), primarySkill ? String(primarySkill).trim() : null, city ? String(city).trim() : null]
    );

    const otp = await createOtpRecord(conn, userId, 'register', phone);
    await conn.commit();

    return res.status(201).json({
      ok: true,
      requiresOtp: true,
      email: cleanEmail,
      phone: String(phone).trim(),
      remainingAttempts: sec.remainingAttempts,
      role: 'worker',
      message: 'Worker account created. Please verify the 6-digit OTP to activate your account (max 3 attempts).',
      ...(isDevMode() ? { devOtp: otp } : {}),
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/auth/register/employer
router.post('/register/employer', async (req, res, next) => {
  const { companyName, contactName, email, phone, city, password } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!companyName || !contactName || !EMAIL_PATTERN.test(cleanEmail) || !phone || !password) {
    return res.status(400).json({ ok: false, error: 'Company name, contact person, valid email, phone, and password are required.' });
  }
  if (String(password).length < 6) {
    return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
  }

  let conn;
  try {
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [cleanEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ ok: false, error: 'An account with this email already exists.' });
    }

    const phoneDup = await checkDuplicateFraud(pool, {
      userId: 0,
      workerId: 0,
      aadhaarHash: null,
      normalizedPhone: normalizePhone10(phone),
    });
    if (phoneDup.isDuplicate) {
      return res.status(409).json({ ok: false, fraudAlert: true, error: phoneDup.reason });
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [userRes] = await conn.query(
      `INSERT INTO users (email, phone, password_hash, role, status, is_verified)
       VALUES (?, ?, ?, 'employer', 'pending', 0)`,
      [cleanEmail, String(phone).trim(), passwordHash]
    );
    const userId = userRes.insertId;

    await conn.query(
      `INSERT INTO employers (user_id, company_name, contact_name, city)
       VALUES (?, ?, ?, ?)`,
      [userId, String(companyName).trim(), String(contactName).trim(), city ? String(city).trim() : null]
    );

    const otp = await createOtpRecord(conn, userId, 'register', phone);
    await conn.commit();

    return res.status(201).json({
      ok: true,
      requiresOtp: true,
      email: cleanEmail,
      role: 'employer',
      message: 'Employer account created. Please verify the 6-digit OTP to activate your account.',
      ...(isDevMode() ? { devOtp: otp } : {}),
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// Helper to resolve user by email or mobile number (with normalized 10-digit fallback)
async function resolveUserByIdentifier(identifier) {
  const cleanKey = String(identifier || '').trim().toLowerCase();
  if (!cleanKey) return null;
  const [exactRows] = await pool.query(
    `SELECT id, email, phone, password_hash, role, status, is_verified
     FROM users
     WHERE LOWER(email) = ? OR phone = ?
     LIMIT 1`,
    [cleanKey, String(identifier || '').trim()]
  );
  if (exactRows[0]) return exactRows[0];

  const targetDigits = normalizePhoneDigits(identifier);
  if (targetDigits.length >= 7) {
    const [phoneUsers] = await pool.query(
      'SELECT id, email, phone, password_hash, role, status, is_verified FROM users WHERE phone IS NOT NULL LIMIT 200'
    );
    return (phoneUsers || []).find((u) => normalizePhoneDigits(u.phone) === targetDigits) || null;
  }
  return null;
}

// POST /api/auth/otp/send
router.post('/otp/send', async (req, res, next) => {
  const { email, phone, identifier, purpose = 'register' } = req.body || {};
  const lookup = String(email || phone || identifier || '').trim();

  if (!lookup || !['register', 'login', 'reset_password'].includes(purpose)) {
    return res.status(400).json({ ok: false, error: 'Valid email or mobile number and OTP purpose are required.' });
  }

  try {
    const user = await resolveUserByIdentifier(lookup);
    if (!user) {
      return res.status(404).json({ ok: false, error: 'No account found for this email or phone number.' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ ok: false, error: 'Account is suspended.' });
    }

    const sec = await checkPhoneOtpSecurity(pool, { userId: user.id, phone: phone || user.phone });
    if (sec.locked) {
      return res.status(429).json({
        ok: false,
        locked: true,
        remainingAttempts: 0,
        error: 'Security limit reached: OTP cannot be tried more than 3 times on this phone number. Please wait 30 minutes.',
      });
    }

    const otp = await createOtpRecord(pool, user.id, purpose, phone || user.phone);
    return res.json({
      ok: true,
      email: user.email,
      phone: user.phone,
      remainingAttempts: sec.remainingAttempts,
      message: `A new 6-digit OTP has been sent (${sec.remainingAttempts} tries left on this number).`,
      ...(isDevMode() ? { devOtp: otp } : {}),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/otp/verify
router.post('/otp/verify', async (req, res, next) => {
  const { email, phone, identifier, otp, purpose = 'register' } = req.body || {};
  const lookup = String(email || phone || identifier || '').trim();
  const cleanOtp = String(otp || '').trim();

  if (!lookup || !/^\d{6}$/.test(cleanOtp)) {
    return res.status(400).json({ ok: false, error: 'Valid email/phone and 6-digit OTP are required.' });
  }

  try {
    const user = await resolveUserByIdentifier(lookup);
    if (!user) {
      return res.status(404).json({ ok: false, error: 'Account not found.' });
    }

    const sec = await checkPhoneOtpSecurity(pool, { userId: user.id, phone: phone || user.phone });
    if (sec.locked) {
      return res.status(429).json({
        ok: false,
        locked: true,
        remainingAttempts: 0,
        error: 'Security limit reached: OTP cannot be tried more than 3 times on this phone number. Please wait 30 minutes.',
      });
    }

    const [otps] = await pool.query(
      `SELECT id, otp_code_hash, attempts, expires_at
       FROM otp_verifications
       WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL
       ORDER BY id DESC
       LIMIT 1`,
      [user.id, purpose]
    );
    const record = otps[0];
    if (!record) {
      return res.status(400).json({ ok: false, error: 'No active OTP found. Please request a new code.' });
    }
    if (new Date(record.expires_at).getTime() <= Date.now()) {
      return res.status(400).json({ ok: false, error: 'OTP has expired. Please request a new code.' });
    }
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({
        ok: false,
        locked: true,
        remainingAttempts: 0,
        error: 'Maximum 3 OTP attempts reached on this phone number. Locked for 30 minutes.',
      });
    }

    const expectedBuf = Buffer.from(record.otp_code_hash, 'hex');
    const providedBuf = Buffer.from(hashSha256(cleanOtp), 'hex');
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      await pool.query('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = ?', [record.id]);
      const nextTotalFailed = sec.totalFailedAttempts + 1;
      const attemptsLeft = Math.max(0, MAX_OTP_ATTEMPTS - nextTotalFailed);
      if (attemptsLeft === 0) {
        return res.status(429).json({
          ok: false,
          locked: true,
          remainingAttempts: 0,
          error: 'Maximum 3 wrong OTP tries reached for this phone number. OTP is locked for 30 minutes for security.',
        });
      }
      return res.status(400).json({
        ok: false,
        remainingAttempts: attemptsLeft,
        error: `Invalid OTP code. ${attemptsLeft} attempt(s) remaining on this number.`,
      });
    }

    await pool.query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = ?', [record.id]);

    if (purpose === 'register' || purpose === 'login') {
      await pool.query(
        "UPDATE users SET is_verified = 1, status = CASE WHEN status = 'pending' THEN 'active' ELSE status END, last_seen_at = NOW() WHERE id = ?",
        [user.id]
      );
      user.is_verified = 1;
      user.status = user.status === 'pending' ? 'active' : user.status;
      await createUserSession(res, user, req, false);
    }

    const profile = await getRoleProfile(user);
    return res.json({
      ok: true,
      message: 'OTP verified successfully.',
      redirectTo: dashboardForRole(user.role),
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        isVerified: Boolean(user.is_verified),
        profile,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/login/worker-otp (Worker login via Name + Phone Number -> OTP)
router.post('/login/worker-otp', async (req, res, next) => {
  const { fullName, phone, termsAccepted } = req.body || {};
  const cleanName = String(fullName || '').trim();
  const normPhone = normalizePhoneDigits(phone);

  if (termsAccepted !== true && termsAccepted !== 'true' && termsAccepted !== 1 && termsAccepted !== '1') {
    return res.status(400).json({ ok: false, error: 'Please accept the Terms & Conditions before continuing.' });
  }
  if (!cleanName || normPhone.length < 7) {
    return res.status(400).json({ ok: false, error: 'Please enter both your Name and valid Mobile Number.' });
  }

  try {
    const user = await resolveUserByIdentifier(phone);
    if (!user || user.role !== 'worker') {
      return res.status(404).json({ ok: false, error: 'No worker account found with this mobile number.' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ ok: false, error: 'Your account has been suspended by Operations Admin.' });
    }

    const [wRows] = await pool.query('SELECT id, full_name FROM workers WHERE user_id = ? LIMIT 1', [user.id]);
    const worker = wRows[0];
    if (worker) {
      const dbName = String(worker.full_name || '').trim().toLowerCase();
      const inputLower = cleanName.toLowerCase();
      if (dbName && !dbName.includes(inputLower) && !inputLower.includes(dbName)) {
        return res.status(401).json({
          ok: false,
          error: 'Name and phone number do not match our registered worker account.',
        });
      }
    }

    const sec = await checkPhoneOtpSecurity(pool, { userId: user.id, phone: user.phone || phone });
    if (sec.locked) {
      return res.status(429).json({
        ok: false,
        locked: true,
        remainingAttempts: 0,
        error: 'Security limit reached: You cannot try OTP more than 3 times on this phone number. Try again after 30 minutes.',
      });
    }

    await pool.query('UPDATE users SET terms_accepted_at = COALESCE(terms_accepted_at, NOW()) WHERE id = ?', [user.id]);
    const otp = await createOtpRecord(pool, user.id, 'login', user.phone || phone);
    return res.json({
      ok: true,
      requiresOtp: true,
      purpose: 'login',
      email: user.email,
      phone: user.phone,
      remainingAttempts: sec.remainingAttempts,
      message: `OTP sent for ${worker?.full_name || cleanName} (${sec.remainingAttempts} attempts remaining on this number).`,
      ...(isDevMode() ? { devOtp: otp } : {}),
    });
  } catch (err) {
    return next(err);
  }
});

async function handleRoleLogin(expectedRole, req, res, next) {
  const { identifier, email, password, remember, termsAccepted } = req.body || {};
  const loginKey = String(identifier || email || '').trim().toLowerCase();

  if (termsAccepted === false || termsAccepted === 'false') {
    return res.status(400).json({ ok: false, error: 'Please accept the Terms & Conditions to sign in.' });
  }
  if (!loginKey || !password) {
    return res.status(400).json({ ok: false, error: 'Email/phone and password are required.' });
  }

  try {
    const user = await resolveUserByIdentifier(identifier || email);
    if (!user) {
      return res.status(401).json({ ok: false, error: 'Invalid credentials.' });
    }

    const validPassword = await bcrypt.compare(String(password), user.password_hash);
    if (!validPassword) {
      return res.status(401).json({ ok: false, error: 'Invalid credentials.' });
    }

    if (user.role !== expectedRole) {
      return res.status(403).json({
        ok: false,
        error: `This account is registered as "${user.role}". Please sign in using the ${user.role} login portal.`,
      });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({ ok: false, error: 'Your account has been suspended by Operations Admin.' });
    }

    if (!user.is_verified) {
      const sec = await checkPhoneOtpSecurity(pool, { userId: user.id, phone: user.phone });
      if (sec.locked) {
        return res.status(429).json({
          ok: false,
          locked: true,
          remainingAttempts: 0,
          error: 'Security limit reached: OTP cannot be tried more than 3 times on this phone number.',
        });
      }
      const otp = await createOtpRecord(pool, user.id, 'register', user.phone);
      return res.status(403).json({
        ok: false,
        requiresOtp: true,
        email: user.email,
        phone: user.phone,
        remainingAttempts: sec.remainingAttempts,
        error: 'Account not verified yet. Please verify the OTP sent to complete activation.',
        ...(isDevMode() ? { devOtp: otp } : {}),
      });
    }

    await createUserSession(res, user, req, Boolean(remember));
    await pool.query('UPDATE users SET last_seen_at = NOW(), terms_accepted_at = COALESCE(terms_accepted_at, NOW()) WHERE id = ?', [user.id]);
    const profile = await getRoleProfile(user);

    return res.json({
      ok: true,
      message: 'Signed in successfully.',
      redirectTo: dashboardForRole(user.role),
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        isVerified: true,
        profile,
      },
    });
  } catch (err) {
    return next(err);
  }
}

router.post('/login/worker', (req, res, next) => handleRoleLogin('worker', req, res, next));
router.post('/login/employer', (req, res, next) => handleRoleLogin('employer', req, res, next));
router.post('/login/admin', (req, res, next) => handleRoleLogin('admin', req, res, next));

// POST /api/auth/logout
router.post('/logout', async (req, res, next) => {
  try {
    const rawToken = extractSessionToken(req);
    const preferredRole = inferRequestedRole(req);
    if (rawToken) {
      await pool.query(
        'UPDATE user_sessions SET revoked_at = NOW() WHERE session_token_hash = ? AND revoked_at IS NULL',
        [hashSha256(rawToken)]
      );
    }
    if (preferredRole && ROLE_SESSION_COOKIES[preferredRole]) {
      res.clearCookie(ROLE_SESSION_COOKIES[preferredRole], { path: '/' });
    } else {
      Object.values(ROLE_SESSION_COOKIES).forEach((name) => res.clearCookie(name, { path: '/' }));
    }
    if (!req.cookies || !rawToken || req.cookies[SESSION_COOKIE] === rawToken) {
      res.clearCookie(SESSION_COOKIE, { path: '/' });
    }
    return res.json({ ok: true, message: 'Logged out successfully.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/forgot-password
router.post('/forgot-password', async (req, res, next) => {
  const { email } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!EMAIL_PATTERN.test(cleanEmail)) {
    return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
  }

  try {
    const [rows] = await pool.query('SELECT id, status, phone FROM users WHERE email = ? LIMIT 1', [cleanEmail]);
    if (rows.length === 0 || rows[0].status === 'suspended') {
      return res.json({
        ok: true,
        message: 'If an active account exists for this email, a password reset OTP has been generated.',
      });
    }

    const sec = await checkPhoneOtpSecurity(pool, { userId: rows[0].id, phone: rows[0].phone });
    if (sec.locked) {
      return res.status(429).json({
        ok: false,
        error: 'Security limit reached: OTP cannot be tried more than 3 times on this phone number. Please wait 30 minutes.',
      });
    }

    const otp = await createOtpRecord(pool, rows[0].id, 'reset_password', rows[0].phone);
    return res.json({
      ok: true,
      message: 'If an active account exists for this email, a password reset OTP has been generated.',
      ...(isDevMode() ? { devOtp: otp } : {}),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/auth/reset-password
router.post('/reset-password', async (req, res, next) => {
  const { email, otp, newPassword } = req.body || {};
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanOtp = String(otp || '').trim();

  if (!EMAIL_PATTERN.test(cleanEmail) || !/^\d{6}$/.test(cleanOtp)) {
    return res.status(400).json({ ok: false, error: 'Valid email and 6-digit OTP are required.' });
  }
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ ok: false, error: 'New password must be at least 6 characters.' });
  }

  let conn;
  try {
    const [users] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [cleanEmail]);
    if (users.length === 0) {
      return res.status(400).json({ ok: false, error: 'Invalid email or OTP.' });
    }
    const userId = users[0].id;

    const [otps] = await pool.query(
      `SELECT id, otp_code_hash, attempts, expires_at
       FROM otp_verifications
       WHERE user_id = ? AND purpose = 'reset_password' AND consumed_at IS NULL
       ORDER BY id DESC
       LIMIT 1`,
      [userId]
    );
    const record = otps[0];
    if (!record || new Date(record.expires_at).getTime() <= Date.now()) {
      return res.status(400).json({ ok: false, error: 'Reset OTP is missing or expired.' });
    }
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({ ok: false, error: 'Too many failed attempts. Please request a new reset OTP.' });
    }

    const expectedBuf = Buffer.from(record.otp_code_hash, 'hex');
    const providedBuf = Buffer.from(hashSha256(cleanOtp), 'hex');
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      await pool.query('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = ?', [record.id]);
      return res.status(400).json({ ok: false, error: 'Invalid reset OTP.' });
    }

    const newHash = await bcrypt.hash(String(newPassword), 10);
    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = ?', [record.id]);
    await conn.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, userId]);
    await conn.query('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [userId]);

    await conn.commit();
    res.clearCookie(SESSION_COOKIE, { path: '/' });

    return res.json({
      ok: true,
      message: 'Password has been reset successfully. Please sign in with your new password.',
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const profile = await getRoleProfile(req.user);
    return res.json({
      ok: true,
      user: {
        ...req.user,
        profile,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, async (req, res, next) => {
  const { phone, fullName, primarySkill, companyName, contactName, city, currentPassword, newPassword } = req.body || {};

  try {
    if (newPassword) {
      if (!currentPassword) {
        return res.status(400).json({ ok: false, error: 'Current password is required to set a new password.' });
      }
      if (String(newPassword).length < 6) {
        return res.status(400).json({ ok: false, error: 'New password must be at least 6 characters.' });
      }
      const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
      const valid = rows[0] && (await bcrypt.compare(String(currentPassword), rows[0].password_hash));
      if (!valid) {
        return res.status(400).json({ ok: false, error: 'Current password is incorrect.' });
      }
      const nextHash = await bcrypt.hash(String(newPassword), 10);
      await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [nextHash, req.user.id]);
    }

    if (phone !== undefined) {
      await pool.query('UPDATE users SET phone = ? WHERE id = ?', [String(phone).trim() || null, req.user.id]);
    }

    if (req.user.role === 'worker') {
      await pool.query(
        `UPDATE workers
         SET full_name = COALESCE(?, full_name),
             primary_skill = COALESCE(?, primary_skill),
             city = COALESCE(?, city)
         WHERE user_id = ?`,
        [
          fullName ? String(fullName).trim() : null,
          primarySkill !== undefined ? String(primarySkill).trim() : null,
          city !== undefined ? String(city).trim() : null,
          req.user.id,
        ]
      );
    } else if (req.user.role === 'employer') {
      await pool.query(
        `UPDATE employers
         SET company_name = COALESCE(?, company_name),
             contact_name = COALESCE(?, contact_name),
             city = COALESCE(?, city)
         WHERE user_id = ?`,
        [
          companyName ? String(companyName).trim() : null,
          contactName ? String(contactName).trim() : null,
          city !== undefined ? String(city).trim() : null,
          req.user.id,
        ]
      );
    } else if (req.user.role === 'admin' && fullName) {
      await pool.query('UPDATE admins SET full_name = ? WHERE user_id = ?', [String(fullName).trim(), req.user.id]);
    }

    const [updatedUsers] = await pool.query(
      'SELECT id, email, phone, role, status, is_verified FROM users WHERE id = ? LIMIT 1',
      [req.user.id]
    );
    const updatedUser = updatedUsers[0];
    const profile = await getRoleProfile(updatedUser);

    return res.json({
      ok: true,
      message: 'Account profile updated.',
      user: {
        id: updatedUser.id,
        email: updatedUser.email,
        phone: updatedUser.phone,
        role: updatedUser.role,
        status: updatedUser.status,
        isVerified: Boolean(updatedUser.is_verified),
        profile,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = {
  router,
  requireAuth,
  requireRole,
  hashSha256,
  SESSION_COOKIE,
  ROLE_SESSION_COOKIES,
  extractAllSessionTokens,
  shouldUseSecureCookies,
};
