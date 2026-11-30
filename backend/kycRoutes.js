const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');

const router = express.Router();

const uploadsDir = path.join(__dirname, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
    cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
  },
});

const DOC_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const uploadKycDoc = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!DOC_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Only PDF, DOC, DOCX, JPG, PNG, or WebP files are allowed for KYC.'));
    }
    return cb(null, true);
  },
}).single('document');

function runUpload(middleware) {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err) return res.status(400).json({ ok: false, error: err.message || 'File upload failed.' });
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

/**
 * Create/update a kyc_submissions row, insert kyc_documents row, log history,
 * and sync worker/employer status to pending.
 */
async function recordKycSubmission({
  userId,
  subjectType,
  documentType,
  documentName,
  documentNumberMasked,
  filePath,
  isResubmission = false,
}) {
  const [existingRows] = await pool.query(
    'SELECT id, status, resubmission_count FROM kyc_submissions WHERE user_id = ? LIMIT 1',
    [userId]
  );

  let submissionId;
  let action = 'submitted';

  if (existingRows.length) {
    const existing = existingRows[0];
    submissionId = existing.id;
    const resubmitting = isResubmission || existing.status === 'rejected';
    action = resubmitting ? 'resubmitted' : 'submitted';
    const nextResubCount = existing.resubmission_count + (resubmitting ? 1 : 0);

    await pool.query(
      `UPDATE kyc_submissions
       SET status = 'pending',
           rejection_reason = NULL,
           resubmission_count = ?,
           submitted_at = NOW(),
           reviewed_by = NULL,
           reviewed_at = NULL
       WHERE id = ?`,
      [nextResubCount, submissionId]
    );
  } else {
    const [subRes] = await pool.query(
      `INSERT INTO kyc_submissions (user_id, subject_type, status, resubmission_count)
       VALUES (?, ?, 'pending', 0)`,
      [userId, subjectType]
    );
    submissionId = subRes.insertId;
  }

  const [docRes] = await pool.query(
    `INSERT INTO kyc_documents (submission_id, user_id, document_type, document_name, document_number_masked, file_path, status)
     VALUES (?, ?, ?, ?, ?, ?, 'pending')`,
    [submissionId, userId, documentType, documentName, documentNumberMasked || null, filePath]
  );

  await pool.query(
    `INSERT INTO kyc_verification_logs (submission_id, actor_user_id, action, reason)
     VALUES (?, ?, ?, ?)`,
    [
      submissionId,
      userId,
      action,
      action === 'resubmitted' ? `Resubmitted ${documentName}` : `Submitted ${documentName}`,
    ]
  );

  if (subjectType === 'worker') {
    await pool.query("UPDATE workers SET kyc_status = 'pending' WHERE user_id = ?", [userId]);
  } else {
    await pool.query("UPDATE employers SET verification_status = 'pending' WHERE user_id = ?", [userId]);
    const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [userId]);
    if (empRows[0]) {
      await pool.query(
        "UPDATE employer_verification SET status = 'pending', submitted_at = NOW(), notes = NULL WHERE employer_id = ?",
        [empRows[0].id]
      );
    }
  }

  return {
    submissionId,
    documentId: docRes.insertId,
    action,
    status: 'pending',
  };
}

async function syncSubjectVerificationStatus(submission, newStatus, adminUserId, reason = null) {
  if (submission.subject_type === 'worker') {
    const workerStatus = newStatus === 'approved' ? 'approved' : newStatus === 'rejected' ? 'rejected' : 'pending';
    await pool.query('UPDATE workers SET kyc_status = ? WHERE user_id = ?', [workerStatus, submission.user_id]);
  } else {
    const empStatus = newStatus === 'approved' ? 'verified' : newStatus === 'rejected' ? 'rejected' : 'pending';
    await pool.query('UPDATE employers SET verification_status = ? WHERE user_id = ?', [empStatus, submission.user_id]);
    const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [submission.user_id]);
    if (empRows[0]) {
      await pool.query(
        `UPDATE employer_verification
         SET status = ?, verified_by = ?, verified_at = NOW(), notes = ?
         WHERE employer_id = ?`,
        [empStatus, adminUserId, reason, empRows[0].id]
      );
    }
  }
}

