const express = require('express');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');

const router = express.Router();

async function writeAuditLog(executor, { adminUserId = null, actorRole = 'admin', actionType, targetType, targetId = null, details }) {
  try {
    await executor.query(
      'INSERT INTO audit_logs (admin_user_id, actor_role, action_type, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)',
      [adminUserId, actorRole, actionType, targetType, targetId, String(details || '').slice(0, 255)]
    );
  } catch (_) {}
}

// GET /api/admin/overview (Full Phase 12 overview stats, backward-compatible with Phase 2–5 fields)
router.get('/overview', requireRole('admin'), async (req, res, next) => {
  try {
    const [
      [workerCountRows],
      [activeWorkerRows],
      [employerCountRows],
      [kycCountsRows],
      [escrowRows],
      [commRows],
      [shiftCommRows],
      [gigStatsRows],
      [disputeRows],
      [chatReportRows],
    ] = await Promise.all([
      pool.query('SELECT COUNT(*) AS count FROM workers'),
      pool.query("SELECT COUNT(*) AS activeWorkerCount FROM users WHERE role = 'worker' AND status = 'active'"),
      pool.query('SELECT COUNT(*) AS count FROM employers'),
      pool.query(
        `SELECT
           SUM(CASE WHEN status IN ('pending', 'under_review') THEN 1 ELSE 0 END) AS pendingCount,
           SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approvedCount,
           SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejectedCount
         FROM kyc_submissions`
      ),
      pool.query("SELECT COALESCE(SUM(gross_amount), 0) AS totalEscrowHeld FROM payments WHERE status IN ('locked', 'release_pending')"),
      pool.query('SELECT COALESCE(SUM(commission_amount), 0) AS paymentCommissions FROM commissions'),
      pool.query("SELECT COALESCE(SUM(commission_amount), 0) AS shiftCommissions FROM shift_payments WHERE status = 'released'"),
      pool.query(
        `SELECT
           SUM(CASE WHEN status IN ('open', 'in_progress') THEN 1 ELSE 0 END) AS activeGigs,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completedGigs,
           COUNT(*) AS totalGigs
         FROM gigs`
      ),
      pool.query("SELECT COUNT(*) AS openDisputes FROM disputes WHERE status IN ('open', 'investigating')"),
      pool.query("SELECT COUNT(*) AS openChatReports FROM message_reports WHERE status = 'open'"),
    ]);

    const kycStats = kycCountsRows[0] || {};
    const gigStats = gigStatsRows[0] || {};
    const totalCommissions =
      Math.round((Number(commRows[0]?.paymentCommissions || 0) + Number(shiftCommRows[0]?.shiftCommissions || 0)) * 100) / 100;

    let employersPreview = [];
    try {
      const enrichedEmps = await loadEnrichedEmployers();
      employersPreview = enrichedEmps.slice(0, 6);
    } catch (_) {}

    return res.json({
      ok: true,
      portal: 'admin',
      userId: req.user.id,
      summary: {
        totalWorkers: Number(workerCountRows[0]?.count || 0),
        activeWorkers: Number(activeWorkerRows[0]?.activeWorkerCount || 0),
        totalEmployers: Number(employerCountRows[0]?.count || 0),
        totalEscrowHeld: Number(escrowRows[0]?.totalEscrowHeld || 0),
        commissionFees: totalCommissions,
        activeGigs: Number(gigStats.activeGigs || 0),
        completedGigs: Number(gigStats.completedGigs || 0),
        totalGigs: Number(gigStats.totalGigs || 0),
        pendingKycRequests: Number(kycStats.pendingCount || 0),
        approvedKycRequests: Number(kycStats.approvedCount || 0),
        rejectedKycRequests: Number(kycStats.rejectedCount || 0),
        openDisputes: Number(disputeRows[0]?.openDisputes || 0),
        openChatReports: Number(chatReportRows[0]?.openChatReports || 0),
      },
      employersPreview,
    });
  } catch (err) {
    return next(err);
  }
});

// ================= WORKER MANAGEMENT =================

