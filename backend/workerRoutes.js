const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');
const { recordKycSubmission } = require('./kycRoutes');
const { extractSkillKeywords } = require('./skillExtractor');
const { getRatingSummaryMap } = require('./ratingRoutes');
const { verifyAadhaarWithAi } = require('./aadhaarVerifier');
const { createNotification } = require('./notificationRoutes');

const MAX_WORKER_SKILLS = 3;
const MIN_SKILL_VIDEO_SECONDS = 30;
const MAX_SKILL_VIDEO_SECONDS = 60;

const router = express.Router();
router.use(requireRole('worker'));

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

const VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'video/x-m4v',
]);

const uploadSkillVideo = multer({
  storage,
  limits: { fileSize: 40 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!VIDEO_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only MP4, WebM, MOV, or OGG video files are allowed for skill showcase videos.'));
    }
    return cb(null, true);
  },
}).single('video');

const uploadPhoto = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!IMAGE_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, or WebP images are allowed for profile photos.'));
    }
    return cb(null, true);
  },
}).single('photo');

const uploadDocument = (fieldName) =>
  multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      if (!DOC_MIME_TYPES.has(file.mimetype)) {
        return cb(new Error('Only PDF, DOC, DOCX, JPG, PNG, or WebP files are allowed.'));
      }
      return cb(null, true);
    },
  }).single(fieldName);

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

async function getWorkerContext(userId) {
  const [workers] = await pool.query(
    'SELECT id, user_id, full_name, primary_skill, city, kyc_status, availability_status FROM workers WHERE user_id = ? LIMIT 1',
    [userId]
  );
  const worker = workers[0];
  if (!worker) return null;

  await pool.query('INSERT IGNORE INTO worker_profiles (worker_id, city) VALUES (?, ?)', [
    worker.id,
    worker.city || null,
  ]);
  await pool.query('INSERT IGNORE INTO worker_availability (worker_id) VALUES (?)', [worker.id]);
  await pool.query('INSERT IGNORE INTO worker_payout_methods (worker_id) VALUES (?)', [worker.id]);
  await pool.query('INSERT IGNORE INTO worker_wallets (worker_id) VALUES (?)', [worker.id]);

  return worker;
}