// GET /api/kyc/status (Worker or Employer)
router.get('/status', requireRole('worker', 'employer'), async (req, res, next) => {
  try {
    const [subRows] = await pool.query('SELECT * FROM kyc_submissions WHERE user_id = ? LIMIT 1', [req.user.id]);
    const submission = subRows[0] || null;
    if (!submission) {
      return res.json({
        ok: true,
        submission: null,
        documents: [],
        logs: [],
      });
    }

    const [[documents], [logs]] = await Promise.all([
      pool.query('SELECT * FROM kyc_documents WHERE submission_id = ? ORDER BY id DESC', [submission.id]),
      pool.query('SELECT * FROM kyc_verification_logs WHERE submission_id = ? ORDER BY id DESC', [submission.id]),
    ]);

    return res.json({
      ok: true,
      submission,
      documents,
      logs,
    });
  } catch (err) {
    return next(err);
  }
});

async function handleKycUpload(isResubmission, req, res, next) {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please select a KYC document file.' });
    }
    const { documentType, documentName, documentNumber } = req.body || {};
    if (!documentName) {
      return res.status(400).json({ ok: false, error: 'Document name is required.' });
    }

    const subjectType = req.user.role === 'worker' ? 'worker' : 'employer';
    const docType =
      documentType || (subjectType === 'worker' ? 'gov_id' : 'business_registration');
    const fileUrl = `/uploads/${req.file.filename}`;
    const masked = maskDocumentNumber(documentNumber);

    if (subjectType === 'worker') {
      const [workers] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
      if (workers[0]) {
        await pool.query(
          `INSERT INTO worker_documents (worker_id, document_type, document_name, document_number_masked, file_path, mime_type, file_size, status)
           VALUES (?, 'gov_id', ?, ?, ?, ?, ?, 'pending')`,
          [workers[0].id, String(documentName).trim(), masked, fileUrl, req.file.mimetype, req.file.size]
        );
      }
    } else {
      const [employers] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
      if (employers[0]) {
        const validEmpType = ['business_registration', 'tax_certificate', 'address_proof', 'authorization_letter'].includes(
          docType
        )
          ? docType
          : 'business_registration';
        await pool.query(
          `INSERT INTO employer_documents (employer_id, document_type, document_name, document_number_masked, file_path, mime_type, file_size, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
          [employers[0].id, validEmpType, String(documentName).trim(), masked, fileUrl, req.file.mimetype, req.file.size]
        );
      }
    }

    const recorded = await recordKycSubmission({
      userId: req.user.id,
      subjectType,
      documentType: docType,
      documentName: String(documentName).trim(),
      documentNumberMasked: masked,
      filePath: fileUrl,
      isResubmission,
    });

    return res.status(201).json({
      ok: true,
      message: isResubmission
        ? 'KYC document resubmitted for admin review.'
        : 'KYC document submitted for admin review.',
      kyc: recorded,
      filePath: fileUrl,
    });
  } catch (err) {
    return next(err);
  }
}

router.post(
  '/submit',
  requireRole('worker', 'employer'),
  runUpload(uploadKycDoc),
  (req, res, next) => handleKycUpload(false, req, res, next)
);

router.post(
  '/resubmit',
  requireRole('worker', 'employer'),
  runUpload(uploadKycDoc),
  (req, res, next) => handleKycUpload(true, req, res, next)
);

// GET /api/kyc/admin/requests
router.get('/admin/requests', requireRole('admin'), async (req, res, next) => {
  try {
    const { subjectType, status } = req.query || {};
    const conditions = [];
    const params = [];

    if (subjectType && ['worker', 'employer'].includes(subjectType)) {
      conditions.push('ks.subject_type = ?');
      params.push(subjectType);
    }
    if (status && ['pending', 'under_review', 'approved', 'rejected'].includes(status)) {
      conditions.push('ks.status = ?');
      params.push(status);
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [submissions] = await pool.query(
      `SELECT ks.*, u.email, u.phone,
              w.full_name AS worker_name, w.city AS worker_city, w.aadhaar_last4, w.ai_kyc_confidence, w.ai_kyc_notes, w.ocr_matched_fields,
              e.company_name AS employer_company, e.contact_name AS employer_contact, e.city AS employer_city
       FROM kyc_submissions ks
       INNER JOIN users u ON u.id = ks.user_id
       LEFT JOIN workers w ON w.user_id = ks.user_id
       LEFT JOIN employers e ON e.user_id = ks.user_id
       ${whereSql}
       ORDER BY ks.submitted_at DESC, ks.id DESC`,
      params
    );

    if (!submissions.length) {
      return res.json({ ok: true, requests: [] });
    }

    const subIds = submissions.map((s) => s.id);
    const placeholders = subIds.map(() => '?').join(', ');
    const [[docs], [logs]] = await Promise.all([
      pool.query(`SELECT * FROM kyc_documents WHERE submission_id IN (${placeholders}) ORDER BY id DESC`, subIds),
      pool.query(`SELECT * FROM kyc_verification_logs WHERE submission_id IN (${placeholders}) ORDER BY id DESC`, subIds),
    ]);

    const docsBySub = new Map();
    docs.forEach((d) => {
      if (!docsBySub.has(d.submission_id)) docsBySub.set(d.submission_id, []);
      docsBySub.get(d.submission_id).push(d);
    });

    const logsBySub = new Map();
    logs.forEach((l) => {
      if (!logsBySub.has(l.submission_id)) logsBySub.set(l.submission_id, []);
      logsBySub.get(l.submission_id).push(l);
    });

    const requests = submissions.map((s) => ({
      ...s,
      subject_name: s.subject_type === 'worker' ? s.worker_name : s.employer_company,
      city: s.subject_type === 'worker' ? s.worker_city : s.employer_city,
      documents: docsBySub.get(s.id) || [],
      logs: logsBySub.get(s.id) || [],
    }));

    return res.json({ ok: true, requests });
  } catch (err) {
    return next(err);
  }
});

// POST /api/kyc/admin/requests/:submissionId/approve
router.post('/admin/requests/:submissionId/approve', requireRole('admin'), async (req, res, next) => {
  const submissionId = Number(req.params.submissionId);
  const { notes } = req.body || {};

  try {
    const [rows] = await pool.query('SELECT * FROM kyc_submissions WHERE id = ? LIMIT 1', [submissionId]);
    const submission = rows[0];
    if (!submission) {
      return res.status(404).json({ ok: false, error: 'KYC submission not found.' });
    }

    await pool.query(
      `UPDATE kyc_submissions
       SET status = 'approved', rejection_reason = NULL, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [req.user.id, submissionId]
    );
    await pool.query(
      `UPDATE kyc_documents
       SET status = 'approved', rejection_reason = NULL, reviewed_by = ?, reviewed_at = NOW()
       WHERE submission_id = ? AND status != 'approved'`,
      [req.user.id, submissionId]
    );

    if (submission.subject_type === 'worker') {
      await pool.query(
        "UPDATE worker_documents wd INNER JOIN workers w ON w.id = wd.worker_id SET wd.status = 'approved' WHERE w.user_id = ? AND wd.document_type = 'gov_id'",
        [submission.user_id]
      );
    } else {
      await pool.query(
        "UPDATE employer_documents ed INNER JOIN employers e ON e.id = ed.employer_id SET ed.status = 'approved' WHERE e.user_id = ?",
        [submission.user_id]
      );
    }

    await syncSubjectVerificationStatus(submission, 'approved', req.user.id, notes ? String(notes).trim() : null);

    await pool.query(
      `INSERT INTO kyc_verification_logs (submission_id, actor_user_id, action, reason)
       VALUES (?, ?, 'approved', ?)`,
      [submissionId, req.user.id, notes ? String(notes).trim() : 'Approved by Operations Admin']
    );

    return res.json({
      ok: true,
      message: 'KYC submission approved.',
      submissionId,
      status: 'approved',
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/kyc/admin/requests/:submissionId/reject
router.post('/admin/requests/:submissionId/reject', requireRole('admin'), async (req, res, next) => {
  const submissionId = Number(req.params.submissionId);
  const { reason } = req.body || {};

  if (!reason || !String(reason).trim()) {
    return res.status(400).json({ ok: false, error: 'A rejection reason is required.' });
  }
  const cleanReason = String(reason).trim();

  try {
    const [rows] = await pool.query('SELECT * FROM kyc_submissions WHERE id = ? LIMIT 1', [submissionId]);
    const submission = rows[0];
    if (!submission) {
      return res.status(404).json({ ok: false, error: 'KYC submission not found.' });
    }

    await pool.query(
      `UPDATE kyc_submissions
       SET status = 'rejected', rejection_reason = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [cleanReason, req.user.id, submissionId]
    );
    await pool.query(
      `UPDATE kyc_documents
       SET status = 'rejected', rejection_reason = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE submission_id = ? AND status = 'pending'`,
      [cleanReason, req.user.id, submissionId]
    );

    if (submission.subject_type === 'worker') {
      await pool.query(
        "UPDATE worker_documents wd INNER JOIN workers w ON w.id = wd.worker_id SET wd.status = 'rejected' WHERE w.user_id = ? AND wd.document_type = 'gov_id' AND wd.status = 'pending'",
        [submission.user_id]
      );
    } else {
      await pool.query(
        "UPDATE employer_documents ed INNER JOIN employers e ON e.id = ed.employer_id SET ed.status = 'rejected' WHERE e.user_id = ? AND ed.status = 'pending'",
        [submission.user_id]
      );
    }

    await syncSubjectVerificationStatus(submission, 'rejected', req.user.id, cleanReason);

    await pool.query(
      `INSERT INTO kyc_verification_logs (submission_id, actor_user_id, action, reason)
       VALUES (?, ?, 'rejected', ?)`,
      [submissionId, req.user.id, cleanReason]
    );

    return res.json({
      ok: true,
      message: 'KYC submission rejected.',
      submissionId,
      status: 'rejected',
      rejectionReason: cleanReason,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/kyc/admin/documents/:docId/review
router.post('/admin/documents/:docId/review', requireRole('admin'), async (req, res, next) => {
  const docId = Number(req.params.docId);
  const { action, reason } = req.body || {};

  if (!['approve', 'reject'].includes(action)) {
    return res.status(400).json({ ok: false, error: 'Action must be "approve" or "reject".' });
  }
  if (action === 'reject' && (!reason || !String(reason).trim())) {
    return res.status(400).json({ ok: false, error: 'Rejection reason is required when rejecting a document.' });
  }

  try {
    const [docRows] = await pool.query('SELECT * FROM kyc_documents WHERE id = ? LIMIT 1', [docId]);
    const doc = docRows[0];
    if (!doc) {
      return res.status(404).json({ ok: false, error: 'KYC document not found.' });
    }

    const [subRows] = await pool.query('SELECT * FROM kyc_submissions WHERE id = ? LIMIT 1', [doc.submission_id]);
    const submission = subRows[0];
    const nextDocStatus = action === 'approve' ? 'approved' : 'rejected';
    const cleanReason = reason ? String(reason).trim() : null;

    await pool.query(
      `UPDATE kyc_documents
       SET status = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [nextDocStatus, action === 'reject' ? cleanReason : null, req.user.id, docId]
    );

    if (submission.subject_type === 'worker') {
      await pool.query('UPDATE worker_documents SET status = ? WHERE file_path = ?', [nextDocStatus, doc.file_path]);
    } else {
      await pool.query('UPDATE employer_documents SET status = ? WHERE file_path = ?', [nextDocStatus, doc.file_path]);
    }

    const [allDocs] = await pool.query('SELECT status FROM kyc_documents WHERE submission_id = ?', [submission.id]);
    let nextSubStatus = 'under_review';
    if (action === 'reject' || allDocs.some((d) => d.status === 'rejected')) {
      nextSubStatus = 'rejected';
    } else if (allDocs.length > 0 && allDocs.every((d) => d.status === 'approved')) {
      nextSubStatus = 'approved';
    }

    await pool.query(
      `UPDATE kyc_submissions
       SET status = ?, rejection_reason = ?, reviewed_by = ?, reviewed_at = NOW()
       WHERE id = ?`,
      [nextSubStatus, nextSubStatus === 'rejected' ? cleanReason : null, req.user.id, submission.id]
    );

    await syncSubjectVerificationStatus(submission, nextSubStatus, req.user.id, cleanReason);

    await pool.query(
      `INSERT INTO kyc_verification_logs (submission_id, actor_user_id, action, reason)
       VALUES (?, ?, ?, ?)`,
      [
        submission.id,
        req.user.id,
        action === 'approve' ? 'approved' : 'rejected',
        cleanReason || `Document "${doc.document_name}" approved`,
      ]
    );

    return res.json({
      ok: true,
      message: `Document ${nextDocStatus}.`,
      documentStatus: nextDocStatus,
      submissionStatus: nextSubStatus,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/kyc/admin/history
router.get('/admin/history', requireRole('admin'), async (req, res, next) => {
  try {
    const [logs] = await pool.query(
      `SELECT l.*, ks.subject_type, u.email AS subject_email,
              w.full_name AS worker_name, e.company_name AS employer_company
       FROM kyc_verification_logs l
       INNER JOIN kyc_submissions ks ON ks.id = l.submission_id
       INNER JOIN users u ON u.id = ks.user_id
       LEFT JOIN workers w ON w.user_id = ks.user_id
       LEFT JOIN employers e ON e.user_id = ks.user_id
       ORDER BY l.created_at DESC, l.id DESC
       LIMIT 100`
    );
    return res.json({ ok: true, logs });
  } catch (err) {
    return next(err);
  }
});

module.exports = {
  router,
  recordKycSubmission,
};