// GET /api/admin/workers
router.get('/workers', requireRole('admin'), async (req, res, next) => {
  try {
    const [workers] = await pool.query(
      'SELECT w.*, u.email, u.phone, u.status AS account_status, u.is_verified, wp.city AS profile_city, wp.bio, wp.resume_path FROM workers w JOIN users u ON u.id = w.user_id LEFT JOIN worker_profiles wp ON wp.worker_id = w.id ORDER BY w.id DESC'
    );
    return res.json({ ok: true, workers });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/admin/workers/:workerId (Edit worker info)
router.put('/workers/:workerId', requireRole('admin'), async (req, res, next) => {
  const workerId = Number(req.params.workerId);
  const { fullName, primarySkill, city, availabilityStatus, phone } = req.body || {};

  try {
    const [rows] = await pool.query('SELECT id AS adm_worker_id, user_id, full_name FROM workers WHERE id = ? LIMIT 1', [
      workerId,
    ]);
    const worker = rows[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker not found.' });

    if (availabilityStatus && !['available', 'busy', 'inactive'].includes(availabilityStatus)) {
      return res.status(400).json({ ok: false, error: 'Invalid availabilityStatus.' });
    }

    await pool.query(
      'UPDATE workers SET city = COALESCE(?, city), primary_skill = COALESCE(?, primary_skill), full_name = COALESCE(?, full_name), availability_status = COALESCE(?, availability_status) WHERE id = ?',
      [city || null, primarySkill || null, fullName || null, availabilityStatus || null, workerId]
    );

    if (phone) {
      await pool.query('UPDATE users SET phone = ? WHERE id = ?', [String(phone).trim(), worker.user_id]);
    }

    await writeAuditLog(pool, {
      adminUserId: req.user.id,
      actionType: 'worker_updated',
      targetType: 'worker',
      targetId: workerId,
      details: `Edited worker profile for ${fullName || worker.full_name}`,
    });

    return res.json({ ok: true, message: 'Worker information updated by Operations Admin.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/workers/:workerId/verify-documents
router.post('/workers/:workerId/verify-documents', requireRole('admin'), async (req, res, next) => {
  const workerId = Number(req.params.workerId);
  const { notes = 'Documents verified directly by Operations Admin' } = req.body || {};

  try {
    const [rows] = await pool.query('SELECT id AS adm_worker_id, user_id, full_name FROM workers WHERE id = ? LIMIT 1', [
      workerId,
    ]);
    const worker = rows[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker not found.' });

    await pool.query("UPDATE workers SET city = city, kyc_status = 'approved' WHERE id = ?", [workerId]);
    await pool.query("UPDATE worker_documents SET status = 'approved' WHERE worker_id = ?", [workerId]);
    await pool.query("UPDATE kyc_submissions SET reviewed_by_admin_id = ?, reviewed_at = NOW(), status = 'approved' WHERE user_id = ? AND subject_type = 'worker'", [
      req.user.id,
      worker.user_id,
    ]);

    await writeAuditLog(pool, {
      adminUserId: req.user.id,
      actionType: 'worker_docs_verified',
      targetType: 'worker',
      targetId: workerId,
      details: `Verified documents for worker ${worker.full_name}: ${notes}`,
    });

    return res.json({ ok: true, message: `Worker documents verified and KYC approved for ${worker.full_name}.`, kycStatus: 'approved' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/workers/:workerId/status (Suspend or reactivate worker account)
router.post('/workers/:workerId/status', requireRole('admin'), async (req, res, next) => {
  const workerId = Number(req.params.workerId);
  const { status } = req.body || {};

  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'status must be active or suspended.' });
  }

  try {
    const [rows] = await pool.query('SELECT id AS adm_worker_id, user_id, full_name FROM workers WHERE id = ? LIMIT 1', [
      workerId,
    ]);
    const worker = rows[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker not found.' });

    await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, worker.user_id]);
    if (status === 'suspended') {
      await pool.query('UPDATE user_sessions SET revoked_at = NOW() WHERE revoked_at IS NULL AND user_id = ?', [
        worker.user_id,
      ]);
    }

    await writeAuditLog(pool, {
      adminUserId: req.user.id,
      actionType: status === 'suspended' ? 'worker_suspended' : 'worker_activated',
      targetType: 'worker',
      targetId: workerId,
      details: `Set worker account ${worker.full_name} status to ${status}`,
    });

    return res.json({ ok: true, message: `Worker account ${status === 'suspended' ? 'suspended' : 'reactivated'}.`, status });
  } catch (err) {
    return next(err);
  }
});

// ================= EMPLOYER MANAGEMENT (Phase 17 Upgraded Visibility) =================

async function loadEnrichedEmployers() {
  const [employers] = await pool.query(
    'SELECT e.*, u.email, u.phone, u.status AS account_status, ep.business_type, ep.registration_number, ep.tax_id, ep.city AS profile_city, ev.status AS ev_status, ev.notes AS verification_notes FROM employers e JOIN users u ON u.id = e.user_id LEFT JOIN employer_profiles ep ON ep.employer_id = e.id LEFT JOIN employer_verification ev ON ev.employer_id = e.id ORDER BY e.id DESC'
  );
  if (!employers.length) return [];

  const [[allGigs], [allTokens], [allAttendance], [allPayments]] = await Promise.all([
    pool.query('SELECT g.*, e.company_name, c.name AS category_name FROM gigs g JOIN employers e ON e.id = g.employer_id LEFT JOIN gig_categories c ON c.id = g.category_id ORDER BY g.id DESC'),
    pool.query('SELECT qt.*, g.title AS gig_title FROM qr_tokens qt JOIN gigs g ON g.id = qt.gig_id ORDER BY qt.id DESC'),
    pool.query('SELECT id, employer_id, gig_id, worker_id, status, punch_in_at FROM attendance WHERE status = \'checked_in\''),
    pool.query('SELECT p.*, g.title AS gig_title, e.company_name, w.full_name AS worker_name FROM payments p JOIN gigs g ON g.id = p.gig_id JOIN employers e ON e.id = p.employer_id JOIN workers w ON w.id = p.worker_id ORDER BY p.id DESC'),
  ]);

  const now = Date.now();
  return employers.map((emp) => {
    const empGigs = (allGigs || []).filter((g) => g.employer_id === emp.id);
    const activeGigs = empGigs.filter((g) => ['open', 'in_progress'].includes(g.status));
    const instantGigs = empGigs.filter((g) => Number(g.is_instant) === 1 && g.status === 'open');
    const empTokens = (allTokens || []).filter((t) => t.employer_id === emp.id);
    const activeTokens = empTokens.filter(
      (t) => !t.used_at && Number(t.is_revoked) === 0 && new Date(t.expires_at).getTime() > now
    );
    const checkedIn = (allAttendance || []).filter((a) => a.employer_id === emp.id);
    const empPayments = (allPayments || []).filter((p) => p.employer_id === emp.id);
    const escrowLocked = empPayments
      .filter((p) => ['locked', 'release_pending'].includes(p.status))
      .reduce((sum, p) => sum + Number(p.gross_amount || 0), 0);
    const escrowReleased = empPayments
      .filter((p) => p.status === 'released')
      .reduce((sum, p) => sum + Number(p.gross_amount || 0), 0);

    return {
      ...emp,
      employer_full_name: emp.contact_name,
      business_name: emp.company_name,
      active_gigs_count: activeGigs.length,
      instant_gigs_count: instantGigs.length,
      total_gigs_count: empGigs.length,
      active_qr_count: activeTokens.length,
      total_qr_count: empTokens.length,
      checked_in_workers_count: checkedIn.length,
      escrow_locked_amount: Math.round(escrowLocked * 100) / 100,
      escrow_released_amount: Math.round(escrowReleased * 100) / 100,
      total_payments_count: empPayments.length,
      qr_status: activeTokens.length > 0 ? 'QR Active' : escrowLocked > 0 ? 'Escrow Funded' : 'Idle',
      recent_gigs: empGigs.slice(0, 3),
      recent_payments: empPayments.slice(0, 3),
    };
  });
}

// GET /api/admin/employers
router.get('/employers', requireRole('admin'), async (req, res, next) => {
  try {
    const employers = await loadEnrichedEmployers();
    return res.json({ ok: true, employers });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/employers/:employerId/details (Detailed Employer Inspection: contact, business, gigs, QR, active workers & escrow history)
router.get('/employers/:employerId/details', requireRole('admin'), async (req, res, next) => {
  const employerId = Number(req.params.employerId);
  try {
    const all = await loadEnrichedEmployers();
    const employer = all.find((e) => e.id === employerId);
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer not found.' });

    const [[docs], [gigs], [tokens], [attendance], [payments]] = await Promise.all([
      pool.query('SELECT * FROM employer_documents WHERE employer_id = ? ORDER BY id DESC', [employerId]),
      pool.query('SELECT g.*, c.name AS category_name FROM gigs g LEFT JOIN gig_categories c ON c.id = g.category_id WHERE g.employer_id = ? ORDER BY g.id DESC', [employerId]),
      pool.query('SELECT qt.*, g.title AS gig_title FROM qr_tokens qt JOIN gigs g ON g.id = qt.gig_id WHERE qt.employer_id = ? ORDER BY qt.id DESC LIMIT 20', [employerId]),
      pool.query('SELECT a.*, g.title AS gig_title, w.full_name AS worker_name, w.primary_skill FROM attendance a JOIN gigs g ON g.id = a.gig_id JOIN workers w ON w.id = a.worker_id WHERE a.employer_id = ? ORDER BY a.id DESC LIMIT 20', [employerId]),
      pool.query('SELECT p.*, g.title AS gig_title, w.full_name AS worker_name FROM payments p JOIN gigs g ON g.id = p.gig_id JOIN workers w ON w.id = p.worker_id WHERE p.employer_id = ? ORDER BY p.id DESC', [employerId]),
    ]);

    return res.json({
      ok: true,
      employer,
      documents: docs,
      gigs,
      qrTokens: tokens,
      attendance,
      payments,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/employers/:employerId/verify
router.post('/employers/:employerId/verify', requireRole('admin'), async (req, res, next) => {
  const employerId = Number(req.params.employerId);
  const { status, notes = null } = req.body || {};

  if (!['verified', 'rejected'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'status must be verified or rejected.' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT id AS adm_emp_id, user_id, company_name FROM employers WHERE id = ? LIMIT 1',
      [employerId]
    );
    const employer = rows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer not found.' });

    await pool.query('UPDATE employers SET city = city, verification_status = ? WHERE id = ?', [status, employerId]);
    await pool.query(
      'UPDATE employer_verification SET notes = COALESCE(?, notes), status = ?, verified_by = ?, verified_at = NOW() WHERE employer_id = ?',
      [notes, status, req.user.id, employerId]
    );

    await writeAuditLog(pool, {
      adminUserId: req.user.id,
      actionType: status === 'verified' ? 'employer_verified' : 'employer_rejected',
      targetType: 'employer',
      targetId: employerId,
      details: `Employer ${employer.company_name} marked ${status}${notes ? ` (${notes})` : ''}`,
    });

    return res.json({
      ok: true,
      message: `Business ${employer.company_name} marked ${status}.`,
      verificationStatus: status,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/employers/:employerId/status
router.post('/employers/:employerId/status', requireRole('admin'), async (req, res, next) => {
  const employerId = Number(req.params.employerId);
  const { status } = req.body || {};

  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'status must be active or suspended.' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT id AS adm_emp_id, user_id, company_name FROM employers WHERE id = ? LIMIT 1',
      [employerId]
    );
    const employer = rows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer not found.' });

    await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, employer.user_id]);
    if (status === 'suspended') {
      await pool.query('UPDATE user_sessions SET revoked_at = NOW() WHERE revoked_at IS NULL AND user_id = ?', [
        employer.user_id,
      ]);
    }

    await writeAuditLog(pool, {
      adminUserId: req.user.id,
      actionType: status === 'suspended' ? 'employer_suspended' : 'employer_activated',
      targetType: 'employer',
      targetId: employerId,
      details: `Set employer ${employer.company_name} account status to ${status}`,
    });

    return res.json({
      ok: true,
      message: `Employer account ${status === 'suspended' ? 'suspended' : 'reactivated'}.`,
      status,
    });
  } catch (err) {
    return next(err);
  }
});

// ================= GIG MANAGEMENT =================

// GET /api/admin/gigs
router.get('/gigs', requireRole('admin'), async (req, res, next) => {
  try {
    const [gigs] = await pool.query(
      'SELECT g.*, e.company_name, c.name AS category_name FROM gigs g JOIN employers e ON e.id = g.employer_id LEFT JOIN gig_categories c ON c.id = g.category_id ORDER BY g.id DESC'
    );
    return res.json({ ok: true, gigs });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/gigs/:gigId/moderate
router.post('/gigs/:gigId/moderate', requireRole('admin'), async (req, res, next) => {
  const gigId = Number(req.params.gigId);
  const { action, reason = null } = req.body || {};

  if (!['approve', 'reject', 'remove'].includes(action)) {
    return res.status(400).json({ ok: false, error: 'action must be approve, reject, or remove.' });
  }

  try {
    const [rows] = await pool.query('SELECT * FROM gigs WHERE id = ? LIMIT 1', [gigId]);
    const gig = rows[0];
    if (!gig) return res.status(404).json({ ok: false, error: 'Gig not found.' });

    let resultingStatus = gig.status;
    if (action === 'approve') {
      resultingStatus = 'open';
      await pool.query("UPDATE gigs SET status = 'open' WHERE id = ?", [gigId]);
    } else if (action === 'reject') {
      resultingStatus = 'rejected';
      await pool.query("UPDATE gigs SET status = 'rejected' WHERE id = ?", [gigId]);
    } else {
      resultingStatus = 'removed';
      await pool.query('DELETE FROM gigs WHERE id = ?', [gigId]);
    }

    await writeAuditLog(pool, {
      adminUserId: req.user.id,
      actionType: `gig_${action}`,
      targetType: 'gig',
      targetId: gigId,
      details: `Moderated gig "${gig.title}": ${action}${reason ? ` (${reason})` : ''}`,
    });

    return res.json({
      ok: true,
      message: `Gig "${gig.title}" ${action === 'remove' ? 'removed from listings' : `marked ${resultingStatus}`}.`,
      gigId,
      status: resultingStatus,
    });
  } catch (err) {
    return next(err);
  }
});

// ================= FINANCIAL MANAGEMENT =================

// GET /api/admin/financials
router.get('/financials', requireRole('admin'), async (req, res, next) => {
  try {
    const [[payments], [escrowTransactions], [commissions], [workerPayouts], [payoutRecords]] = await Promise.all([
      pool.query(
        'SELECT p.*, g.title AS gig_title, e.company_name, w.full_name AS worker_name FROM payments p JOIN gigs g ON g.id = p.gig_id JOIN employers e ON e.id = p.employer_id JOIN workers w ON w.id = p.worker_id ORDER BY p.id DESC'
      ),
      pool.query(
        'SELECT et.id, et.payment_id, et.action, et.amount, et.status, et.provider_ref, et.notes, et.created_at, p.payment_reference FROM escrow_transactions et JOIN payments p ON p.id = et.payment_id ORDER BY et.id DESC'
      ),
      pool.query(
        'SELECT cm.*, p.payment_reference, g.title AS gig_title FROM commissions cm JOIN payments p ON p.id = cm.payment_id JOIN gigs g ON g.id = p.gig_id ORDER BY cm.id DESC'
      ),
      pool.query(
        'SELECT wp.*, p.payment_reference, g.title AS gig_title, w.full_name AS worker_name FROM worker_payouts wp JOIN payments p ON p.id = wp.payment_id JOIN gigs g ON g.id = p.gig_id JOIN workers w ON w.id = wp.worker_id ORDER BY wp.id DESC'
      ),
      pool.query(
        'SELECT pr.*, g.title AS gig_title, w.full_name AS worker_name, e.company_name FROM payout_records pr JOIN shifts s ON s.id = pr.shift_id JOIN gigs g ON g.id = s.gig_id JOIN workers w ON w.id = pr.worker_id JOIN employers e ON e.id = pr.employer_id ORDER BY pr.id DESC'
      ),
    ]);

    const totalEscrowHeld = payments
      .filter((p) => ['locked', 'release_pending'].includes(p.status))
      .reduce((sum, p) => sum + Number(p.gross_amount || 0), 0);
    const totalReleased = payments
      .filter((p) => p.status === 'released')
      .reduce((sum, p) => sum + Number(p.gross_amount || 0), 0);
    const totalCommissions = commissions.reduce((sum, c) => sum + Number(c.commission_amount || 0), 0);
    const totalShiftPayouts = payoutRecords.reduce((sum, pr) => sum + Number(pr.net_amount || 0), 0);

    return res.json({
      ok: true,
      summary: {
        totalPaymentRecords: payments.length,
        totalEscrowHeld: Math.round(totalEscrowHeld * 100) / 100,
        totalReleased: Math.round(totalReleased * 100) / 100,
        totalCommissions: Math.round(totalCommissions * 100) / 100,
        totalShiftPayouts: Math.round(totalShiftPayouts * 100) / 100,
      },
      payments,
      escrowTransactions,
      commissions,
      workerPayouts,
      payoutRecords,
    });
  } catch (err) {
    return next(err);
  }
});

// ================= DISPUTE RESOLUTION =================

// POST /api/admin/disputes (Worker, Employer, or Admin files a dispute)
router.post('/disputes', requireRole('worker', 'employer', 'admin'), async (req, res, next) => {
  const { category = 'wage_dispute', subject, description, againstUserId = null, gigId = null, shiftId = null, paymentId = null } =
    req.body || {};

  if (!subject || !String(subject).trim() || !description || !String(description).trim()) {
    return res.status(400).json({ ok: false, error: 'Dispute subject and description are required.' });
  }
  if (!['wage_dispute', 'attendance_dispute', 'safety_conduct', 'payment_hold', 'other'].includes(category)) {
    return res.status(400).json({ ok: false, error: 'Invalid dispute category.' });
  }

  try {
    const [ins] = await pool.query(
      'INSERT INTO disputes (raised_by_user_id, against_user_id, gig_id, shift_id, payment_id, category, subject, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [
        req.user.id,
        againstUserId ? Number(againstUserId) : null,
        gigId ? Number(gigId) : null,
        shiftId ? Number(shiftId) : null,
        paymentId ? Number(paymentId) : null,
        category,
        String(subject).trim().slice(0, 160),
        String(description).trim(),
      ]
    );

    await writeAuditLog(pool, {
      adminUserId: req.user.role === 'admin' ? req.user.id : null,
      actorRole: req.user.role,
      actionType: 'dispute_opened',
      targetType: 'dispute',
      targetId: ins.insertId,
      details: `Dispute opened (${category}): ${String(subject).trim()}`,
    });

    return res.status(201).json({
      ok: true,
      message: 'Dispute filed for Operations Admin review.',
      dispute: {
        id: ins.insertId,
        category,
        subject: String(subject).trim(),
        status: 'open',
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/disputes
router.get('/disputes', requireRole('admin'), async (req, res, next) => {
  const { status } = req.query || {};
  try {
    const params = [];
    let where = '';
    if (status) {
      where = 'WHERE d.status = ?';
      params.push(status);
    }
    const [disputes] = await pool.query(
      `SELECT d.*, u1.email AS raised_by_email, u1.role AS raised_by_role, u2.email AS against_email, g.title AS gig_title FROM disputes d JOIN users u1 ON u1.id = d.raised_by_user_id LEFT JOIN users u2 ON u2.id = d.against_user_id LEFT JOIN gigs g ON g.id = d.gig_id ${where} ORDER BY d.id DESC`,
      params
    );
    return res.json({ ok: true, disputes });
  } catch (err) {
    return next(err);
  }
});

// POST /api/admin/disputes/:disputeId/resolve
router.post('/disputes/:disputeId/resolve', requireRole('admin'), async (req, res, next) => {
  const disputeId = Number(req.params.disputeId);
  const { status = 'resolved', resolutionNotes = null } = req.body || {};

  if (!['investigating', 'resolved', 'dismissed'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'status must be investigating, resolved, or dismissed.' });
  }

  try {
    const [rows] = await pool.query('SELECT * FROM disputes WHERE id = ? LIMIT 1', [disputeId]);
    const dispute = rows[0];
    if (!dispute) return res.status(404).json({ ok: false, error: 'Dispute not found.' });

    await pool.query(
      'UPDATE disputes SET status = ?, resolution_notes = COALESCE(?, resolution_notes), resolved_by_admin_id = ?, resolved_at = NOW() WHERE id = ?',
      [status, resolutionNotes, req.user.id, disputeId]
    );

    await writeAuditLog(pool, {
      adminUserId: req.user.id,
      actionType: `dispute_${status}`,
      targetType: 'dispute',
      targetId: disputeId,
      details: `Dispute #${disputeId} (${dispute.subject}) marked ${status}`,
    });

    return res.json({
      ok: true,
      message: `Dispute #${disputeId} marked ${status}.`,
      disputeId,
      status,
    });
  } catch (err) {
    return next(err);
  }
});

// ================= ANALYTICS, REPORTS, SETTINGS & AUDIT LOGS =================

// GET /api/admin/analytics
router.get('/analytics', requireRole('admin'), async (req, res, next) => {
  try {
    const [[appsRows], [negRows], [shiftRows], [dispStatsRows], [payStatsRows]] = await Promise.all([
      pool.query(
        "SELECT COUNT(*) AS totalApps, SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS acceptedApps FROM gig_applications"
      ),
      pool.query('SELECT COUNT(*) AS totalNegs FROM negotiations'),
      pool.query(
        "SELECT COUNT(*) AS totalShifts, SUM(CASE WHEN status IN ('completed', 'confirmed') THEN 1 ELSE 0 END) AS finishedShifts, COALESCE(SUM(overtime_hours), 0) AS totalOvertimeHours FROM shifts"
      ),
      pool.query(
        "SELECT COUNT(*) AS totalDisputes, SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolvedDisputes FROM disputes"
      ),
      pool.query('SELECT COALESCE(SUM(gross_amount), 0) AS totalVolume FROM payments'),
    ]);

    return res.json({
      ok: true,
      analytics: {
        totalApplications: Number(appsRows[0]?.totalApps || 0),
        acceptedApplications: Number(appsRows[0]?.acceptedApps || 0),
        totalNegotiations: Number(negRows[0]?.totalNegs || 0),
        totalShifts: Number(shiftRows[0]?.totalShifts || 0),
        finishedShifts: Number(shiftRows[0]?.finishedShifts || 0),
        totalOvertimeHours: Number(shiftRows[0]?.totalOvertimeHours || 0),
        totalDisputes: Number(dispStatsRows[0]?.totalDisputes || 0),
        resolvedDisputes: Number(dispStatsRows[0]?.resolvedDisputes || 0),
        totalPaymentVolume: Number(payStatsRows[0]?.totalVolume || 0),
        generatedAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/settings
router.get('/settings', requireRole('admin'), async (req, res, next) => {
  try {
    const [settings] = await pool.query('SELECT * FROM admin_settings ORDER BY id ASC');
    return res.json({ ok: true, settings });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/admin/settings
router.put('/settings', requireRole('admin'), async (req, res, next) => {
  const { commissionRatePercent, overtimeMultiplier, qrTokenTtlMinutes, platformSupportEmail } = req.body || {};

  try {
    const updates = [];
    if (commissionRatePercent !== undefined && commissionRatePercent !== '') {
      const rate = Number(commissionRatePercent);
      if (!Number.isFinite(rate) || rate < 0 || rate > 50) {
        return res.status(400).json({ ok: false, error: 'commissionRatePercent must be between 0 and 50.' });
      }
      updates.push(['commission_rate_percent', String(rate)]);
    }
    if (overtimeMultiplier !== undefined && overtimeMultiplier !== '') {
      const mult = Number(overtimeMultiplier);
      if (!Number.isFinite(mult) || mult < 1 || mult > 5) {
        return res.status(400).json({ ok: false, error: 'overtimeMultiplier must be between 1 and 5.' });
      }
      updates.push(['overtime_multiplier', String(mult)]);
    }
    if (qrTokenTtlMinutes !== undefined && qrTokenTtlMinutes !== '') {
      const ttl = Number(qrTokenTtlMinutes);
      if (!Number.isFinite(ttl) || ttl < 1 || ttl > 1440) {
        return res.status(400).json({ ok: false, error: 'qrTokenTtlMinutes must be between 1 and 1440.' });
      }
      updates.push(['qr_token_ttl_minutes', String(ttl)]);
    }
    if (platformSupportEmail !== undefined && String(platformSupportEmail).trim()) {
      updates.push(['platform_support_email', String(platformSupportEmail).trim()]);
    }

    for (const [key, value] of updates) {
      await pool.query('UPDATE admin_settings SET setting_value = ?, updated_by_admin_id = ? WHERE setting_key = ?', [
        value,
        req.user.id,
        key,
      ]);
    }

    await writeAuditLog(pool, {
      adminUserId: req.user.id,
      actionType: 'admin_settings_updated',
      targetType: 'settings',
      details: `Updated settings: ${updates.map(([k, v]) => `${k}=${v}`).join(', ') || 'none'}`,
    });

    const [settings] = await pool.query('SELECT * FROM admin_settings ORDER BY id ASC');
    return res.json({ ok: true, message: 'Platform settings saved successfully.', settings });
  } catch (err) {
    return next(err);
  }
});

// GET /api/admin/audit-logs
router.get('/audit-logs', requireRole('admin'), async (req, res, next) => {
  try {
    const [logs] = await pool.query(
      'SELECT al.*, u.email AS admin_email FROM audit_logs al LEFT JOIN users u ON u.id = al.admin_user_id ORDER BY al.id DESC LIMIT 100'
    );
    return res.json({ ok: true, logs });
  } catch (err) {
    return next(err);
  }
});

module.exports = { router, writeAuditLog };
