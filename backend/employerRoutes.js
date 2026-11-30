const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');
const { recordKycSubmission } = require('./kycRoutes');
const { CORE_CATEGORIES } = require('./skillExtractor');
const { getRatingSummaryMap } = require('./ratingRoutes');
const { createNotification } = require('./notificationRoutes');

const CATEGORY_CORE_MAP = {
  1: 'semi_skilled',
  2: 'unskilled',
  3: 'skilled',
  4: 'semi_skilled',
  5: 'semi_skilled',
  6: 'skilled',
  7: 'unskilled',
  8: 'online_freelancing',
  9: 'unskilled',
  10: 'semi_skilled',
  11: 'semi_skilled',
  12: 'online_freelancing',
};

function normalizeGigClassification(body = {}) {
  const catId = body.categoryId ? Number(body.categoryId) : null;
  const inferredCore = (catId && CATEGORY_CORE_MAP[catId]) || 'semi_skilled';
  const coreCategory = ['unskilled', 'semi_skilled', 'skilled', 'online_freelancing'].includes(body.coreCategory)
    ? body.coreCategory
    : inferredCore;
  const workMode = ['physical', 'online'].includes(body.workMode)
    ? body.workMode
    : coreCategory === 'online_freelancing'
      ? 'online'
      : 'physical';
  const validWageType = ['hourly', 'daily', 'weekly', 'monthly', 'fixed'].includes(body.wageType)
    ? body.wageType
    : 'daily';
  const durationTag = ['hourly', 'daily', 'weekly', 'monthly'].includes(body.durationTag)
    ? body.durationTag
    : ['hourly', 'daily', 'weekly', 'monthly'].includes(validWageType)
      ? validWageType
      : 'daily';
  const engagementType = ['part_time', 'full_time'].includes(body.engagementType)
    ? body.engagementType
    : 'part_time';
  const isInstant = body.isInstant === true || body.isInstant === 1 || body.isInstant === '1' || body.isInstant === 'true' ? 1 : 0;
  const isReplacement =
    body.isReplacement === true || body.isReplacement === 1 || body.isReplacement === '1' || body.isReplacement === 'true'
      ? 1
      : 0;
  const urgencyMinutes = body.urgencyMinutes
    ? Math.max(5, Math.min(240, Number(body.urgencyMinutes)))
    : isInstant
      ? 30
      : null;

  return {
    coreCategory,
    workMode,
    validWageType,
    durationTag,
    engagementType,
    isInstant,
    isReplacement,
    urgencyMinutes,
  };
}

const router = express.Router();
router.use(requireRole('employer'));

const uploadsDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const DOC_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const uploadLogo = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!IMAGE_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, or WebP images are allowed for company logos.'));
    }
    return cb(null, true);
  },
}).single('logo');

const uploadBusinessDoc = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!DOC_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only PDF, DOC, DOCX, JPG, PNG, or WebP files are allowed.'));
    }
    return cb(null, true);
  },
}).single('document');

function runUpload(middleware) {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err) {
        return res.status(400).json({ ok: false, error: err.message || 'File upload failed.' });
      }
      return next();
    });
  };
}

function maskDocumentNumber(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  if (clean.length <= 4) return '****';
  return `${'*'.repeat(clean.length - 4)}${clean.slice(-4)}`;
}

function normalizeRequirementsInput(requirements) {
  if (!requirements) return [];
  if (Array.isArray(requirements)) {
    return requirements
      .map((item) => {
        if (typeof item === 'string') {
          return { requiredSkill: item.trim(), minExperienceYears: 0, notes: null };
        }
        return {
          requiredSkill: String(item.requiredSkill || item.skill || '').trim(),
          minExperienceYears: Number(item.minExperienceYears || 0) || 0,
          notes: item.notes ? String(item.notes).trim() : null,
        };
      })
      .filter((item) => item.requiredSkill);
  }
  return String(requirements)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((skill) => ({ requiredSkill: skill, minExperienceYears: 0, notes: null }));
}

async function getEmployerContext(userId) {
  const [employers] = await pool.query(
    'SELECT id, user_id, company_name, contact_name, city, verification_status FROM employers WHERE user_id = ? LIMIT 1',
    [userId]
  );
  const employer = employers[0];
  if (!employer) return null;

  await pool.query(
    'INSERT IGNORE INTO employer_profiles (employer_id, company_name, city) VALUES (?, ?, ?)',
    [employer.id, employer.company_name, employer.city || null]
  );
  await pool.query(
    'INSERT IGNORE INTO employer_verification (employer_id, status) VALUES (?, ?)',
    [employer.id, employer.verification_status || 'unverified']
  );

  return employer;
}

