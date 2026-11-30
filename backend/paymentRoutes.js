const crypto = require('node:crypto');
const express = require('express');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');
const { createNotification } = require('./notificationRoutes');

const router = express.Router();

const DEFAULT_COMMISSION_RATE = 10;

function getRazorpayConfig() {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  const isLive = Boolean(keyId && keySecret);
  return {
    isLive,
    keyId: isLive ? keyId : 'rzp_test_workbridge_sandbox',
    keySecret: isLive ? keySecret : process.env.RAZORPAY_TEST_SECRET || 'wb_rzp_sandbox_secret_2026',
  };
}

function computeRazorpaySignature(orderId, paymentId, secret) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

async function creditWorkerWallet(executor, workerId, netAmount) {
  const amt = Math.round(Number(netAmount || 0) * 100) / 100;
  await executor.query('INSERT IGNORE INTO worker_wallets (worker_id) VALUES (?)', [workerId]);
  if (amt > 0) {
    await executor.query(
      'UPDATE worker_wallets SET available_balance = available_balance + ?, total_earned = total_earned + ? WHERE worker_id = ?',
      [amt, amt, workerId]
    );
  }
}

function calculateSplit(grossAmount, ratePercent = DEFAULT_COMMISSION_RATE) {
  const gross = Math.round(Number(grossAmount) * 100) / 100;
  const commissionAmount = Math.round(gross * (Number(ratePercent) / 100) * 100) / 100;
  const netWorkerAmount = Math.round((gross - commissionAmount) * 100) / 100;
  return {
    gross,
    ratePercent: Number(ratePercent),
    commissionAmount,
    netWorkerAmount,
  };
}