function parseJsonArraySafe(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

async function loadFullWorkerData(userId) {
  const worker = await getWorkerContext(userId);
  if (!worker) return null;

  const [
    [profileRows],
    [availabilityRows],
    [skills],
    [education],
    [experience],
    [documents],
    [skillVideosRaw],
    [payoutMethodRows],
    [walletRows],
  ] = await Promise.all([
    pool.query('SELECT * FROM worker_profiles WHERE worker_id = ? LIMIT 1', [worker.id]),
    pool.query('SELECT * FROM worker_availability WHERE worker_id = ? LIMIT 1', [worker.id]),
    pool.query('SELECT * FROM worker_skills WHERE worker_id = ? ORDER BY id DESC', [worker.id]),
    pool.query('SELECT * FROM worker_education WHERE worker_id = ? ORDER BY end_year DESC, id DESC', [worker.id]),
    pool.query('SELECT * FROM worker_experience WHERE worker_id = ? ORDER BY start_date DESC, id DESC', [worker.id]),
    pool.query('SELECT * FROM worker_documents WHERE worker_id = ? ORDER BY uploaded_at DESC, id DESC', [worker.id]),
    pool.query('SELECT * FROM worker_skill_videos WHERE worker_id = ? ORDER BY id DESC', [worker.id]),
    pool.query('SELECT * FROM worker_payout_methods WHERE worker_id = ? LIMIT 1', [worker.id]),
    pool.query('SELECT * FROM worker_wallets WHERE worker_id = ? LIMIT 1', [worker.id]),
  ]);

  const skillVideos = (skillVideosRaw || []).map((v) => ({
    ...v,
    extracted_keywords: parseJsonArraySafe(v.extracted_keywords_json),
    assigned_skills: parseJsonArraySafe(v.assigned_skills_json),
  }));
  const payoutMethod = payoutMethodRows[0] || { method_type: 'upi', payout_status: 'not_configured' };
  const wallet = walletRows[0] || { available_balance: 0, total_earned: 0, total_withdrawn: 0, currency: 'INR' };

  const profile = profileRows[0] || {};
  const availability = availabilityRows[0] || {
    is_available: 1,
    preferred_shift: 'flexible',
    days_available: 'Mon,Tue,Wed,Thu,Fri,Sat',
  };

  const checklist = [
    { key: 'personal', label: 'Personal info & bio', done: Boolean(profile.bio && (profile.city || worker.city)) },
    { key: 'photo', label: 'Profile photo uploaded', done: Boolean(profile.profile_photo_path) },
    { key: 'skills', label: 'At least one skill added', done: skills.length > 0 },
    { key: 'education', label: 'Education details added', done: education.length > 0 },
    { key: 'experience', label: 'Work experience added', done: experience.length > 0 },
    { key: 'govId', label: 'Government ID uploaded', done: documents.some((d) => d.document_type === 'gov_id') },
    {
      key: 'resume',
      label: 'Resume uploaded',
      done: Boolean(profile.resume_path) || documents.some((d) => d.document_type === 'resume'),
    },
    {
      key: 'rates',
      label: 'Expected wage rate set',
      done: Boolean(profile.hourly_rate_min || profile.daily_rate_min),
    },
  ];

  const completedSteps = checklist.filter((item) => item.done).length;
  const profileCompletion = Math.round((completedSteps / checklist.length) * 100);
  const ratingMap = await getRatingSummaryMap('worker', [worker.id]).catch(() => new Map());
  const ratingSummary = ratingMap.get(Number(worker.id)) || {
    totalReviews: 0,
    avgStarRating: 0,
    avgReturnRating: 0,
    returnPercent: 0,
  };

  return {
    worker,
    profile,
    availability,
    skills,
    skillsLimit: MAX_WORKER_SKILLS,
    skillsRemaining: Math.max(0, MAX_WORKER_SKILLS - skills.length),
    skillVideos,
    payoutMethod,
    wallet,
    ratingSummary,
    education,
    experience,
    documents,
    checklist,
    profileCompletion,
  };
}

// GET /api/worker/overview
router.get('/overview', async (req, res, next) => {
  try {
    const data = await loadFullWorkerData(req.user.id);
    if (!data) {
      return res.status(404).json({ ok: false, error: 'Worker profile not found.' });
    }

    const [[appStatsRows], [payoutStatsRows]] = await Promise.all([
      pool.query(
        `SELECT
           SUM(CASE WHEN status IN ('applied', 'shortlisted', 'negotiating', 'accepted') THEN 1 ELSE 0 END) AS activeApps,
           SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS acceptedApps
         FROM gig_applications
         WHERE worker_id = ?`,
        [data.worker.id]
      ),
      pool.query(
        `SELECT
           SUM(CASE WHEN status = 'paid' THEN net_amount ELSE 0 END) AS totalEarnings,
           SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS completedPayouts
         FROM worker_payouts
         WHERE worker_id = ?`,
        [data.worker.id]
      ),
    ]);
    const appStats = appStatsRows[0] || {};
    const payoutStats = payoutStatsRows[0] || {};

    return res.json({
      ok: true,
      portal: 'worker',
      userId: req.user.id,
      summary: {
        activeApplications: Number(appStats.activeApps || 0),
        completedGigs: Number(payoutStats.completedPayouts || 0),
        totalEarnings: Number(payoutStats.totalEarnings || 0),
        walletBalance: Number(data.wallet?.available_balance || 0),
        payoutStatus: data.payoutMethod?.payout_status || 'not_configured',
        profileCompletion: data.profileCompletion,
        skillsCount: data.skills.length,
        skillsLimit: MAX_WORKER_SKILLS,
        skillVideosCount: data.skillVideos.length,
        documentsCount: data.documents.length,
        kycStatus: data.worker.kyc_status,
        availabilityStatus: data.worker.availability_status,
      },
      checklist: data.checklist,
      worker: data.worker,
      profile: data.profile,
      wallet: data.wallet,
      payoutMethod: data.payoutMethod,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/worker/profile
router.get('/profile', async (req, res, next) => {
  try {
    const data = await loadFullWorkerData(req.user.id);
    if (!data) {
      return res.status(404).json({ ok: false, error: 'Worker profile not found.' });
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

// PUT /api/worker/profile
router.put('/profile', async (req, res, next) => {
  const {
    fullName,
    phone,
    primarySkill,
    bio,
    dateOfBirth,
    gender,
    address,
    city,
    state,
    pincode,
    hourlyRateMin,
    dailyRateMin,
    userMode,
    preferredWorkMode,
  } = req.body || {};

  try {
    const worker = await getWorkerContext(req.user.id);
    if (!worker) {
      return res.status(404).json({ ok: false, error: 'Worker profile not found.' });
    }

    if (phone !== undefined) {
      await pool.query('UPDATE users SET phone = ? WHERE id = ?', [String(phone).trim() || null, req.user.id]);
    }

    await pool.query(
      `UPDATE workers
       SET full_name = COALESCE(?, full_name),
           primary_skill = COALESCE(?, primary_skill),
           city = COALESCE(?, city)
       WHERE id = ?`,
      [
        fullName ? String(fullName).trim() : null,
        primarySkill !== undefined ? String(primarySkill).trim() || null : null,
        city !== undefined ? String(city).trim() || null : null,
        worker.id,
      ]
    );

    const validGender = ['male', 'female', 'other', 'prefer_not_to_say'].includes(gender) ? gender : null;

    await pool.query(
      `UPDATE worker_profiles
       SET bio = ?,
           date_of_birth = ?,
           gender = ?,
           address = ?,
           city = ?,
           state = ?,
           pincode = ?,
           hourly_rate_min = ?,
           daily_rate_min = ?
       WHERE worker_id = ?`,
      [
        bio ? String(bio).trim() : null,
        dateOfBirth || null,
        validGender,
        address ? String(address).trim() : null,
        city ? String(city).trim() : null,
        state ? String(state).trim() : null,
        pincode ? String(pincode).trim() : null,
        hourlyRateMin ? Number(hourlyRateMin) : null,
        dailyRateMin ? Number(dailyRateMin) : null,
        worker.id,
      ]
    );

    if (userMode !== undefined || preferredWorkMode !== undefined) {
      const nextUserMode = ['worker', 'student', 'freelancer'].includes(userMode) ? userMode : null;
      const nextWorkPref = ['physical', 'online', 'both'].includes(preferredWorkMode) ? preferredWorkMode : null;
      await pool.query(
        `UPDATE worker_profiles
         SET user_mode = COALESCE(?, user_mode),
             preferred_work_mode = COALESCE(?, preferred_work_mode)
         WHERE worker_id = ?`,
        [nextUserMode, nextWorkPref, worker.id]
      );
    }

    const updated = await loadFullWorkerData(req.user.id);
    return res.json({
      ok: true,
      message: 'Personal profile updated successfully.',
      ...updated,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/worker/upload/photo
router.post('/upload/photo', runUpload(uploadPhoto), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please select an image file.' });
    }
    const worker = await getWorkerContext(req.user.id);
    const fileUrl = `/uploads/${req.file.filename}`;

    await pool.query('UPDATE worker_profiles SET profile_photo_path = ? WHERE worker_id = ?', [fileUrl, worker.id]);

    return res.status(201).json({
      ok: true,
      message: 'Profile photo updated.',
      profilePhotoPath: fileUrl,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/worker/upload/gov-id
router.post('/upload/gov-id', runUpload(uploadDocument('document')), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please select a Government ID file.' });
    }
    const { documentName, documentNumber } = req.body || {};
    if (!documentName) {
      return res.status(400).json({ ok: false, error: 'Document name/type is required.' });
    }

    const worker = await getWorkerContext(req.user.id);
    const fileUrl = `/uploads/${req.file.filename}`;
    const masked = maskDocumentNumber(documentNumber);

    const [result] = await pool.query(
      `INSERT INTO worker_documents (worker_id, document_type, document_name, document_number_masked, file_path, mime_type, file_size, status)
       VALUES (?, 'gov_id', ?, ?, ?, ?, ?, 'pending')`,
      [worker.id, String(documentName).trim(), masked, fileUrl, req.file.mimetype, req.file.size]
    );

    await pool.query(
      "UPDATE workers SET kyc_status = CASE WHEN kyc_status = 'approved' THEN 'approved' ELSE 'pending' END WHERE id = ?",
      [worker.id]
    );

    await recordKycSubmission({
      userId: req.user.id,
      subjectType: 'worker',
      documentType: 'gov_id',
      documentName: String(documentName).trim(),
      documentNumberMasked: masked,
      filePath: fileUrl,
      isResubmission: worker.kyc_status === 'rejected',
    });

    return res.status(201).json({
      ok: true,
      message: 'Government ID uploaded and queued for KYC review.',
      document: {
        id: result.insertId,
        document_type: 'gov_id',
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

// POST /api/worker/aadhaar/ai-verify (Aadhaar-only AI OCR & anti-fraud verification — auto-approves clean matches)
router.post('/aadhaar/ai-verify', runUpload(uploadDocument('aadhaarCard')), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please upload your Aadhaar card photo or PDF.' });
    }
    const { fullName, aadhaarNumber, phone, ocrExtractedText } = req.body || {};
    const worker = await getWorkerContext(req.user.id);
    if (!worker) {
      return res.status(404).json({ ok: false, error: 'Worker profile not found.' });
    }

    const aiResult = await verifyAadhaarWithAi({
      pool,
      user: req.user,
      worker,
      filePath: req.file.path,
      originalName: req.file.originalname,
      submittedName: fullName || worker.full_name,
      submittedAadhaar: aadhaarNumber,
      submittedPhone: phone || req.user.phone,
      clientOcrText: ocrExtractedText || '',
    });

    if (!aiResult.ok) {
      fs.unlink(req.file.path, () => {});
      if (aiResult.fraudFlag) {
        await pool.query(
          'UPDATE kyc_submissions SET fraud_flag = 1, fraud_reason = ? WHERE user_id = ?',
          [aiResult.error.slice(0, 250), req.user.id]
        ).catch(() => {});
      }
      return res.status(aiResult.status || 400).json({
        ok: false,
        fraudAlert: Boolean(aiResult.fraudFlag),
        error: aiResult.error,
      });
    }

    const fileUrl = `/uploads/${req.file.filename}`;
    const docStatus = aiResult.autoApproved ? 'approved' : 'pending';
    const docName = 'Aadhaar Card (AI KYC)';

    const [docIns] = await pool.query(
      `INSERT INTO worker_documents (worker_id, document_type, document_name, document_number_masked, file_path, mime_type, file_size, status)
       VALUES (?, 'gov_id', ?, ?, ?, ?, ?, ?)`,
      [worker.id, docName, aiResult.maskedAadhaar, fileUrl, req.file.mimetype, req.file.size, docStatus]
    );

    await pool.query(
      `UPDATE workers
       SET aadhaar_hash = ?,
           aadhaar_last4 = ?,
           kyc_status = ?,
           ai_kyc_confidence = ?,
           ai_kyc_notes = ?,
           ocr_matched_fields = ?
       WHERE id = ?`,
      [
        aiResult.aadhaarHash,
        aiResult.aadhaarLast4,
        aiResult.kycStatus,
        aiResult.confidence,
        aiResult.notes.slice(0, 250),
        aiResult.matchedFields.join(',').slice(0, 115),
        worker.id,
      ]
    );

    if (aiResult.autoApproved) {
      await pool.query('UPDATE users SET is_verified = 1, phone = COALESCE(phone, ?) WHERE id = ?', [
        aiResult.normalizedPhone,
        req.user.id,
      ]);
    } else if (!req.user.phone && aiResult.normalizedPhone) {
      await pool.query('UPDATE users SET phone = ? WHERE id = ?', [aiResult.normalizedPhone, req.user.id]);
    }

    const recorded = await recordKycSubmission({
      userId: req.user.id,
      subjectType: 'worker',
      documentType: 'aadhaar',
      documentName: docName,
      documentNumberMasked: aiResult.maskedAadhaar,
      filePath: fileUrl,
      isResubmission: worker.kyc_status === 'rejected',
    });

    await pool.query(
      `UPDATE kyc_submissions
       SET status = ?, ai_confidence = ?, ocr_summary = ?, fraud_flag = 0, reviewed_at = ?
       WHERE id = ?`,
      [aiResult.kycStatus, aiResult.confidence, aiResult.notes.slice(0, 250), aiResult.autoApproved ? new Date() : null, recorded.submissionId]
    );

    if (aiResult.autoApproved && recorded?.submissionId) {
      await pool.query("UPDATE kyc_documents SET status = 'approved' WHERE submission_id = ?", [recorded.submissionId]);
    }

    await createNotification(pool, {
      userId: req.user.id,
      role: 'worker',
      notifType: aiResult.autoApproved ? 'aadhaar_ai_approved' : 'aadhaar_pending_review',
      title: aiResult.autoApproved
        ? `Aadhaar AI Verified (${aiResult.confidence}% Match)`
        : 'Aadhaar Uploaded for Verification',
      message: aiResult.notes,
      actionTab: 'profile',
    }).catch(() => {});

    return res.status(201).json({
      ok: true,
      autoApproved: aiResult.autoApproved,
      kycStatus: aiResult.kycStatus,
      confidence: aiResult.confidence,
      matchedFields: aiResult.matchedFields,
      maskedAadhaar: aiResult.maskedAadhaar,
      ocrSource: aiResult.ocrSource,
      notes: aiResult.notes,
      document: {
        id: docIns.insertId,
        document_name: docName,
        document_number_masked: aiResult.maskedAadhaar,
        file_path: fileUrl,
        status: docStatus,
      },
      message: aiResult.autoApproved
        ? `Aadhaar verified automatically by AI (${aiResult.confidence}% confidence)! You are Verified for WorkBridge.`
        : `Aadhaar received (${aiResult.confidence}% confidence). Flagged for Admin verification: ${aiResult.mismatchReasons.join(' ')}`,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/worker/upload/resume
router.post('/upload/resume', runUpload(uploadDocument('resume')), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please select a resume file.' });
    }
    const worker = await getWorkerContext(req.user.id);
    const fileUrl = `/uploads/${req.file.filename}`;
    const docName = req.file.originalname ? String(req.file.originalname).slice(0, 140) : 'Worker Resume';

    await pool.query('UPDATE worker_profiles SET resume_path = ? WHERE worker_id = ?', [fileUrl, worker.id]);

    const [result] = await pool.query(
      `INSERT INTO worker_documents (worker_id, document_type, document_name, document_number_masked, file_path, mime_type, file_size, status)
       VALUES (?, 'resume', ?, NULL, ?, ?, ?, 'approved')`,
      [worker.id, docName, fileUrl, req.file.mimetype, req.file.size]
    );

    return res.status(201).json({
      ok: true,
      message: 'Resume uploaded successfully.',
      resumePath: fileUrl,
      documentId: result.insertId,
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/worker/documents/:id
router.delete('/documents/:id', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    const docId = Number(req.params.id);
    const [result] = await pool.query('DELETE FROM worker_documents WHERE id = ? AND worker_id = ?', [docId, worker.id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ ok: false, error: 'Document not found.' });
    }
    return res.json({ ok: true, message: 'Document removed.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/worker/skills & DELETE /api/worker/skills/:id (Strict Max 3 Skills Limit)
router.post('/skills', async (req, res, next) => {
  const { skillName, proficiencyLevel = 'intermediate', yearsExperience = 0 } = req.body || {};
  const cleanName = String(skillName || '').trim();
  if (!cleanName) {
    return res.status(400).json({ ok: false, error: 'Skill name is required.' });
  }
  const level = ['beginner', 'intermediate', 'expert'].includes(proficiencyLevel) ? proficiencyLevel : 'intermediate';

  try {
    const worker = await getWorkerContext(req.user.id);
    const [existingSkills] = await pool.query('SELECT * FROM worker_skills WHERE worker_id = ? ORDER BY id DESC', [
      worker.id,
    ]);

    if (existingSkills.some((s) => String(s.skill_name || '').trim().toLowerCase() === cleanName.toLowerCase())) {
      return res.status(409).json({ ok: false, error: `"${cleanName}" is already in your skills list.` });
    }

    if (existingSkills.length >= MAX_WORKER_SKILLS) {
      return res.status(400).json({
        ok: false,
        error: `Maximum ${MAX_WORKER_SKILLS} skills allowed per profile so opportunities stay fair for everyone. Remove one skill to add a new one.`,
        skillsLimit: MAX_WORKER_SKILLS,
        currentCount: existingSkills.length,
      });
    }

    const [result] = await pool.query(
      'INSERT INTO worker_skills (worker_id, skill_name, proficiency_level, years_experience) VALUES (?, ?, ?, ?)',
      [worker.id, cleanName, level, Number(yearsExperience) || 0]
    );
    return res.status(201).json({
      ok: true,
      message: `Skill added (${existingSkills.length + 1}/${MAX_WORKER_SKILLS} used).`,
      skillsCount: existingSkills.length + 1,
      skillsLimit: MAX_WORKER_SKILLS,
      skill: {
        id: result.insertId,
        skill_name: cleanName,
        proficiency_level: level,
        years_experience: Number(yearsExperience) || 0,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/skills/:id', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    const [result] = await pool.query('DELETE FROM worker_skills WHERE id = ? AND worker_id = ?', [
      Number(req.params.id),
      worker.id,
    ]);
    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: 'Skill not found.' });
    return res.json({ ok: true, message: 'Skill deleted.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/worker/education & DELETE /api/worker/education/:id
router.post('/education', async (req, res, next) => {
  const { institution, qualification, fieldOfStudy, startYear, endYear } = req.body || {};
  if (!institution || !qualification) {
    return res.status(400).json({ ok: false, error: 'Institution and qualification are required.' });
  }

  try {
    const worker = await getWorkerContext(req.user.id);
    const [result] = await pool.query(
      `INSERT INTO worker_education (worker_id, institution, qualification, field_of_study, start_year, end_year)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        worker.id,
        String(institution).trim(),
        String(qualification).trim(),
        fieldOfStudy ? String(fieldOfStudy).trim() : null,
        startYear ? Number(startYear) : null,
        endYear ? Number(endYear) : null,
      ]
    );
    return res.status(201).json({
      ok: true,
      message: 'Education record added.',
      education: {
        id: result.insertId,
        institution: String(institution).trim(),
        qualification: String(qualification).trim(),
        field_of_study: fieldOfStudy ? String(fieldOfStudy).trim() : null,
        start_year: startYear ? Number(startYear) : null,
        end_year: endYear ? Number(endYear) : null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/education/:id', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    const [result] = await pool.query('DELETE FROM worker_education WHERE id = ? AND worker_id = ?', [
      Number(req.params.id),
      worker.id,
    ]);
    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: 'Education record not found.' });
    return res.json({ ok: true, message: 'Education record deleted.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/worker/experience & DELETE /api/worker/experience/:id
router.post('/experience', async (req, res, next) => {
  const { jobTitle, companyName, startDate, endDate, isCurrent, description } = req.body || {};
  if (!jobTitle || !companyName) {
    return res.status(400).json({ ok: false, error: 'Job title and company name are required.' });
  }

  try {
    const worker = await getWorkerContext(req.user.id);
    const currentFlag = isCurrent ? 1 : 0;
    const [result] = await pool.query(
      `INSERT INTO worker_experience (worker_id, job_title, company_name, start_date, end_date, is_current, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        worker.id,
        String(jobTitle).trim(),
        String(companyName).trim(),
        startDate || null,
        currentFlag ? null : endDate || null,
        currentFlag,
        description ? String(description).trim() : null,
      ]
    );
    return res.status(201).json({
      ok: true,
      message: 'Experience record added.',
      experience: {
        id: result.insertId,
        job_title: String(jobTitle).trim(),
        company_name: String(companyName).trim(),
        start_date: startDate || null,
        end_date: currentFlag ? null : endDate || null,
        is_current: currentFlag,
        description: description ? String(description).trim() : null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/experience/:id', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    const [result] = await pool.query('DELETE FROM worker_experience WHERE id = ? AND worker_id = ?', [
      Number(req.params.id),
      worker.id,
    ]);
    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: 'Experience record not found.' });
    return res.json({ ok: true, message: 'Experience record deleted.' });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/worker/availability
router.put('/availability', async (req, res, next) => {
  const { isAvailable, preferredShift = 'flexible', daysAvailable = 'Mon,Tue,Wed,Thu,Fri,Sat', notes } = req.body || {};
  const availableFlag = isAvailable === false || isAvailable === 0 || isAvailable === '0' ? 0 : 1;
  const shift = ['morning', 'afternoon', 'night', 'flexible'].includes(preferredShift) ? preferredShift : 'flexible';

  try {
    const worker = await getWorkerContext(req.user.id);
    await pool.query(
      `UPDATE worker_availability
       SET is_available = ?, preferred_shift = ?, days_available = ?, notes = ?
       WHERE worker_id = ?`,
      [availableFlag, shift, String(daysAvailable || '').trim() || 'Flexible', notes ? String(notes).trim() : null, worker.id]
    );

    const statusText = availableFlag ? 'available' : 'offline';
    await pool.query('UPDATE workers SET availability_status = ? WHERE id = ?', [statusText, worker.id]);

    return res.json({
      ok: true,
      message: `Availability updated to "${statusText}".`,
      availability: {
        is_available: availableFlag,
        preferred_shift: shift,
        days_available: String(daysAvailable || '').trim() || 'Flexible',
        notes: notes ? String(notes).trim() : null,
        availability_status: statusText,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/worker/jobs/history
router.get('/jobs/history', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    if (!worker) {
      return res.status(404).json({ ok: false, error: 'Worker profile not found.' });
    }

    const [jobs] = await pool.query(
      `SELECT ga.id, ga.gig_id, ga.status, ga.expected_wage AS wage, ga.applied_at AS date,
              g.title, g.location_city, g.wage_type, e.company_name AS company
       FROM gig_applications ga
       INNER JOIN gigs g ON g.id = ga.gig_id
       INNER JOIN employers e ON e.id = g.employer_id
       WHERE ga.worker_id = ?
       ORDER BY ga.applied_at DESC, ga.id DESC`,
      [worker.id]
    );

    const activeCount = jobs.filter((j) => ['applied', 'shortlisted', 'negotiating', 'accepted'].includes(j.status)).length;
    return res.json({
      ok: true,
      jobs,
      summary: {
        totalApplied: jobs.length,
        activeCount,
        completedCount: 0,
      },
      note: jobs.length ? 'Live applications and gig history.' : 'No gig applications yet — visit Find Gigs to apply.',
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/worker/earnings
router.get('/earnings', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    if (!worker) {
      return res.status(404).json({ ok: false, error: 'Worker profile not found.' });
    }
    const [payouts] = await pool.query(
      `SELECT wp.*, p.payment_reference, p.status AS payment_status, g.title AS gig_title, e.company_name
       FROM worker_payouts wp
       INNER JOIN payments p ON p.id = wp.payment_id
       INNER JOIN gigs g ON g.id = p.gig_id
       INNER JOIN employers e ON e.id = p.employer_id
       WHERE wp.worker_id = ?
       ORDER BY wp.created_at DESC, wp.id DESC`,
      [worker.id]
    );

    const totalEarnings = payouts
      .filter((p) => p.status === 'paid')
      .reduce((acc, p) => acc + Number(p.net_amount), 0);
    const pendingPayouts = payouts
      .filter((p) => ['pending', 'eligible', 'processing'].includes(p.status))
      .reduce((acc, p) => acc + Number(p.net_amount), 0);
    const completedPayouts = payouts.filter((p) => p.status === 'paid').length;

    return res.json({
      ok: true,
      currency: 'INR',
      summary: {
        totalEarnings: Math.round(totalEarnings * 100) / 100,
        pendingPayouts: Math.round(pendingPayouts * 100) / 100,
        completedPayouts,
      },
      payouts,
      note: payouts.length
        ? 'Showing live escrow payouts and commissions.'
        : 'Earnings and payout records populate once an employer initiates escrow payment.',
    });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// Phase 15: 30-60s Skill Video Showcase + Keyword Extraction
// ==========================================

// GET /api/worker/skill-videos
router.get('/skill-videos', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });
    const [rows] = await pool.query('SELECT * FROM worker_skill_videos WHERE worker_id = ? ORDER BY id DESC', [
      worker.id,
    ]);
    const videos = rows.map((v) => ({
      ...v,
      extracted_keywords: parseJsonArraySafe(v.extracted_keywords_json),
      assigned_skills: parseJsonArraySafe(v.assigned_skills_json),
    }));
    return res.json({ ok: true, videos, skillsLimit: MAX_WORKER_SKILLS });
  } catch (err) {
    return next(err);
  }
});

// POST /api/worker/skill-video (30s-60s video upload/recording + auto keyword extraction & max-3 skill assignment)
router.post('/skill-video', runUpload(uploadSkillVideo), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please record or select a 30–60 second skill video.' });
    }
    const {
      title,
      description = '',
      spokenTranscript = '',
      durationSeconds,
      coreCategory = '',
      autoAssignSkills = 'true',
    } = req.body || {};

    const duration = Math.round(Number(durationSeconds));
    if (!Number.isFinite(duration) || duration < MIN_SKILL_VIDEO_SECONDS || duration > MAX_SKILL_VIDEO_SECONDS) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({
        ok: false,
        error: 'Skill video must be between 30 seconds and 60 seconds (1 minute) long.',
      });
    }

    const cleanTitle = String(title || '').trim() || 'My Skill Showcase';
    const worker = await getWorkerContext(req.user.id);
    const fileUrl = `/uploads/${req.file.filename}`;

    const extracted = extractSkillKeywords({
      title: cleanTitle,
      description: String(description || ''),
      transcript: String(spokenTranscript || ''),
      filename: req.file.originalname || '',
      hintCategory: coreCategory,
    });

    const [existingSkills] = await pool.query('SELECT * FROM worker_skills WHERE worker_id = ? ORDER BY id DESC', [
      worker.id,
    ]);
    const existingSet = new Set(existingSkills.map((s) => String(s.skill_name || '').trim().toLowerCase()));
    const shouldAssign = autoAssignSkills !== 'false' && autoAssignSkills !== false;

    const assignedSkills = [];
    const skippedDueToLimit = [];
    let currentCount = existingSkills.length;

    if (shouldAssign) {
      for (const candidateSkill of extracted.suggestedSkills) {
        if (existingSet.has(candidateSkill.toLowerCase())) continue;
        if (currentCount >= MAX_WORKER_SKILLS) {
          skippedDueToLimit.push(candidateSkill);
          continue;
        }
        await pool.query(
          'INSERT INTO worker_skills (worker_id, skill_name, proficiency_level, years_experience) VALUES (?, ?, ?, ?)',
          [worker.id, candidateSkill, 'intermediate', 1]
        );
        existingSet.add(candidateSkill.toLowerCase());
        assignedSkills.push(candidateSkill);
        currentCount += 1;
      }
    }

    if (!worker.primary_skill && extracted.suggestedSkills[0]) {
      await pool.query('UPDATE workers SET primary_skill = ? WHERE id = ?', [
        extracted.suggestedSkills[0],
        worker.id,
      ]);
    }

    const [ins] = await pool.query(
      `INSERT INTO worker_skill_videos (worker_id, title, description, spoken_transcript, video_path, mime_type, file_size, duration_seconds, core_category, extracted_keywords_json, assigned_skills_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        worker.id,
        cleanTitle.slice(0, 160),
        description ? String(description).trim() : null,
        spokenTranscript ? String(spokenTranscript).trim() : null,
        fileUrl,
        req.file.mimetype,
        req.file.size,
        duration,
        extracted.coreCategory,
        JSON.stringify(extracted.keywords),
        JSON.stringify(assignedSkills),
      ]
    );

    return res.status(201).json({
      ok: true,
      message:
        assignedSkills.length > 0
          ? `Skill video uploaded (${duration}s)! Extracted ${extracted.keywords.length} keywords and pinned: ${assignedSkills.join(', ')}.`
          : `Skill video uploaded (${duration}s) with ${extracted.keywords.length} searchable keywords.`,
      video: {
        id: ins.insertId,
        worker_id: worker.id,
        title: cleanTitle.slice(0, 160),
        description: description ? String(description).trim() : null,
        video_path: fileUrl,
        duration_seconds: duration,
        core_category: extracted.coreCategory,
        extracted_keywords: extracted.keywords,
        assigned_skills: assignedSkills,
      },
      extractedKeywords: extracted.keywords,
      assignedSkills,
      skippedDueToLimit,
      skillsCount: currentCount,
      skillsLimit: MAX_WORKER_SKILLS,
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/worker/skill-video/:id
router.delete('/skill-video/:id', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    const [result] = await pool.query('DELETE FROM worker_skill_videos WHERE id = ? AND worker_id = ?', [
      Number(req.params.id),
      worker.id,
    ]);
    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: 'Skill video not found.' });
    return res.json({ ok: true, message: 'Skill video removed.' });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// Phase 18: Worker Payout Method Setup & Status Visibility
// ==========================================

// GET /api/worker/payout-method
router.get('/payout-method', async (req, res, next) => {
  try {
    const worker = await getWorkerContext(req.user.id);
    const [[methodRows], [walletRows]] = await Promise.all([
      pool.query('SELECT * FROM worker_payout_methods WHERE worker_id = ? LIMIT 1', [worker.id]),
      pool.query('SELECT * FROM worker_wallets WHERE worker_id = ? LIMIT 1', [worker.id]),
    ]);
    return res.json({
      ok: true,
      payoutMethod: methodRows[0] || { method_type: 'upi', payout_status: 'not_configured' },
      wallet: walletRows[0] || { available_balance: 0, total_earned: 0, total_withdrawn: 0, currency: 'INR' },
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/worker/payout-method
router.put('/payout-method', async (req, res, next) => {
  const { methodType = 'upi', upiId, accountHolderName, bankName, accountNumber, ifscCode } = req.body || {};
  const cleanMethod = methodType === 'bank_account' ? 'bank_account' : 'upi';

  try {
    const worker = await getWorkerContext(req.user.id);
    let maskedAcc = null;
    let cleanUpi = null;

    if (cleanMethod === 'upi') {
      cleanUpi = String(upiId || '').trim();
      if (!cleanUpi || !cleanUpi.includes('@')) {
        return res.status(400).json({ ok: false, error: 'Please enter a valid UPI ID (example: name@upi).' });
      }
    } else {
      const cleanAcc = String(accountNumber || '').trim();
      const cleanIfsc = String(ifscCode || '').trim().toUpperCase();
      if (!accountHolderName || !bankName || cleanAcc.length < 6 || cleanIfsc.length < 8) {
        return res.status(400).json({
          ok: false,
          error: 'Account holder name, bank name, valid account number, and IFSC code are required.',
        });
      }
      maskedAcc = maskDocumentNumber(cleanAcc);
    }

    await pool.query(
      `UPDATE worker_payout_methods
       SET method_type = ?, upi_id = ?, account_holder_name = ?, bank_name = ?, account_number_masked = ?, ifsc_code = ?, payout_status = 'ready'
       WHERE worker_id = ?`,
      [
        cleanMethod,
        cleanMethod === 'upi' ? cleanUpi : null,
        accountHolderName ? String(accountHolderName).trim() : worker.full_name,
        cleanMethod === 'bank_account' ? String(bankName).trim() : null,
        maskedAcc,
        cleanMethod === 'bank_account' ? String(ifscCode).trim().toUpperCase() : null,
        worker.id,
      ]
    );

    const [rows] = await pool.query('SELECT * FROM worker_payout_methods WHERE worker_id = ? LIMIT 1', [worker.id]);
    return res.json({
      ok: true,
      message:
        cleanMethod === 'upi'
          ? `UPI payout method saved (${cleanUpi}). Ready for automatic QR shift payouts!`
          : `Bank account (${maskedAcc}) saved. Ready for automatic QR shift payouts!`,
      payoutMethod: rows[0],
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