async function loadEmployerGigs(employerId) {
  const [gigs] = await pool.query(
    `SELECT g.*, c.name AS category_name
     FROM gigs g
     LEFT JOIN gig_categories c ON c.id = g.category_id
     WHERE g.employer_id = ?
     ORDER BY g.created_at DESC, g.id DESC`,
    [employerId]
  );

  if (!gigs.length) return [];

  const gigIds = gigs.map((g) => g.id);
  const placeholders = gigIds.map(() => '?').join(', ');
  const [reqs] = await pool.query(
    `SELECT * FROM gig_requirements WHERE gig_id IN (${placeholders}) ORDER BY id ASC`,
    gigIds
  );

  const reqsByGig = new Map();
  reqs.forEach((r) => {
    if (!reqsByGig.has(r.gig_id)) reqsByGig.set(r.gig_id, []);
    reqsByGig.get(r.gig_id).push(r);
  });

  return gigs.map((g) => ({
    ...g,
    requirements: reqsByGig.get(g.id) || [],
  }));
}

async function loadFullEmployerData(userId) {
  const employer = await getEmployerContext(userId);
  if (!employer) return null;

  const [[profileRows], [verificationRows], [documents], [categories], gigs] = await Promise.all([
    pool.query('SELECT * FROM employer_profiles WHERE employer_id = ? LIMIT 1', [employer.id]),
    pool.query('SELECT * FROM employer_verification WHERE employer_id = ? LIMIT 1', [employer.id]),
    pool.query('SELECT * FROM employer_documents WHERE employer_id = ? ORDER BY uploaded_at DESC, id DESC', [
      employer.id,
    ]),
    pool.query('SELECT * FROM gig_categories WHERE is_active = 1 ORDER BY id ASC'),
    loadEmployerGigs(employer.id),
  ]);

  const profile = profileRows[0] || {};
  const verification = verificationRows[0] || { status: employer.verification_status || 'unverified' };

  const checklist = [
    { key: 'company', label: 'Company & business info completed', done: Boolean(profile.business_type && profile.description) },
    { key: 'address', label: 'Business address & PIN added', done: Boolean(profile.address_line && (profile.city || employer.city)) },
    { key: 'tax', label: 'Registration or Tax ID saved', done: Boolean(profile.registration_number || profile.tax_id) },
    { key: 'docs', label: 'Business verification document uploaded', done: documents.length > 0 },
    { key: 'gig', label: 'First gig posted', done: gigs.length > 0 },
  ];
  const profileCompletion = Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100);

  return {
    employer,
    profile,
    verification,
    documents,
    categories,
    gigs,
    checklist,
    profileCompletion,
  };
}