function generatePaymentRef() {
  return `WB-PAY-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

async function getCommissionRate() {
  try {
    const [rows] = await pool.query(
      "SELECT setting_value FROM admin_settings WHERE setting_key = 'commission_rate_percent' LIMIT 1"
    );
    const val = Number(rows[0]?.setting_value);
    return Number.isFinite(val) && val >= 0 && val <= 50 ? val : DEFAULT_COMMISSION_RATE;
  } catch (_) {
    return DEFAULT_COMMISSION_RATE;
  }
}

// POST /api/payments/initiate (Employer initiates payment & records wage/commission split)
router.post('/initiate', requireRole('employer'), async (req, res, next) => {
  const { agreementId, gigId, workerId, grossAmount } = req.body || {};

  let conn;
  try {
    const [empRows] = await pool.query('SELECT id, company_name FROM employers WHERE user_id = ? LIMIT 1', [
      req.user.id,
    ]);
    const employer = empRows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    let resolvedGigId = gigId ? Number(gigId) : null;
    let resolvedWorkerId = workerId ? Number(workerId) : null;
    let resolvedAgreementId = agreementId ? Number(agreementId) : null;
    let amount = grossAmount ? Number(grossAmount) : 0;

    if (resolvedAgreementId) {
      const [agreeRows] = await pool.query(
        'SELECT * FROM gig_agreements WHERE id = ? AND employer_id = ? LIMIT 1',
        [resolvedAgreementId, employer.id]
      );
      const ag = agreeRows[0];
      if (!ag) return res.status(404).json({ ok: false, error: 'Wage agreement not found.' });
      resolvedGigId = ag.gig_id;
      resolvedWorkerId = ag.worker_id;
      if (!amount) amount = Number(ag.final_wage);
    }

    if (!resolvedGigId || !resolvedWorkerId) {
      return res.status(400).json({ ok: false, error: 'agreementId or (gigId and workerId) are required.' });
    }

    const [gigRows] = await pool.query('SELECT id, base_wage, title FROM gigs WHERE id = ? AND employer_id = ? LIMIT 1', [
      resolvedGigId,
      employer.id,
    ]);
    const gig = gigRows[0];
    if (!gig) return res.status(404).json({ ok: false, error: 'Gig not found for this employer.' });

    if (!amount) {
      const [agLookup] = await pool.query(
        'SELECT id, final_wage FROM gig_agreements WHERE gig_id = ? AND worker_id = ? LIMIT 1',
        [resolvedGigId, resolvedWorkerId]
      );
      if (agLookup[0]) {
        resolvedAgreementId = resolvedAgreementId || agLookup[0].id;
        amount = Number(agLookup[0].final_wage);
      } else {
        amount = Number(gig.base_wage);
      }
    }

    if (!(amount > 0)) {
      return res.status(400).json({ ok: false, error: 'Payment amount must be positive.' });
    }

    const [workerRows] = await pool.query('SELECT id, user_id, full_name FROM workers WHERE id = ? LIMIT 1', [
      resolvedWorkerId,
    ]);
    if (!workerRows[0]) return res.status(404).json({ ok: false, error: 'Worker not found.' });

    const ratePercent = await getCommissionRate();
    const split = calculateSplit(amount, ratePercent);
    const paymentRef = generatePaymentRef();

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [payRes] = await conn.query(
      `INSERT INTO payments (agreement_id, gig_id, employer_id, worker_id, gross_amount, commission_rate, commission_amount, net_worker_amount, currency, payment_reference, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, 'initiated')`,
      [
        resolvedAgreementId,
        resolvedGigId,
        employer.id,
        resolvedWorkerId,
        split.gross,
        split.ratePercent,
        split.commissionAmount,
        split.netWorkerAmount,
        paymentRef,
      ]
    );
    const paymentId = payRes.insertId;

    await conn.query(
      `INSERT INTO commissions (payment_id, rate_percent, commission_amount, net_worker_amount)
       VALUES (?, ?, ?, ?)`,
      [paymentId, split.ratePercent, split.commissionAmount, split.netWorkerAmount]
    );

    await conn.query(
      `INSERT INTO worker_payouts (worker_id, payment_id, gross_amount, commission_amount, net_amount, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [resolvedWorkerId, paymentId, split.gross, split.commissionAmount, split.netWorkerAmount]
    );

    await conn.query(
      `INSERT INTO escrow_transactions (payment_id, action, amount, status, provider_ref, notes)
       VALUES (?, 'initiate', ?, 'initiated', ?, ?)`,
      [paymentId, split.gross, paymentRef, `Initiated payment for "${gig.title}"`]
    );

    await conn.query(
      `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
       VALUES (?, ?, 'escrow_initiate', 'debit', ?, ?)`,
      [req.user.id, paymentId, split.gross, `Initiated escrow payment ${paymentRef} for ${gig.title}`]
    );

    await conn.commit();

    return res.status(201).json({
      ok: true,
      message: 'Payment initiated. Lock funds into escrow before shift start.',
      payment: {
        id: paymentId,
        payment_reference: paymentRef,
        gig_id: resolvedGigId,
        worker_id: resolvedWorkerId,
        gross_amount: split.gross,
        commission_rate: split.ratePercent,
        commission_amount: split.commissionAmount,
        net_worker_amount: split.netWorkerAmount,
        status: 'initiated',
      },
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/payments/:id/lock (Lock initiated payment into escrow)
router.post('/:id/lock', requireRole('employer'), async (req, res, next) => {
  const paymentId = Number(req.params.id);
  let conn;

  try {
    const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = empRows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [payRows] = await pool.query('SELECT * FROM payments WHERE id = ? AND employer_id = ? LIMIT 1', [
      paymentId,
      employer.id,
    ]);
    const payment = payRows[0];
    if (!payment) return res.status(404).json({ ok: false, error: 'Payment record not found.' });
    if (payment.status !== 'initiated') {
      return res.status(400).json({ ok: false, error: `Only initiated payments can be locked (current: ${payment.status}).` });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("UPDATE payments SET status = 'locked' WHERE id = ?", [paymentId]);
    await conn.query(
      `INSERT INTO escrow_transactions (payment_id, action, amount, status, provider_ref, notes)
       VALUES (?, 'lock', ?, 'locked', ?, 'Funds locked in WorkBridge escrow ledger')`,
      [paymentId, payment.gross_amount, `ESC-${payment.payment_reference}`]
    );
    await conn.query(
      `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
       VALUES (?, ?, 'escrow_lock', 'debit', ?, ?)`,
      [req.user.id, paymentId, payment.gross_amount, `Locked ₹${payment.gross_amount} in escrow (${payment.payment_reference})`]
    );

    await conn.commit();
    return res.json({
      ok: true,
      message: 'Payment locked in escrow.',
      paymentId,
      status: 'locked',
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/payments/:id/verify-completion (Employer verifies shift completion)
router.post('/:id/verify-completion', requireRole('employer'), async (req, res, next) => {
  const paymentId = Number(req.params.id);
  let conn;

  try {
    const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = empRows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [payRows] = await pool.query('SELECT * FROM payments WHERE id = ? AND employer_id = ? LIMIT 1', [
      paymentId,
      employer.id,
    ]);
    const payment = payRows[0];
    if (!payment) return res.status(404).json({ ok: false, error: 'Payment record not found.' });
    if (payment.status !== 'locked') {
      return res.status(400).json({ ok: false, error: `Payment must be locked in escrow before shift verification (current: ${payment.status}).` });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("UPDATE payments SET shift_verified = 1, status = 'release_pending' WHERE id = ?", [paymentId]);
    await conn.query("UPDATE worker_payouts SET status = 'eligible' WHERE payment_id = ?", [paymentId]);
    await conn.query(
      `INSERT INTO escrow_transactions (payment_id, action, amount, status, provider_ref, notes)
       VALUES (?, 'verify_shift', ?, 'release_pending', ?, 'Shift completion verified by employer')`,
      [paymentId, payment.gross_amount, payment.payment_reference]
    );

    await conn.commit();
    return res.json({
      ok: true,
      message: 'Shift completion verified. Payment is now eligible for release.',
      paymentId,
      status: 'release_pending',
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/payments/:id/release (Release verified escrow payment to worker)
router.post('/:id/release', requireRole('employer', 'admin'), async (req, res, next) => {
  const paymentId = Number(req.params.id);
  let conn;

  try {
    let querySql = 'SELECT * FROM payments WHERE id = ? LIMIT 1';
    let queryParams = [paymentId];

    if (req.user.role === 'employer') {
      const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
      if (!empRows[0]) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });
      querySql = 'SELECT * FROM payments WHERE id = ? AND employer_id = ? LIMIT 1';
      queryParams = [paymentId, empRows[0].id];
    }

    const [payRows] = await pool.query(querySql, queryParams);
    const payment = payRows[0];
    if (!payment) return res.status(404).json({ ok: false, error: 'Payment record not found.' });
    if (payment.status === 'released') {
      return res.status(400).json({ ok: false, error: 'Payment has already been released.' });
    }
    if (payment.status !== 'release_pending' && !payment.shift_verified) {
      return res.status(400).json({
        ok: false,
        error: 'Shift completion must be verified before releasing escrow funds.',
      });
    }

    const [workerRows] = await pool.query('SELECT user_id FROM workers WHERE id = ? LIMIT 1', [payment.worker_id]);
    const workerUserId = workerRows[0]?.user_id;
    const [empUserRows] = await pool.query('SELECT user_id FROM employers WHERE id = ? LIMIT 1', [payment.employer_id]);
    const employerUserId = empUserRows[0]?.user_id || req.user.id;

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("UPDATE payments SET status = 'released' WHERE id = ?", [paymentId]);
    await conn.query("UPDATE worker_payouts SET status = 'paid', released_at = NOW() WHERE payment_id = ?", [
      paymentId,
    ]);
    await conn.query(
      `INSERT INTO escrow_transactions (payment_id, action, amount, status, provider_ref, notes)
       VALUES (?, 'release', ?, 'released', ?, 'Escrow released to worker payout')`,
      [paymentId, payment.net_worker_amount, `REL-${payment.payment_reference}`]
    );

    await conn.query(
      `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
       VALUES (?, ?, 'escrow_release', 'debit', ?, ?)`,
      [employerUserId, paymentId, payment.gross_amount, `Released escrow payment ${payment.payment_reference}`]
    );

    if (workerUserId) {
      await conn.query(
        `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
         VALUES (?, ?, 'worker_payout', 'credit', ?, ?)`,
        [
          workerUserId,
          paymentId,
          payment.net_worker_amount,
          `Net payout received (₹${payment.gross_amount} gross − ₹${payment.commission_amount} commission)`,
        ]
      );
      await conn.query(
        `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
         VALUES (?, ?, 'commission_deduction', 'debit', ?, ?)`,
        [
          workerUserId,
          paymentId,
          payment.commission_amount,
          `Platform commission (${payment.commission_rate}%) for ${payment.payment_reference}`,
        ]
      );
    }

    if (payment.agreement_id) {
      await conn.query("UPDATE gig_agreements SET status = 'completed' WHERE id = ?", [payment.agreement_id]);
    }

    await creditWorkerWallet(conn, payment.worker_id, payment.net_worker_amount);

    await conn.commit();
    return res.json({
      ok: true,
      message: `Released ₹${payment.net_worker_amount} net payout to worker (₹${payment.commission_amount} platform commission).`,
      paymentId,
      status: 'released',
      netWorkerAmount: Number(payment.net_worker_amount),
      commissionAmount: Number(payment.commission_amount),
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/payments/employer/history
router.get('/employer/history', requireRole('employer'), async (req, res, next) => {
  try {
    const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = empRows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [[payments], [transactions], [escrowRows]] = await Promise.all([
      pool.query(
        `SELECT p.*, g.title AS gig_title, w.full_name AS worker_name
         FROM payments p
         INNER JOIN gigs g ON g.id = p.gig_id
         INNER JOIN workers w ON w.id = p.worker_id
         WHERE p.employer_id = ?
         ORDER BY p.initiated_at DESC, p.id DESC`,
        [employer.id]
      ),
      pool.query(
        `SELECT * FROM transaction_history WHERE user_id = ? ORDER BY created_at DESC, id DESC`,
        [req.user.id]
      ),
      pool.query(
        `SELECT et.*, p.payment_reference
         FROM escrow_transactions et
         INNER JOIN payments p ON p.id = et.payment_id
         WHERE p.employer_id = ?
         ORDER BY et.created_at DESC, et.id DESC`,
        [employer.id]
      ),
    ]);

    const escrowLocked = payments
      .filter((p) => ['locked', 'release_pending'].includes(p.status))
      .reduce((acc, p) => acc + Number(p.gross_amount), 0);
    const totalReleased = payments
      .filter((p) => p.status === 'released')
      .reduce((acc, p) => acc + Number(p.gross_amount), 0);

    return res.json({
      ok: true,
      summary: {
        escrowLocked: Math.round(escrowLocked * 100) / 100,
        totalReleased: Math.round(totalReleased * 100) / 100,
        totalPayments: payments.length,
      },
      payments,
      escrowTransactions: escrowRows,
      transactions,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/payments/worker/history
router.get('/worker/history', requireRole('worker'), async (req, res, next) => {
  try {
    const [workerRows] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const worker = workerRows[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const [[payouts], [transactions]] = await Promise.all([
      pool.query(
        `SELECT wp.*, p.payment_reference, p.status AS payment_status, p.shift_verified,
                g.title AS gig_title, e.company_name
         FROM worker_payouts wp
         INNER JOIN payments p ON p.id = wp.payment_id
         INNER JOIN gigs g ON g.id = p.gig_id
         INNER JOIN employers e ON e.id = p.employer_id
         WHERE wp.worker_id = ?
         ORDER BY wp.created_at DESC, wp.id DESC`,
        [worker.id]
      ),
      pool.query(
        `SELECT * FROM transaction_history WHERE user_id = ? ORDER BY created_at DESC, id DESC`,
        [req.user.id]
      ),
    ]);

    const totalEarnings = payouts
      .filter((p) => p.status === 'paid')
      .reduce((acc, p) => acc + Number(p.net_amount), 0);
    const pendingInEscrow = payouts
      .filter((p) => ['pending', 'eligible', 'processing'].includes(p.status))
      .reduce((acc, p) => acc + Number(p.net_amount), 0);
    const completedPayouts = payouts.filter((p) => p.status === 'paid').length;

    return res.json({
      ok: true,
      currency: 'INR',
      summary: {
        totalEarnings: Math.round(totalEarnings * 100) / 100,
        pendingPayouts: Math.round(pendingInEscrow * 100) / 100,
        completedPayouts,
      },
      payouts,
      transactions,
    });
  } catch (err) {
    return next(err);
  }
});

// ==========================================
// Phase 18: Razorpay Pre-Paid Escrow + QR Activation + Auto-Release + Worker Wallet
// ==========================================

async function releaseEscrowPaymentOnPunchOut(conn, { gigId, workerId, shiftSummary = null }) {
  const [payRows] = await conn.query(
    `SELECT * FROM payments
     WHERE gig_id = ? AND worker_id = ? AND status IN ('locked', 'release_pending') AND auto_release_on_punchout = 1
     ORDER BY id DESC LIMIT 1`,
    [gigId, workerId]
  );
  const payment = payRows[0];
  if (!payment) return { released: false };

  const [workerRows] = await conn.query('SELECT user_id FROM workers WHERE id = ? LIMIT 1', [workerId]);
  const workerUserId = workerRows[0]?.user_id;
  const [empUserRows] = await conn.query('SELECT user_id FROM employers WHERE id = ? LIMIT 1', [payment.employer_id]);
  const employerUserId = empUserRows[0]?.user_id;

  await conn.query("UPDATE payments SET shift_verified = 1, status = 'released' WHERE id = ?", [payment.id]);
  await conn.query("UPDATE worker_payouts SET status = 'paid', released_at = NOW() WHERE payment_id = ?", [
    payment.id,
  ]);
  await conn.query(
    `INSERT INTO escrow_transactions (payment_id, action, amount, status, provider_ref, notes)
     VALUES (?, 'verify_shift', ?, 'release_pending', ?, 'Auto-verified via worker QR punch-out')`,
    [payment.id, payment.gross_amount, payment.payment_reference]
  );
  await conn.query(
    `INSERT INTO escrow_transactions (payment_id, action, amount, status, provider_ref, notes)
     VALUES (?, 'release', ?, 'released', ?, 'Escrow automatically released to worker wallet upon QR punch-out')`,
    [payment.id, payment.net_worker_amount, payment.razorpay_payment_id || `REL-${payment.payment_reference}`]
  );

  if (employerUserId) {
    await conn.query(
      `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
       VALUES (?, ?, 'escrow_release', 'debit', ?, ?)`,
      [employerUserId, payment.id, payment.gross_amount, `Auto-released escrow ${payment.payment_reference} on QR punch-out`]
    );
  }
  if (workerUserId) {
    await conn.query(
      `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
       VALUES (?, ?, 'worker_payout', 'credit', ?, ?)`,
      [
        workerUserId,
        payment.id,
        payment.net_worker_amount,
        `Instant QR punch-out payout received (₹${payment.gross_amount} gross − ₹${payment.commission_amount} commission)`,
      ]
    );
    await conn.query(
      `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
       VALUES (?, ?, 'commission_deduction', 'debit', ?, ?)`,
      [
        workerUserId,
        payment.id,
        payment.commission_amount,
        `Platform commission (${payment.commission_rate}%) for ${payment.payment_reference}`,
      ]
    );
  }

  if (payment.agreement_id) {
    await conn.query("UPDATE gig_agreements SET status = 'completed' WHERE id = ?", [payment.agreement_id]);
  }

  await creditWorkerWallet(conn, workerId, payment.net_worker_amount);

  if (shiftSummary?.shiftId) {
    const [spRows] = await conn.query('SELECT * FROM shift_payments WHERE shift_id = ? LIMIT 1', [shiftSummary.shiftId]);
    const sp = spRows[0];
    if (sp && sp.status !== 'released') {
      await conn.query("UPDATE shift_payments SET release_eligible = 1, status = 'released' WHERE id = ?", [sp.id]);
      const payoutRef = `WB-SHPAY-${shiftSummary.shiftId}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      await conn.query(
        "INSERT INTO payout_records (shift_payment_id, shift_id, worker_id, employer_id, payout_reference, gross_amount, overtime_amount, commission_amount, net_amount, status, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', NOW())",
        [
          sp.id,
          shiftSummary.shiftId,
          workerId,
          payment.employer_id,
          payoutRef,
          payment.gross_amount,
          0,
          payment.commission_amount,
          payment.net_worker_amount,
        ]
      );
    }
  }

  const [walletRows] = await conn.query('SELECT available_balance FROM worker_wallets WHERE worker_id = ? LIMIT 1', [
    workerId,
  ]);
  return {
    released: true,
    paymentId: payment.id,
    paymentReference: payment.payment_reference,
    grossAmount: Number(payment.gross_amount),
    commissionAmount: Number(payment.commission_amount),
    netWorkerAmount: Number(payment.net_worker_amount),
    walletBalance: Number(walletRows[0]?.available_balance || payment.net_worker_amount),
  };
}

// POST /api/payments/razorpay/create-order (Employer starts pre-paid Razorpay escrow order)
router.post('/razorpay/create-order', requireRole('employer'), async (req, res, next) => {
  const { agreementId, gigId, workerId, grossAmount } = req.body || {};
  let conn;

  try {
    const [empRows] = await pool.query('SELECT id, company_name FROM employers WHERE user_id = ? LIMIT 1', [
      req.user.id,
    ]);
    const employer = empRows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    let resolvedGigId = gigId ? Number(gigId) : null;
    let resolvedWorkerId = workerId ? Number(workerId) : null;
    let resolvedAgreementId = agreementId ? Number(agreementId) : null;
    let amount = grossAmount ? Number(grossAmount) : 0;

    if (resolvedAgreementId) {
      const [agreeRows] = await pool.query(
        'SELECT * FROM gig_agreements WHERE id = ? AND employer_id = ? LIMIT 1',
        [resolvedAgreementId, employer.id]
      );
      const ag = agreeRows[0];
      if (!ag) return res.status(404).json({ ok: false, error: 'Wage agreement not found.' });
      resolvedGigId = ag.gig_id;
      resolvedWorkerId = ag.worker_id;
      if (!amount) amount = Number(ag.final_wage);
    }

    if (!resolvedGigId) {
      return res.status(400).json({ ok: false, error: 'Please select a gig or wage agreement.' });
    }

    const [gigRows] = await pool.query('SELECT id, base_wage, title FROM gigs WHERE id = ? AND employer_id = ? LIMIT 1', [
      resolvedGigId,
      employer.id,
    ]);
    const gig = gigRows[0];
    if (!gig) return res.status(404).json({ ok: false, error: 'Gig not found for this employer.' });

    if (!resolvedWorkerId) {
      const [hiredApps] = await pool.query(
        "SELECT worker_id FROM gig_applications WHERE gig_id = ? AND status IN ('accepted', 'shortlisted', 'applied') ORDER BY FIELD(status, 'accepted', 'shortlisted', 'applied'), id DESC LIMIT 1",
        [resolvedGigId]
      );
      resolvedWorkerId = hiredApps[0]?.worker_id || null;
    }

    if (!resolvedWorkerId) {
      return res.status(400).json({
        ok: false,
        error: 'Please select or accept a worker for this gig before pre-paying Razorpay escrow.',
      });
    }

    if (!amount) {
      const [agLookup] = await pool.query(
        'SELECT id, final_wage FROM gig_agreements WHERE gig_id = ? AND worker_id = ? LIMIT 1',
        [resolvedGigId, resolvedWorkerId]
      );
      if (agLookup[0]) {
        resolvedAgreementId = resolvedAgreementId || agLookup[0].id;
        amount = Number(agLookup[0].final_wage);
      } else {
        amount = Number(gig.base_wage);
      }
    }

    if (!(amount > 0)) {
      return res.status(400).json({ ok: false, error: 'Escrow amount must be positive.' });
    }

    const ratePercent = await getCommissionRate();
    const split = calculateSplit(amount, ratePercent);
    const paymentRef = generatePaymentRef();
    const rzpCfg = getRazorpayConfig();
    let orderId = `order_wb_${crypto.randomBytes(6).toString('hex')}`;

    if (rzpCfg.isLive) {
      const authHeader = Buffer.from(`${rzpCfg.keyId}:${rzpCfg.keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: Math.round(split.gross * 100),
          currency: 'INR',
          receipt: paymentRef,
          notes: { gig_id: String(resolvedGigId), worker_id: String(resolvedWorkerId) },
        }),
      });
      const rzpJson = await rzpRes.json().catch(() => ({}));
      if (!rzpRes.ok || !rzpJson.id) {
        return res.status(502).json({ ok: false, error: rzpJson.error?.description || 'Razorpay order creation failed.' });
      }
      orderId = rzpJson.id;
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [payRes] = await conn.query(
      `INSERT INTO payments (agreement_id, gig_id, employer_id, worker_id, gross_amount, commission_rate, commission_amount, net_worker_amount, currency, payment_reference, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', ?, 'initiated')`,
      [
        resolvedAgreementId,
        resolvedGigId,
        employer.id,
        resolvedWorkerId,
        split.gross,
        split.ratePercent,
        split.commissionAmount,
        split.netWorkerAmount,
        paymentRef,
      ]
    );
    const paymentId = payRes.insertId;

    await conn.query(
      "UPDATE payments SET gateway = 'razorpay', razorpay_order_id = ?, auto_release_on_punchout = 1 WHERE id = ?",
      [orderId, paymentId]
    );
    await conn.query(
      'INSERT INTO commissions (payment_id, rate_percent, commission_amount, net_worker_amount) VALUES (?, ?, ?, ?)',
      [paymentId, split.ratePercent, split.commissionAmount, split.netWorkerAmount]
    );
    await conn.query(
      "INSERT INTO worker_payouts (worker_id, payment_id, gross_amount, commission_amount, net_amount, status) VALUES (?, ?, ?, ?, ?, 'pending')",
      [resolvedWorkerId, paymentId, split.gross, split.commissionAmount, split.netWorkerAmount]
    );
    await conn.query(
      `INSERT INTO escrow_transactions (payment_id, action, amount, status, provider_ref, notes)
       VALUES (?, 'initiate', ?, 'initiated', ?, ?)`,
      [paymentId, split.gross, orderId, `Razorpay escrow order created for "${gig.title}"`]
    );
    await conn.query(
      `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
       VALUES (?, ?, 'escrow_initiate', 'debit', ?, ?)`,
      [req.user.id, paymentId, split.gross, `Created Razorpay escrow order ${orderId} for ${gig.title}`]
    );

    await conn.commit();

    return res.status(201).json({
      ok: true,
      message: 'Razorpay escrow order ready. Complete payment to lock funds and unlock shift QR scanner.',
      order: {
        id: orderId,
        amount: Math.round(split.gross * 100),
        amountInr: split.gross,
        currency: 'INR',
        keyId: rzpCfg.keyId,
        testMode: !rzpCfg.isLive,
      },
      payment: {
        id: paymentId,
        payment_reference: paymentRef,
        gig_id: resolvedGigId,
        worker_id: resolvedWorkerId,
        gross_amount: split.gross,
        commission_amount: split.commissionAmount,
        net_worker_amount: split.netWorkerAmount,
        razorpay_order_id: orderId,
        status: 'initiated',
      },
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/payments/razorpay/verify-escrow (Verify Razorpay payment -> Lock funds safely in escrow -> Activate Punch-In QR)
router.post('/razorpay/verify-escrow', requireRole('employer'), async (req, res, next) => {
  const {
    paymentId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    simulateSandboxCheckout = false,
    autoGenerateQr = true,
    ttlMinutes = 60,
  } = req.body || {};

  let conn;
  try {
    const [empRows] = await pool.query('SELECT id, company_name FROM employers WHERE user_id = ? LIMIT 1', [
      req.user.id,
    ]);
    const employer = empRows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [payRows] = await pool.query('SELECT * FROM payments WHERE id = ? AND employer_id = ? LIMIT 1', [
      Number(paymentId),
      employer.id,
    ]);
    const payment = payRows[0];
    if (!payment) return res.status(404).json({ ok: false, error: 'Payment record not found.' });
    if (payment.status !== 'initiated') {
      return res.status(400).json({ ok: false, error: `Payment is already ${payment.status}.` });
    }

    const rzpCfg = getRazorpayConfig();
    const orderId = razorpayOrderId || payment.razorpay_order_id;
    let rpPayId = razorpayPaymentId;
    let rpSig = razorpaySignature;

    if (!rzpCfg.isLive && simulateSandboxCheckout) {
      rpPayId = rpPayId || `pay_wb_${crypto.randomBytes(6).toString('hex')}`;
      rpSig = computeRazorpaySignature(orderId, rpPayId, rzpCfg.keySecret);
    }

    if (!orderId || !rpPayId || !rpSig) {
      return res.status(400).json({ ok: false, error: 'Razorpay order ID, payment ID, and signature are required.' });
    }

    const expectedSig = computeRazorpaySignature(orderId, rpPayId, rzpCfg.keySecret);
    const expectedBuf = Buffer.from(expectedSig, 'hex');
    const providedBuf = Buffer.from(String(rpSig).trim(), 'hex');
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return res.status(400).json({ ok: false, error: 'Invalid Razorpay payment signature.' });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("UPDATE payments SET status = 'locked' WHERE id = ?", [payment.id]);
    await conn.query(
      "UPDATE payments SET gateway = 'razorpay', razorpay_order_id = ?, razorpay_payment_id = ?, razorpay_signature = ?, escrow_qr_ready = 1, auto_release_on_punchout = 1 WHERE id = ?",
      [orderId, rpPayId, rpSig, payment.id]
    );
    await conn.query(
      `INSERT INTO escrow_transactions (payment_id, action, amount, status, provider_ref, notes)
       VALUES (?, 'lock', ?, 'locked', ?, 'Razorpay pre-payment held safely in escrow until QR punch-out')`,
      [payment.id, payment.gross_amount, rpPayId]
    );
    await conn.query(
      `INSERT INTO transaction_history (user_id, payment_id, entry_type, direction, amount, description)
       VALUES (?, ?, 'escrow_lock', 'debit', ?, ?)`,
      [req.user.id, payment.id, payment.gross_amount, `Razorpay escrow locked ₹${payment.gross_amount} (${rpPayId})`]
    );

    let qrToken = null;
    if (autoGenerateQr !== false) {
      const ttl = Math.max(5, Math.min(1440, Number(ttlMinutes) || 60));
      const tokenCode = `WBQR-${payment.gig_id}-W${payment.worker_id}-IN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const tokenHash = crypto.createHash('sha256').update(tokenCode).digest('hex');
      const expiresAt = new Date(Date.now() + ttl * 60 * 1000);

      const [qrIns] = await conn.query(
        'INSERT INTO qr_tokens (gig_id, employer_id, action_type, token_hash, token_code, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        [payment.gig_id, employer.id, 'punch_in', tokenHash, tokenCode, expiresAt]
      );
      await conn.query('UPDATE qr_tokens SET payment_id = ?, escrow_verified = 1 WHERE id = ?', [
        payment.id,
        qrIns.insertId,
      ]);
      await conn.query('UPDATE qr_tokens SET target_worker_id = ?, app_scanner_required = 1 WHERE id = ?', [
        payment.worker_id,
        qrIns.insertId,
      ]);

      qrToken = {
        id: qrIns.insertId,
        gig_id: payment.gig_id,
        payment_id: payment.id,
        target_worker_id: payment.worker_id,
        app_scanner_required: 1,
        escrow_verified: 1,
        action_type: 'punch_in',
        token_code: tokenCode,
        qr_payload: `workbridge://attendance?gigId=${encodeURIComponent(payment.gig_id)}&action=punch_in&token=${encodeURIComponent(tokenCode)}&workerId=${encodeURIComponent(payment.worker_id)}&scanner=workbridge_app_only`,
        expires_at: expiresAt.toISOString(),
        token_status: 'active',
      };

      const [wUserRows] = await conn.query('SELECT user_id FROM workers WHERE id = ? LIMIT 1', [payment.worker_id]);
      if (wUserRows[0]?.user_id) {
        await createNotification(conn, {
          userId: wUserRows[0].user_id,
          role: 'worker',
          gigId: payment.gig_id,
          notifType: 'qr_ready',
          title: 'Escrow Locked & Your Unique Punch-In QR is Ready!',
          message: `${employer.company_name} locked ₹${payment.gross_amount} safely in Escrow. Scan their Punch-In QR using WorkBridge In-App Scanner when shift starts.`,
          actionTab: 'attendance',
        }).catch(() => {});
      }
    }

    await conn.commit();

    return res.json({
      ok: true,
      message: qrToken
        ? `₹${payment.gross_amount} safely locked in Razorpay escrow & Punch-In QR activated!`
        : `₹${payment.gross_amount} safely locked in Razorpay escrow.`,
      paymentId: payment.id,
      status: 'locked',
      razorpayPaymentId: rpPayId,
      escrowQrReady: true,
      qrToken,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/payments/escrow-status/:gigId (Clear 4-stage Escrow + QR pipeline status)
router.get('/escrow-status/:gigId', requireRole('employer', 'worker', 'admin'), async (req, res, next) => {
  const gigId = Number(req.params.gigId);
  try {
    const [payRows] = await pool.query('SELECT * FROM payments WHERE gig_id = ? ORDER BY id DESC LIMIT 1', [gigId]);
    const payment = payRows[0] || null;
    const [[tokens], [attRows]] = await Promise.all([
      pool.query('SELECT * FROM qr_tokens WHERE gig_id = ? ORDER BY id DESC LIMIT 5', [gigId]),
      pool.query('SELECT * FROM attendance WHERE gig_id = ? ORDER BY id DESC LIMIT 1', [gigId]),
    ]);
    const att = attRows[0] || null;

    const prepaid = Boolean(payment && ['locked', 'release_pending', 'released'].includes(payment.status));
    const heldInEscrow = Boolean(payment && ['locked', 'release_pending'].includes(payment.status));
    const punchedIn = Boolean(att && ['checked_in', 'checked_out', 'verified'].includes(att.status));
    const punchedOutAndReleased = Boolean(payment && payment.status === 'released' && att && att.status !== 'checked_in');

    return res.json({
      ok: true,
      gigId,
      payment,
      attendance: att,
      activeQrToken: tokens.find((t) => !t.used_at && !t.is_revoked && new Date(t.expires_at).getTime() > Date.now()) || null,
      stages: {
        prepaid,
        heldInEscrow,
        punchedIn,
        punchedOutAndReleased,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/payments/worker/wallet (Worker Wallet balance, pending escrow, payout method & withdrawals)
router.get('/worker/wallet', requireRole('worker'), async (req, res, next) => {
  try {
    const [wRows] = await pool.query('SELECT id, full_name FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const worker = wRows[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    await pool.query('INSERT IGNORE INTO worker_wallets (worker_id) VALUES (?)', [worker.id]);
    await pool.query('INSERT IGNORE INTO worker_payout_methods (worker_id) VALUES (?)', [worker.id]);

    const [[walletRows], [methodRows], [payouts], [withdrawals]] = await Promise.all([
      pool.query('SELECT * FROM worker_wallets WHERE worker_id = ? LIMIT 1', [worker.id]),
      pool.query('SELECT * FROM worker_payout_methods WHERE worker_id = ? LIMIT 1', [worker.id]),
      pool.query('SELECT status, net_amount FROM worker_payouts WHERE worker_id = ?', [worker.id]),
      pool.query('SELECT * FROM wallet_withdrawals WHERE worker_id = ? ORDER BY id DESC LIMIT 20', [worker.id]),
    ]);

    const pendingInEscrow = payouts
      .filter((p) => ['pending', 'eligible', 'processing'].includes(p.status))
      .reduce((acc, p) => acc + Number(p.net_amount || 0), 0);

    return res.json({
      ok: true,
      wallet: walletRows[0] || { available_balance: 0, total_earned: 0, total_withdrawn: 0, currency: 'INR' },
      pendingInEscrow: Math.round(pendingInEscrow * 100) / 100,
      payoutMethod: methodRows[0] || { method_type: 'upi', payout_status: 'not_configured' },
      withdrawals,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/payments/worker/withdraw (Withdraw available wallet balance to configured UPI / Bank)
router.post('/worker/withdraw', requireRole('worker'), async (req, res, next) => {
  const amount = Math.round(Number(req.body?.amount || 0) * 100) / 100;
  if (!(amount > 0)) {
    return res.status(400).json({ ok: false, error: 'Withdrawal amount must be greater than ₹0.' });
  }

  let conn;
  try {
    const [wRows] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const worker = wRows[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const [[walletRows], [methodRows]] = await Promise.all([
      pool.query('SELECT * FROM worker_wallets WHERE worker_id = ? LIMIT 1', [worker.id]),
      pool.query('SELECT * FROM worker_payout_methods WHERE worker_id = ? LIMIT 1', [worker.id]),
    ]);
    const wallet = walletRows[0];
    const method = methodRows[0];

    if (!method || method.payout_status === 'not_configured') {
      return res.status(400).json({ ok: false, error: 'Please save your UPI ID or Bank Account first before withdrawing.' });
    }
    if (!wallet || Number(wallet.available_balance) < amount) {
      return res.status(400).json({ ok: false, error: 'Insufficient wallet balance for this withdrawal.' });
    }

    const dest = method.method_type === 'upi' ? method.upi_id : `${method.bank_name || 'Bank'} (${method.account_number_masked})`;
    const refCode = `WB-WDW-${Date.now()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query(
      'UPDATE worker_wallets SET available_balance = available_balance - ?, total_withdrawn = total_withdrawn + ? WHERE worker_id = ? AND available_balance >= ?',
      [amount, amount, worker.id, amount]
    );
    const [ins] = await conn.query(
      "INSERT INTO wallet_withdrawals (worker_id, amount, method_type, destination_masked, reference_code, status) VALUES (?, ?, ?, ?, ?, 'completed')",
      [worker.id, amount, method.method_type, dest, refCode]
    );
    await conn.commit();

    const [updatedWallet] = await pool.query('SELECT * FROM worker_wallets WHERE worker_id = ? LIMIT 1', [worker.id]);
    return res.status(201).json({
      ok: true,
      message: `₹${amount} transferred to ${dest} (Ref: ${refCode}).`,
      withdrawal: { id: ins.insertId, amount, destination_masked: dest, reference_code: refCode, status: 'completed' },
      wallet: updatedWallet[0],
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/payments/:id
router.get('/:id', requireRole('worker', 'employer', 'admin'), async (req, res, next) => {
  const paymentId = Number(req.params.id);
  try {
    const [payRows] = await pool.query('SELECT * FROM payments WHERE id = ? LIMIT 1', [paymentId]);
    const payment = payRows[0];
    if (!payment) return res.status(404).json({ ok: false, error: 'Payment not found.' });

    if (req.user.role === 'worker') {
      const [w] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
      if (!w[0] || payment.worker_id !== w[0].id) return res.status(403).json({ ok: false, error: 'Access denied.' });
    } else if (req.user.role === 'employer') {
      const [e] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
      if (!e[0] || payment.employer_id !== e[0].id) return res.status(403).json({ ok: false, error: 'Access denied.' });
    }

    const [[escrowTransactions], [commissionRows], [payoutRows]] = await Promise.all([
      pool.query('SELECT * FROM escrow_transactions WHERE payment_id = ? ORDER BY id ASC', [paymentId]),
      pool.query('SELECT * FROM commissions WHERE payment_id = ? LIMIT 1', [paymentId]),
      pool.query('SELECT * FROM worker_payouts WHERE payment_id = ? LIMIT 1', [paymentId]),
    ]);

    return res.json({
      ok: true,
      payment,
      escrowTransactions,
      commission: commissionRows[0] || null,
      payout: payoutRows[0] || null,
    });
  } catch (err) {
    return next(err);
  }
});

router.releaseEscrowPaymentOnPunchOut = releaseEscrowPaymentOnPunchOut;
router.creditWorkerWallet = creditWorkerWallet;
router.computeRazorpaySignature = computeRazorpaySignature;
router.getRazorpayConfig = getRazorpayConfig;

module.exports = router;