// GET /api/employer/overview
router.get('/overview', async (req, res, next) => {
  try {
    const data = await loadFullEmployerData(req.user.id);
    if (!data) {
      return res.status(404).json({ ok: false, error: 'Employer profile not found.' });
    }

    const openGigs = data.gigs.filter((g) => g.status === 'open').length;
    const instantGigs = data.gigs.filter((g) => Number(g.is_instant) === 1 && g.status === 'open').length;
    const [[appCountRows], [escrowRows], [qrRows], [activeWorkerRows]] = await Promise.all([
      pool.query(
        `SELECT COUNT(*) AS count
         FROM gig_applications ga
         INNER JOIN gigs g ON g.id = ga.gig_id
         WHERE g.employer_id = ? AND ga.status != 'withdrawn'`,
        [data.employer.id]
      ),
      pool.query(
        `SELECT COALESCE(SUM(gross_amount), 0) AS escrowHeld
         FROM payments
         WHERE employer_id = ? AND status IN ('locked', 'release_pending')`,
        [data.employer.id]
      ),
      pool.query(
        `SELECT COUNT(*) AS activeQrCount
         FROM qr_tokens
         WHERE employer_id = ? AND used_at IS NULL AND is_revoked = 0 AND expires_at > NOW()`,
        [data.employer.id]
      ),
      pool.query(
        `SELECT a.id AS attendance_id, a.gig_id, a.worker_id, a.punch_in_at, g.title AS gig_title,
                w.full_name AS worker_name, w.primary_skill
         FROM attendance a
         INNER JOIN gigs g ON g.id = a.gig_id
         INNER JOIN workers w ON w.id = a.worker_id
         WHERE a.employer_id = ? AND a.status = 'checked_in'
         ORDER BY a.punch_in_at DESC`,
        [data.employer.id]
      ),
    ]);

    return res.json({
      ok: true,
      portal: 'employer',
      userId: req.user.id,
      summary: {
        openGigs,
        instantGigs,
        totalGigs: data.gigs.length,
        totalApplicants: Number(appCountRows[0]?.count || 0),
        escrowHeld: Number(escrowRows[0]?.escrowHeld || 0),
        activeQrTokens: Number(qrRows[0]?.activeQrCount || 0),
        checkedInWorkers: activeWorkerRows.length,
        documentsCount: data.documents.length,
        verificationStatus: data.verification.status,
        profileCompletion: data.profileCompletion,
      },
      checklist: data.checklist,
      employer: data.employer,
      profile: data.profile,
      verification: data.verification,
      activeWorkers: activeWorkerRows,
      recentGigs: data.gigs.slice(0, 5),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employer/profile
router.get('/profile', async (req, res, next) => {
  try {
    const data = await loadFullEmployerData(req.user.id);
    if (!data) {
      return res.status(404).json({ ok: false, error: 'Employer profile not found.' });
    }
    return res.json({
      ok: true,
      user: req.user,
      ...data,
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/employer/profile
router.put('/profile', async (req, res, next) => {
  const {
    companyName,
    contactName,
    phone,
    businessType,
    registrationNumber,
    taxId,
    description,
    website,
    addressLine,
    city,
    state,
    pincode,
  } = req.body || {};

  try {
    const employer = await getEmployerContext(req.user.id);
    if (!employer) {
      return res.status(404).json({ ok: false, error: 'Employer profile not found.' });
    }

    if (phone !== undefined) {
      await pool.query('UPDATE users SET phone = ? WHERE id = ?', [String(phone).trim() || null, req.user.id]);
    }

    await pool.query(
      `UPDATE employers
       SET company_name = COALESCE(?, company_name),
           contact_name = COALESCE(?, contact_name),
           city = COALESCE(?, city)
       WHERE id = ?`,
      [
        companyName ? String(companyName).trim() : null,
        contactName ? String(contactName).trim() : null,
        city !== undefined ? String(city).trim() || null : null,
        employer.id,
      ]
    );

    await pool.query(
      `UPDATE employer_profiles
       SET company_name = COALESCE(?, company_name),
           business_type = ?,
           registration_number = ?,
           tax_id = ?,
           description = ?,
           website = ?,
           address_line = ?,
           city = ?,
           state = ?,
           pincode = ?
       WHERE employer_id = ?`,
      [
        companyName ? String(companyName).trim() : null,
        businessType ? String(businessType).trim() : null,
        registrationNumber ? String(registrationNumber).trim() : null,
        taxId ? String(taxId).trim() : null,
        description ? String(description).trim() : null,
        website ? String(website).trim() : null,
        addressLine ? String(addressLine).trim() : null,
        city ? String(city).trim() : null,
        state ? String(state).trim() : null,
        pincode ? String(pincode).trim() : null,
        employer.id,
      ]
    );

    const updated = await loadFullEmployerData(req.user.id);
    return res.json({
      ok: true,
      message: 'Company profile and business address updated.',
      ...updated,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/employer/upload/logo
router.post('/upload/logo', runUpload(uploadLogo), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please select a company logo image.' });
    }
    const employer = await getEmployerContext(req.user.id);
    const fileUrl = `/uploads/${req.file.filename}`;

    await pool.query('UPDATE employer_profiles SET logo_path = ? WHERE employer_id = ?', [fileUrl, employer.id]);

    return res.status(201).json({
      ok: true,
      message: 'Company logo updated.',
      logoPath: fileUrl,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/employer/upload/document
router.post('/upload/document', runUpload(uploadBusinessDoc), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please select a business document file.' });
    }
    const { documentType = 'business_registration', documentName, documentNumber } = req.body || {};
    if (!documentName) {
      return res.status(400).json({ ok: false, error: 'Document name is required.' });
    }

    const validType = ['business_registration', 'tax_certificate', 'address_proof', 'authorization_letter'].includes(
      documentType
    )
      ? documentType
      : 'business_registration';

    const employer = await getEmployerContext(req.user.id);
    const fileUrl = `/uploads/${req.file.filename}`;
    const masked = maskDocumentNumber(documentNumber);

    const [result] = await pool.query(
      `INSERT INTO employer_documents (employer_id, document_type, document_name, document_number_masked, file_path, mime_type, file_size, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [employer.id, validType, String(documentName).trim(), masked, fileUrl, req.file.mimetype, req.file.size]
    );

    await pool.query(
      "UPDATE employer_verification SET status = CASE WHEN status = 'verified' THEN 'verified' ELSE 'pending' END, submitted_at = COALESCE(submitted_at, NOW()) WHERE employer_id = ?",
      [employer.id]
    );
    await pool.query(
      "UPDATE employers SET verification_status = CASE WHEN verification_status = 'verified' THEN 'verified' ELSE 'pending' END WHERE id = ?",
      [employer.id]
    );

    await recordKycSubmission({
      userId: req.user.id,
      subjectType: 'employer',
      documentType: validType,
      documentName: String(documentName).trim(),
      documentNumberMasked: masked,
      filePath: fileUrl,
      isResubmission: employer.verification_status === 'rejected',
    });

    return res.status(201).json({
      ok: true,
      message: 'Business document uploaded and submitted for entity verification.',
      document: {
        id: result.insertId,
        document_type: validType,
        document_name: String(documentName).trim(),
        document_number_masked: masked,
        file_path: fileUrl,
        status: 'pending',
      },
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/employer/documents/:id
router.delete('/documents/:id', async (req, res, next) => {
  try {
    const employer = await getEmployerContext(req.user.id);
    const [result] = await pool.query('DELETE FROM employer_documents WHERE id = ? AND employer_id = ?', [
      Number(req.params.id),
      employer.id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ ok: false, error: 'Document not found.' });
    }
    return res.json({ ok: true, message: 'Business document removed.' });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employer/categories
router.get('/categories', async (req, res, next) => {
  try {
    const [categories] = await pool.query('SELECT * FROM gig_categories WHERE is_active = 1 ORDER BY id ASC');
    return res.json({ ok: true, categories, coreCategories: CORE_CATEGORIES });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employer/gigs
router.get('/gigs', async (req, res, next) => {
  try {
    const employer = await getEmployerContext(req.user.id);
    const gigs = await loadEmployerGigs(employer.id);
    return res.json({ ok: true, gigs });
  } catch (err) {
    return next(err);
  }
});

// POST /api/employer/gigs
router.post('/gigs', async (req, res, next) => {
  const {
    categoryId,
    title,
    description,
    locationCity,
    locationArea,
    address,
    baseWage,
    wageType = 'daily',
    shiftDate,
    startTime,
    endTime,
    workersNeeded = 1,
    requirements,
  } = req.body || {};

  const cls = normalizeGigClassification(req.body || {});
  const resolvedCity =
    String(locationCity || '').trim() || (cls.workMode === 'online' ? 'Remote / Online' : '');

  if (!title || !description || !resolvedCity || !baseWage || Number(baseWage) <= 0) {
    return res.status(400).json({
      ok: false,
      error: 'Gig title, description, city (or online mode), and a positive base wage are required.',
    });
  }

  const needed = Math.max(1, Number(workersNeeded) || 1);
  const reqItems = normalizeRequirementsInput(requirements);

  let conn;
  try {
    const employer = await getEmployerContext(req.user.id);
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [result] = await conn.query(
      `INSERT INTO gigs (employer_id, category_id, title, description, location_city, location_area, address, base_wage, wage_type, shift_date, start_time, end_time, workers_needed, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open')`,
      [
        employer.id,
        categoryId ? Number(categoryId) : null,
        String(title).trim(),
        String(description).trim(),
        resolvedCity,
        locationArea ? String(locationArea).trim() : null,
        address ? String(address).trim() : null,
        Number(baseWage),
        cls.validWageType,
        shiftDate || null,
        startTime || null,
        endTime || null,
        needed,
      ]
    );
    const gigId = result.insertId;

    const shiftDurationHours = (() => {
      const explicit = Number(req.body?.shiftDurationHours);
      if (Number.isFinite(explicit) && explicit >= 0.5 && explicit <= 240) return explicit;
      if (cls.durationTag === 'hourly') return 4;
      if (cls.durationTag === 'weekly') return 40;
      if (cls.durationTag === 'monthly') return 160;
      return 8;
    })();

    await conn.query(
      `UPDATE gigs
       SET core_category = ?, work_mode = ?, duration_tag = ?, engagement_type = ?, is_instant = ?, urgency_minutes = ?, is_replacement = ?, shift_duration_hours = ?
       WHERE id = ?`,
      [
        cls.coreCategory,
        cls.workMode,
        cls.durationTag,
        cls.engagementType,
        cls.isInstant,
        cls.urgencyMinutes,
        cls.isReplacement,
        shiftDurationHours,
        gigId,
      ]
    );

    for (const reqItem of reqItems) {
      await conn.query(
        'INSERT INTO gig_requirements (gig_id, required_skill, min_experience_years, notes) VALUES (?, ?, ?, ?)',
        [gigId, reqItem.requiredSkill, reqItem.minExperienceYears, reqItem.notes]
      );
    }

    await conn.commit();
    const gigs = await loadEmployerGigs(employer.id);
    const created = gigs.find((g) => g.id === gigId) || { id: gigId, title: String(title).trim(), status: 'open' };

    return res.status(201).json({
      ok: true,
      message: cls.isInstant ? 'Instant hyperlocal request published!' : 'Gig posted successfully.',
      gig: created,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/employer/gigs/instant (Phase 16: 1-tap Urgent Hyperlocal Request + Immediate Local Worker Suggestions)
router.post('/gigs/instant', async (req, res, next) => {
  const {
    title,
    description,
    locationCity,
    locationArea,
    address,
    baseWage,
    wageType = 'hourly',
    coreCategory = 'semi_skilled',
    categoryId = 1,
    urgencyMinutes = 30,
    isReplacement = false,
    workersNeeded = 1,
    requirements,
  } = req.body || {};

  if (!title || !baseWage || Number(baseWage) <= 0) {
    return res.status(400).json({ ok: false, error: 'Title and a positive wage are required for an instant request.' });
  }

  let conn;
  try {
    const employer = await getEmployerContext(req.user.id);
    const city = String(locationCity || employer.city || 'Local').trim();
    const desc =
      String(description || '').trim() ||
      `Urgent ${isReplacement ? 'replacement ' : ''}request — needed within ${Number(urgencyMinutes) || 30} minutes.`;
    const cls = normalizeGigClassification({
      categoryId,
      coreCategory,
      workMode: 'physical',
      wageType,
      durationTag: wageType === 'hourly' ? 'hourly' : 'daily',
      engagementType: 'part_time',
      isInstant: true,
      urgencyMinutes,
      isReplacement,
    });
    const reqItems = normalizeRequirementsInput(requirements);

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [ins] = await conn.query(
      `INSERT INTO gigs (employer_id, category_id, title, description, location_city, location_area, address, base_wage, wage_type, shift_date, start_time, end_time, workers_needed, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), NULL, NULL, ?, 'open')`,
      [
        employer.id,
        categoryId ? Number(categoryId) : 1,
        String(title).trim(),
        desc,
        city,
        locationArea ? String(locationArea).trim() : null,
        address ? String(address).trim() : null,
        Number(baseWage),
        cls.validWageType,
        Math.max(1, Number(workersNeeded) || 1),
      ]
    );
    const gigId = ins.insertId;

    const instantHours = (() => {
      const explicit = Number(req.body?.shiftDurationHours);
      if (Number.isFinite(explicit) && explicit >= 0.5 && explicit <= 24) return explicit;
      return cls.durationTag === 'hourly' ? 4 : 8;
    })();

    await conn.query(
      `UPDATE gigs
       SET core_category = ?, work_mode = 'physical', duration_tag = ?, engagement_type = 'part_time', is_instant = 1, urgency_minutes = ?, is_replacement = ?, shift_duration_hours = ?
       WHERE id = ?`,
      [cls.coreCategory, cls.durationTag, cls.urgencyMinutes, cls.isReplacement, instantHours, gigId]
    );

    for (const reqItem of reqItems) {
      await conn.query(
        'INSERT INTO gig_requirements (gig_id, required_skill, min_experience_years, notes) VALUES (?, ?, ?, ?)',
        [gigId, reqItem.requiredSkill, reqItem.minExperienceYears, reqItem.notes]
      );
    }
    await conn.commit();

    const gigs = await loadEmployerGigs(employer.id);
    const created = gigs.find((g) => g.id === gigId);
    const [nearbyWorkers] = await pool.query(
      `SELECT id, full_name, primary_skill, city, availability_status, kyc_status
       FROM workers
       WHERE availability_status = 'available'
       ORDER BY CASE WHEN LOWER(COALESCE(city, '')) = LOWER(?) THEN 0 ELSE 1 END, id DESC
       LIMIT 10`,
      [city]
    );

    return res.status(201).json({
      ok: true,
      message: `Instant hyperlocal request sent! ${nearbyWorkers.length} available worker(s) nearby can respond immediately.`,
      gig: created,
      nearbyWorkers,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// PUT /api/employer/gigs/:id
router.put('/gigs/:id', async (req, res, next) => {
  const gigId = Number(req.params.id);
  const {
    categoryId,
    title,
    description,
    locationCity,
    locationArea,
    address,
    baseWage,
    wageType,
    shiftDate,
    startTime,
    endTime,
    workersNeeded,
    status,
    requirements,
  } = req.body || {};

  if (!title || !description || !locationCity || !baseWage || Number(baseWage) <= 0) {
    return res.status(400).json({ ok: false, error: 'Title, description, city, and positive base wage are required.' });
  }

  let conn;
  try {
    const employer = await getEmployerContext(req.user.id);
    const [existing] = await pool.query('SELECT id, status, wage_type FROM gigs WHERE id = ? AND employer_id = ? LIMIT 1', [
      gigId,
      employer.id,
    ]);
    if (!existing.length) {
      return res.status(404).json({ ok: false, error: 'Gig not found.' });
    }

    const cls = normalizeGigClassification({ ...existing[0], ...req.body });
    const nextWageType = ['hourly', 'daily', 'weekly', 'monthly', 'fixed'].includes(wageType)
      ? wageType
      : existing[0].wage_type;
    const nextStatus = ['open', 'in_progress', 'completed', 'closed'].includes(status) ? status : existing[0].status;

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query(
      `UPDATE gigs
       SET category_id = ?,
           title = ?,
           description = ?,
           location_city = ?,
           location_area = ?,
           address = ?,
           base_wage = ?,
           wage_type = ?,
           shift_date = ?,
           start_time = ?,
           end_time = ?,
           workers_needed = ?,
           status = ?
       WHERE id = ? AND employer_id = ?`,
      [
        categoryId ? Number(categoryId) : null,
        String(title).trim(),
        String(description).trim(),
        String(locationCity).trim(),
        locationArea ? String(locationArea).trim() : null,
        address ? String(address).trim() : null,
        Number(baseWage),
        nextWageType,
        shiftDate || null,
        startTime || null,
        endTime || null,
        Math.max(1, Number(workersNeeded) || 1),
        nextStatus,
        gigId,
        employer.id,
      ]
    );

    if (
      req.body.coreCategory !== undefined ||
      req.body.workMode !== undefined ||
      req.body.durationTag !== undefined ||
      req.body.engagementType !== undefined ||
      req.body.isInstant !== undefined
    ) {
      await conn.query(
        `UPDATE gigs
         SET core_category = ?, work_mode = ?, duration_tag = ?, engagement_type = ?, is_instant = ?, urgency_minutes = ?, is_replacement = ?
         WHERE id = ?`,
        [
          cls.coreCategory,
          cls.workMode,
          cls.durationTag,
          cls.engagementType,
          cls.isInstant,
          cls.urgencyMinutes,
          cls.isReplacement,
          gigId,
        ]
      );
    }

    if (requirements !== undefined) {
      await conn.query('DELETE FROM gig_requirements WHERE gig_id = ?', [gigId]);
      const reqItems = normalizeRequirementsInput(requirements);
      for (const reqItem of reqItems) {
        await conn.query(
          'INSERT INTO gig_requirements (gig_id, required_skill, min_experience_years, notes) VALUES (?, ?, ?, ?)',
          [gigId, reqItem.requiredSkill, reqItem.minExperienceYears, reqItem.notes]
        );
      }
    }

    await conn.commit();
    const gigs = await loadEmployerGigs(employer.id);
    const updated = gigs.find((g) => g.id === gigId);

    return res.json({
      ok: true,
      message: 'Gig updated successfully.',
      gig: updated,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// DELETE /api/employer/gigs/:id
router.delete('/gigs/:id', async (req, res, next) => {
  try {
    const employer = await getEmployerContext(req.user.id);
    const [result] = await pool.query('DELETE FROM gigs WHERE id = ? AND employer_id = ?', [
      Number(req.params.id),
      employer.id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ ok: false, error: 'Gig not found.' });
    }
    return res.json({ ok: true, message: 'Gig deleted.' });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employer/applicants
router.get('/applicants', async (req, res, next) => {
  try {
    const employer = await getEmployerContext(req.user.id);
    const [gigs, [applicants]] = await Promise.all([
      loadEmployerGigs(employer.id),
      pool.query(
        `SELECT ga.*, g.title AS gig_title, g.base_wage AS gig_wage, g.wage_type AS gig_wage_type,
                w.user_id AS worker_user_id, w.full_name, w.primary_skill, w.city AS worker_city,
                w.kyc_status, w.aadhaar_last4, w.ai_kyc_confidence, wp.resume_path
         FROM gig_applications ga
         INNER JOIN gigs g ON g.id = ga.gig_id
         INNER JOIN workers w ON w.id = ga.worker_id
         LEFT JOIN worker_profiles wp ON wp.worker_id = w.id
         WHERE g.employer_id = ?
         ORDER BY ga.applied_at DESC`,
        [employer.id]
      ),
    ]);
    const workerIds = applicants.map((a) => a.worker_id);
    const ratingMap = await getRatingSummaryMap('worker', workerIds).catch(() => new Map());
    const enrichedApplicants = applicants.map((a) => ({
      ...a,
      ratingSummary: ratingMap.get(Number(a.worker_id)) || {
        totalReviews: 0,
        avgStarRating: 0,
        avgReturnRating: 0,
        returnPercent: 0,
      },
    }));
    const hiredWorkers = enrichedApplicants.filter((a) => a.status === 'accepted');

    return res.json({
      ok: true,
      applicants: enrichedApplicants,
      hiredWorkers,
      gigsCount: gigs.length,
      note: applicants.length
        ? `${applicants.length} application(s) across your gigs (${hiredWorkers.length} hired).`
        : 'No applications submitted yet for your gigs.',
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employer/workers (browse worker directory + searchable by skill video keywords, ratings & availability)
router.get('/workers', async (req, res, next) => {
  try {
    const keyword = String(req.query?.keyword || '').trim().toLowerCase();
    const coreCategory = String(req.query?.coreCategory || '').trim().toLowerCase();
    const availableOnly = req.query?.availableOnly === '1' || req.query?.availableOnly === 'true';

    const [workers] = await pool.query(
      `SELECT w.id, w.full_name, w.primary_skill, w.city, w.kyc_status, w.aadhaar_last4, w.ai_kyc_confidence, w.availability_status,
              wp.bio, wp.hourly_rate_min, wp.daily_rate_min, wp.profile_photo_path, wp.resume_path
       FROM workers w
       LEFT JOIN worker_profiles wp ON wp.worker_id = w.id
       ORDER BY w.id DESC
       LIMIT 50`
    );

    const workerIds = workers.map((w) => w.id);
    const [[skills], [videos], ratingMap] = await Promise.all([
      pool.query('SELECT worker_id, skill_name, proficiency_level FROM worker_skills'),
      pool.query('SELECT id, worker_id, title, video_path, duration_seconds, core_category, extracted_keywords_json FROM worker_skill_videos ORDER BY id DESC'),
      getRatingSummaryMap('worker', workerIds).catch(() => new Map()),
    ]);

    const skillsMap = new Map();
    skills.forEach((s) => {
      if (!skillsMap.has(s.worker_id)) skillsMap.set(s.worker_id, []);
      skillsMap.get(s.worker_id).push(s);
    });
    const videosMap = new Map();
    videos.forEach((v) => {
      let kw = [];
      try { kw = JSON.parse(v.extracted_keywords_json || '[]'); } catch (_) {}
      if (!videosMap.has(v.worker_id)) videosMap.set(v.worker_id, []);
      videosMap.get(v.worker_id).push({ ...v, extracted_keywords: kw });
    });

    let enriched = workers.map((w) => {
      const wSkills = skillsMap.get(w.id) || [];
      const wVideos = videosMap.get(w.id) || [];
      const ratingSummary = ratingMap.get(Number(w.id)) || {
        totalReviews: 0,
        avgStarRating: 0,
        avgReturnRating: 0,
        returnPercent: 0,
      };
      return {
        ...w,
        skills: wSkills.slice(0, 3),
        skill_videos: wVideos,
        has_skill_video: wVideos.length > 0,
        has_resume: Boolean(w.resume_path),
        ratingSummary,
      };
    });

    if (availableOnly) {
      enriched = enriched.filter((w) => w.availability_status === 'available');
    }

    if (coreCategory && coreCategory !== 'all') {
      enriched = enriched.filter((w) =>
        w.skill_videos.some((v) => String(v.core_category || '').toLowerCase() === coreCategory) ||
        (w.primary_skill || '').toLowerCase().includes(coreCategory.replace('_', ' '))
      );
    }

    if (keyword) {
      enriched = enriched.filter((w) => {
        const hay = [
          w.full_name,
          w.primary_skill,
          w.city,
          w.bio,
          ...w.skills.map((s) => s.skill_name),
          ...w.skill_videos.flatMap((v) => [v.title, ...(v.extracted_keywords || [])]),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(keyword);
      });
    }

    return res.json({ ok: true, workers: enriched });
  } catch (err) {
    return next(err);
  }
});

// POST /api/employer/hire (Hire or accept a worker directly — supports existing gigId OR auto-creating a quick gig when quickTitle is provided)
router.post('/hire', async (req, res, next) => {
  const { gigId, workerId, note, quickTitle, quickWage, quickHours } = req.body || {};
  if (!workerId || (!gigId && !String(quickTitle || '').trim())) {
    return res.status(400).json({
      ok: false,
      error: 'Please select a worker and either an open gig or enter a quick job title to hire.',
    });
  }

  try {
    const employer = await getEmployerContext(req.user.id);
    const [workerRows] = await pool.query('SELECT id, user_id, full_name, kyc_status FROM workers WHERE id = ? LIMIT 1', [
      Number(workerId),
    ]);
    const worker = workerRows[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    let gig = null;
    if (gigId && String(gigId) !== 'quick_new') {
      const [gigRows] = await pool.query(
        'SELECT id, employer_id, title, location_city, status FROM gigs WHERE id = ? AND employer_id = ? LIMIT 1',
        [Number(gigId), employer.id]
      );
      gig = gigRows[0] || null;
      if (!gig) return res.status(404).json({ ok: false, error: 'Gig not found for your employer account.' });
      if (gig.status === 'closed' || gig.status === 'rejected') {
        return res.status(400).json({ ok: false, error: 'Cannot hire for a closed or rejected gig.' });
      }
    } else {
      const titleClean = String(quickTitle || `Direct Hire — ${worker.full_name}`).trim().slice(0, 175);
      const wageNum = Math.max(50, Number(quickWage) || 600);
      const hrsNum = Math.max(1, Math.min(24, Number(quickHours) || 4));
      const city = employer.city || 'Local';
      const [gigIns] = await pool.query(
        `INSERT INTO gigs (employer_id, category_id, title, description, location_city, location_area, address, base_wage, wage_type, shift_date, start_time, end_time, workers_needed, status)
         VALUES (?, NULL, ?, ?, ?, NULL, NULL, ?, 'daily', NULL, NULL, NULL, 1, 'open')`,
        [employer.id, titleClean, `Direct hire assignment created for ${worker.full_name}`, city, wageNum]
      );
      const newGigId = gigIns.insertId;
      await pool.query(
        `UPDATE gigs
         SET core_category = ?, work_mode = ?, duration_tag = ?, engagement_type = ?, is_instant = ?, urgency_minutes = ?, is_replacement = ?, shift_duration_hours = ?
         WHERE id = ?`,
        ['semi_skilled', 'physical', 'daily', 'part_time', 0, null, 0, hrsNum, newGigId]
      );
      gig = { id: newGigId, employer_id: employer.id, title: titleClean, location_city: city, status: 'open' };
    }

    const [existingApps] = await pool.query(
      'SELECT id, status FROM gig_applications WHERE gig_id = ? AND worker_id = ? LIMIT 1',
      [gig.id, worker.id]
    );

    const decisionNote = note ? String(note).trim().slice(0, 250) : 'Hired by employer after profile/resume review';
    let appId;
    if (existingApps[0]) {
      appId = existingApps[0].id;
      await pool.query("UPDATE gig_applications SET status = 'accepted', decision_note = ? WHERE id = ?", [
        decisionNote,
        appId,
      ]);
    } else {
      const [ins] = await pool.query(
        "INSERT INTO gig_applications (gig_id, worker_id, cover_note, status, decision_note) VALUES (?, ?, 'Direct employer hire offer', 'accepted', ?)",
        [gig.id, worker.id, decisionNote]
      );
      appId = ins.insertId;
    }

    await createNotification(pool, {
      userId: worker.user_id,
      role: 'worker',
      gigId: gig.id,
      notifType: 'hired',
      title: `Hired for "${gig.title}"!`,
      message: `${employer.company_name} reviewed your profile & hired you for "${gig.title}" (${gig.location_city}). Use WorkBridge In-App QR Scanner when your shift starts.`,
      actionTab: 'attendance',
    }).catch(() => {});

    return res.status(201).json({
      ok: true,
      message: `${worker.full_name} hired for "${gig.title}"! You can now lock escrow & generate their unique Attendance QR.`,
      hiredWorker: {
        applicationId: appId,
        gigId: gig.id,
        gigTitle: gig.title,
        workerId: worker.id,
        workerName: worker.full_name,
        status: 'accepted',
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employer/workers/:workerId (view individual worker profile safely + 30-60s skill videos + Aadhaar AI status + ratings)
router.get('/workers/:workerId', async (req, res, next) => {
  try {
    const workerId = Number(req.params.workerId);
    const [workers] = await pool.query(
      `SELECT w.id, w.full_name, w.primary_skill, w.city, w.kyc_status, w.aadhaar_last4, w.ai_kyc_confidence, w.ai_kyc_notes, w.availability_status
       FROM workers w
       WHERE w.id = ?
       LIMIT 1`,
      [workerId]
    );
    if (!workers.length) {
      return res.status(404).json({ ok: false, error: 'Worker not found.' });
    }

    const [[profileRows], [skills], [education], [experience], [availabilityRows], [skillVideosRaw], ratingMap, [recentRatings]] =
      await Promise.all([
        pool.query(
          'SELECT bio, city, state, profile_photo_path, resume_path, hourly_rate_min, daily_rate_min FROM worker_profiles WHERE worker_id = ? LIMIT 1',
          [workerId]
        ),
        pool.query('SELECT skill_name, proficiency_level, years_experience FROM worker_skills WHERE worker_id = ?', [
          workerId,
        ]),
        pool.query(
          'SELECT institution, qualification, field_of_study, start_year, end_year FROM worker_education WHERE worker_id = ?',
          [workerId]
        ),
        pool.query(
          'SELECT job_title, company_name, start_date, end_date, is_current, description FROM worker_experience WHERE worker_id = ?',
          [workerId]
        ),
        pool.query(
          'SELECT is_available, preferred_shift, days_available FROM worker_availability WHERE worker_id = ? LIMIT 1',
          [workerId]
        ),
        pool.query(
          'SELECT id, title, description, video_path, duration_seconds, core_category, extracted_keywords_json, created_at FROM worker_skill_videos WHERE worker_id = ? ORDER BY id DESC',
          [workerId]
        ),
        getRatingSummaryMap('worker', [workerId]).catch(() => new Map()),
        pool.query(
          "SELECT wr.star_rating, wr.return_rating, wr.would_return, wr.review_text, wr.created_at, e.company_name AS rater_name FROM work_ratings wr LEFT JOIN employers e ON e.id = wr.employer_id WHERE wr.target_role = 'worker' AND wr.worker_id = ? ORDER BY wr.id DESC LIMIT 5",
          [workerId]
        ),
      ]);

    const skillVideos = (skillVideosRaw || []).map((v) => {
      let kw = [];
      try { kw = JSON.parse(v.extracted_keywords_json || '[]'); } catch (_) {}
      return { ...v, extracted_keywords: kw };
    });

    const ratingSummary = ratingMap.get(workerId) || {
      totalReviews: 0,
      avgStarRating: 0,
      avgReturnRating: 0,
      returnPercent: 0,
    };

    return res.json({
      ok: true,
      worker: workers[0],
      profile: profileRows[0] || {},
      skills: skills.slice(0, 3),
      skillVideos,
      education,
      experience,
      availability: availabilityRows[0] || null,
      ratingSummary,
      recentRatings,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/employer/activities
router.get('/activities', async (req, res, next) => {
  try {
    const employer = await getEmployerContext(req.user.id);
    const [gigs, [docs]] = await Promise.all([
      loadEmployerGigs(employer.id),
      pool.query('SELECT id, document_name, status, uploaded_at FROM employer_documents WHERE employer_id = ? ORDER BY uploaded_at DESC', [
        employer.id,
      ]),
    ]);

    const activities = [
      ...gigs.map((g) => ({
        type: 'gig',
        title: `Gig "${g.title}" (${g.status})`,
        detail: `${g.location_city} · ₹${g.base_wage}/${g.wage_type} · ${g.workers_needed} worker(s)`,
        timestamp: g.updated_at || g.created_at,
      })),
      ...docs.map((d) => ({
        type: 'verification',
        title: `Document "${d.document_name}" (${d.status})`,
        detail: 'Business verification submission',
        timestamp: d.uploaded_at,
      })),
    ];

    return res.json({
      ok: true,
      activities,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
