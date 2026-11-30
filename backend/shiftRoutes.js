const crypto = require('node:crypto');
const express = require('express');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');

const router = express.Router();

const DEFAULT_STANDARD_HOURS = 8;
const DEFAULT_OVERTIME_MULTIPLIER = 1.5;
const DEFAULT_COMMISSION_RATE = 10;

function round2(value) {
  return Math.round(Number(value || 0) * 100) / 100;
}

function parseScheduledHours(startTime, endTime) {
  if (!startTime || !endTime) return DEFAULT_STANDARD_HOURS;
  const matchStart = String(startTime).trim().match(/^(\d{1,2}):(\d{2})/);
  const matchEnd = String(endTime).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!matchStart || !matchEnd) return DEFAULT_STANDARD_HOURS;
  const startMin = Number(matchStart[1]) * 60 + Number(matchStart[2]);
  let endMin = Number(matchEnd[1]) * 60 + Number(matchEnd[2]);
  if (endMin <= startMin) endMin += 24 * 60;
  const hours = round2((endMin - startMin) / 60);
  return hours > 0 && hours <= 24 ? hours : DEFAULT_STANDARD_HOURS;
}

function calculateShiftCompensation({
  agreedBaseWage,
  wageType = 'daily',
  standardHours = DEFAULT_STANDARD_HOURS,
  workedHours = 0,
  overtimeMultiplier = DEFAULT_OVERTIME_MULTIPLIER,
  commissionRate = DEFAULT_COMMISSION_RATE,
}) {
  const base = round2(agreedBaseWage);
  const std = Number(standardHours) > 0 ? round2(standardHours) : DEFAULT_STANDARD_HOURS;
  const worked = round2(Math.max(0, workedHours));
  const regularHours = round2(Math.min(worked, std));
  const overtimeHours = round2(Math.max(0, worked - std));
  const mult = Number(overtimeMultiplier) > 0 ? Number(overtimeMultiplier) : DEFAULT_OVERTIME_MULTIPLIER;
  const rate = Number(commissionRate) >= 0 ? Number(commissionRate) : DEFAULT_COMMISSION_RATE;

  let hourlyRate = base;
  let regularPay = 0;

  if (wageType === 'hourly') {
    hourlyRate = base;
    regularPay = round2(regularHours * hourlyRate);
  } else {
    hourlyRate = std > 0 ? round2(base / std) : base;
    regularPay = base;
  }

  const overtimePay = round2(overtimeHours * hourlyRate * mult);
  const grossWage = round2(regularPay + overtimePay);
  const commissionAmount = round2(grossWage * (rate / 100));
  const netPayout = round2(grossWage - commissionAmount);

  return {
    totalHours: worked,
    regularHours,
    overtimeHours,
    regularPay,
    overtimePay,
    grossWage,
    commissionRate: rate,
    commissionAmount,
    netPayout,
  };
}

async function getCommissionRate(executor = pool) {
  try {
    const [rows] = await executor.query(
      "SELECT setting_value FROM admin_settings WHERE setting_key = 'commission_rate_percent' LIMIT 1"
    );
    const val = Number(rows[0]?.setting_value);
    return Number.isFinite(val) && val >= 0 && val <= 50 ? val : DEFAULT_COMMISSION_RATE;
  } catch (_) {
    return DEFAULT_COMMISSION_RATE;
  }
}

async function resolveShiftTerms(executor, gig, workerId) {
  const [agRows] = await executor.query(
    'SELECT id AS ag_id, final_wage, wage_type, status FROM gig_agreements WHERE gig_id = ? AND worker_id = ? ORDER BY id DESC LIMIT 1',
    [gig.id, workerId]
  );
  const ag = agRows[0];
  const agreedBaseWage = ag ? Number(ag.final_wage) : Number(gig.base_wage || 0);
  const wageType = ag?.wage_type || gig.wage_type || 'daily';

  const [payRows] = await executor.query(
    'SELECT id AS pay_id, status FROM payments WHERE gig_id = ? AND worker_id = ? ORDER BY id DESC LIMIT 1',
    [gig.id, workerId]
  );
  const commissionRate = await getCommissionRate(executor);

  return {
    agreedBaseWage,
    wageType,
    paymentId: payRows[0]?.pay_id || null,
    commissionRate,
    standardHours:
      Number(gig.shift_duration_hours) > 0 && !(gig.start_time && gig.end_time)
        ? Number(gig.shift_duration_hours)
        : parseScheduledHours(gig.start_time, gig.end_time),
  };
}

async function syncShiftFromPunchIn(executor, { attendanceId, gig, employerId, workerId, punchInAt }) {
  const terms = await resolveShiftTerms(executor, gig, workerId);
  const startDt = punchInAt || new Date();
  const plannedEndAt = new Date(new Date(startDt).getTime() + Number(terms.standardHours || 4) * 3600 * 1000);
  const [shiftIns] = await executor.query(
    "INSERT INTO shifts (gig_id, employer_id, worker_id, attendance_id, scheduled_hours, standard_hours, overtime_multiplier, punch_in_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')",
    [
      gig.id,
      employerId,
      workerId,
      attendanceId,
      terms.standardHours,
      terms.standardHours,
      DEFAULT_OVERTIME_MULTIPLIER,
      startDt,
    ]
  );
  const shiftId = shiftIns.insertId;
  await executor.query('UPDATE shifts SET planned_end_at = ? WHERE id = ?', [plannedEndAt, shiftId]);

  await executor.query(
    "INSERT INTO shift_attendance (shift_id, attendance_id, punch_in_time, worked_minutes, regular_hours, overtime_hours, attendance_state) VALUES (?, ?, ?, 0, 0, 0, 'on_shift')",
    [shiftId, attendanceId, punchInAt || new Date()]
  );

  await executor.query(
    "INSERT INTO shift_payments (shift_id, payment_id, gig_id, employer_id, worker_id, agreed_base_wage, wage_type, regular_pay, overtime_hours, overtime_pay, gross_wage, commission_rate, commission_amount, net_payout, release_eligible, status) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, 0, 0, 0, 'pending_shift')",
    [
      shiftId,
      terms.paymentId,
      gig.id,
      employerId,
      workerId,
      terms.agreedBaseWage,
      terms.wageType,
      terms.commissionRate,
    ]
  );

  return shiftId;
}

async function syncShiftFromPunchOut(executor, { attendanceId, punchOutAt, actualMinutes }) {
  const [shiftRows] = await executor.query('SELECT * FROM shifts WHERE attendance_id = ? LIMIT 1', [attendanceId]);
  const shift = shiftRows[0];
  if (!shift) return null;

  const [spRows] = await executor.query('SELECT * FROM shift_payments WHERE shift_id = ? LIMIT 1', [shift.id]);
  const sp = spRows[0];

  const minutes = Math.max(1, Number(actualMinutes || 1));
  const workedHours = round2(minutes / 60);
  const comp = calculateShiftCompensation({
    agreedBaseWage: sp ? sp.agreed_base_wage : 0,
    wageType: sp ? sp.wage_type : 'daily',
    standardHours: shift.standard_hours || DEFAULT_STANDARD_HOURS,
    workedHours,
    overtimeMultiplier: shift.overtime_multiplier || DEFAULT_OVERTIME_MULTIPLIER,
    commissionRate: sp ? sp.commission_rate : DEFAULT_COMMISSION_RATE,
  });

  await executor.query(
    "UPDATE shifts SET punch_out_at = ?, total_minutes = ?, total_hours = ?, overtime_hours = ?, status = 'completed' WHERE id = ?",
    [punchOutAt || new Date(), minutes, comp.totalHours, comp.overtimeHours, shift.id]
  );

  await executor.query(
    "UPDATE shift_attendance SET punch_out_time = ?, worked_minutes = ?, regular_hours = ?, overtime_hours = ?, attendance_state = 'clocked_out' WHERE shift_id = ?",
    [punchOutAt || new Date(), minutes, comp.regularHours, comp.overtimeHours, shift.id]
  );

  if (sp) {
    await executor.query(
      "UPDATE shift_payments SET regular_pay = ?, overtime_hours = ?, overtime_pay = ?, gross_wage = ?, commission_amount = ?, net_payout = ?, status = 'pending_confirmation' WHERE shift_id = ?",
      [
        comp.regularPay,
        comp.overtimeHours,
        comp.overtimePay,
        comp.grossWage,
        comp.commissionAmount,
        comp.netPayout,
        shift.id,
      ]
    );
  }

  return { shiftId: shift.id, ...comp };
}

// POST /api/shifts/:id/confirm (Employer confirms completed shift, calculates final wage/overtime & marks payout eligible)
router.post('/:id/confirm', requireRole('employer'), async (req, res, next) => {
  const shiftId = Number(req.params.id);
  const { workedHours, notes = null } = req.body || {};
  let conn;

  try {
    const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = empRows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [shiftRows] = await pool.query('SELECT * FROM shifts WHERE id = ? AND employer_id = ? LIMIT 1', [
      shiftId,
      employer.id,
    ]);
    const shift = shiftRows[0];
    if (!shift) return res.status(404).json({ ok: false, error: 'Shift record not found.' });
    if (shift.status === 'active' || shift.status === 'scheduled') {
      return res.status(400).json({ ok: false, error: 'Worker must punch out before confirming shift completion.' });
    }
    if (shift.status === 'confirmed' || Number(shift.employer_confirmed) === 1) {
      return res.status(400).json({ ok: false, error: 'Shift completion has already been confirmed.' });
    }

    const [spRows] = await pool.query('SELECT * FROM shift_payments WHERE shift_id = ? LIMIT 1', [shift.id]);
    const sp = spRows[0];
    if (!sp) return res.status(404).json({ ok: false, error: 'Shift wage record not found.' });

    const resolvedHours =
      workedHours !== undefined && workedHours !== null && workedHours !== ''
        ? Number(workedHours)
        : Number(shift.total_hours || 0);
    if (!Number.isFinite(resolvedHours) || resolvedHours <= 0 || resolvedHours > 48) {
      return res.status(400).json({ ok: false, error: 'workedHours must be between 0.01 and 48.' });
    }

    const resolvedMinutes = Math.max(1, Math.round(resolvedHours * 60));
    const comp = calculateShiftCompensation({
      agreedBaseWage: sp.agreed_base_wage,
      wageType: sp.wage_type,
      standardHours: shift.standard_hours || DEFAULT_STANDARD_HOURS,
      workedHours: resolvedHours,
      overtimeMultiplier: shift.overtime_multiplier || DEFAULT_OVERTIME_MULTIPLIER,
      commissionRate: sp.commission_rate,
    });

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query(
      "UPDATE shifts SET total_minutes = ?, total_hours = ?, overtime_hours = ?, status = 'confirmed', employer_confirmed = 1, confirmed_at = NOW(), confirmation_notes = ? WHERE id = ?",
      [resolvedMinutes, comp.totalHours, comp.overtimeHours, notes ? String(notes).slice(0, 255) : null, shift.id]
    );

    await conn.query(
      "UPDATE shift_attendance SET worked_minutes = ?, regular_hours = ?, overtime_hours = ?, attendance_state = 'employer_verified' WHERE shift_id = ?",
      [resolvedMinutes, comp.regularHours, comp.overtimeHours, shift.id]
    );

    await conn.query(
      "UPDATE shift_payments SET regular_pay = ?, overtime_hours = ?, overtime_pay = ?, gross_wage = ?, commission_amount = ?, net_payout = ?, release_eligible = 1, status = 'eligible' WHERE shift_id = ?",
      [
        comp.regularPay,
        comp.overtimeHours,
        comp.overtimePay,
        comp.grossWage,
        comp.commissionAmount,
        comp.netPayout,
        shift.id,
      ]
    );

    await conn.commit();

    return res.json({
      ok: true,
      message: `Shift confirmed (${comp.totalHours}h worked, ${comp.overtimeHours}h overtime). Payout ₹${comp.netPayout} is now eligible for release.`,
      shift: {
        id: shift.id,
        status: 'confirmed',
        employer_confirmed: 1,
        total_hours: comp.totalHours,
        overtime_hours: comp.overtimeHours,
      },
      shiftPayment: {
        id: sp.id,
        shift_id: shift.id,
        regular_pay: comp.regularPay,
        overtime_pay: comp.overtimePay,
        gross_wage: comp.grossWage,
        commission_amount: comp.commissionAmount,
        net_payout: comp.netPayout,
        release_eligible: 1,
        status: 'eligible',
      },
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/shifts/:id/release-payout (Employer or Admin releases confirmed shift payout into payout_records)
router.post('/:id/release-payout', requireRole('employer', 'admin'), async (req, res, next) => {
  const shiftId = Number(req.params.id);
  let conn;

  try {
    let shiftSql = 'SELECT * FROM shifts WHERE id = ? LIMIT 1';
    let shiftParams = [shiftId];

    if (req.user.role === 'employer') {
      const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
      if (!empRows[0]) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });
      shiftSql = 'SELECT * FROM shifts WHERE id = ? AND employer_id = ? LIMIT 1';
      shiftParams = [shiftId, empRows[0].id];
    }

    const [shiftRows] = await pool.query(shiftSql, shiftParams);
    const shift = shiftRows[0];
    if (!shift) return res.status(404).json({ ok: false, error: 'Shift record not found.' });

    const [spRows] = await pool.query('SELECT * FROM shift_payments WHERE shift_id = ? LIMIT 1', [shift.id]);
    const sp = spRows[0];
    if (!sp) return res.status(404).json({ ok: false, error: 'Shift payment record not found.' });

    if (sp.status === 'released') {
      return res.status(400).json({ ok: false, error: 'Shift payout has already been released.' });
    }
    if (!sp.release_eligible || sp.status !== 'eligible') {
      return res.status(400).json({
        ok: false,
        error: 'Employer must confirm shift completion before releasing payout.',
      });
    }

    const payoutRef = `WB-SHPAY-${shift.id}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("UPDATE shift_payments SET status = 'released' WHERE id = ?", [sp.id]);

    const [prIns] = await conn.query(
      "INSERT INTO payout_records (shift_payment_id, shift_id, worker_id, employer_id, payout_reference, gross_amount, overtime_amount, commission_amount, net_amount, status, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', NOW())",
      [
        sp.id,
        shift.id,
        shift.worker_id,
        shift.employer_id,
        payoutRef,
        sp.gross_wage,
        sp.overtime_pay,
        sp.commission_amount,
        sp.net_payout,
      ]
    );

    await conn.commit();

    return res.json({
      ok: true,
      message: `Released ₹${sp.net_payout} shift payout (${payoutRef}).`,
      payoutRecord: {
        id: prIns.insertId,
        shift_id: shift.id,
        payout_reference: payoutRef,
        gross_amount: Number(sp.gross_wage),
        overtime_amount: Number(sp.overtime_pay),
        commission_amount: Number(sp.commission_amount),
        net_amount: Number(sp.net_payout),
        status: 'paid',
      },
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/shifts/employer (Employer live shift monitor + wage/overtime breakdown + payout records)
router.get('/employer', requireRole('employer'), async (req, res, next) => {
  try {
    const [empRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = empRows[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [[shifts], [payoutRecords]] = await Promise.all([
      pool.query(
        'SELECT s.*, g.title AS gig_title, g.location_city, w.full_name AS worker_name, w.user_id AS worker_user_id, w.primary_skill, sa.attendance_state, sp.id AS shift_payment_id, sp.agreed_base_wage, sp.wage_type, sp.regular_pay, sp.overtime_pay, sp.gross_wage, sp.commission_rate, sp.commission_amount, sp.net_payout, sp.release_eligible, sp.status AS payment_status FROM shifts s JOIN gigs g ON g.id = s.gig_id JOIN workers w ON w.id = s.worker_id LEFT JOIN shift_attendance sa ON sa.shift_id = s.id LEFT JOIN shift_payments sp ON sp.shift_id = s.id WHERE s.employer_id = ? ORDER BY s.id DESC',
        [employer.id]
      ),
      pool.query(
        'SELECT pr.*, g.title AS gig_title, w.full_name AS worker_name FROM payout_records pr JOIN shifts s ON s.id = pr.shift_id JOIN gigs g ON g.id = s.gig_id JOIN workers w ON w.id = pr.worker_id WHERE pr.employer_id = ? ORDER BY pr.id DESC',
        [employer.id]
      ),
    ]);

    return res.json({
      ok: true,
      summary: {
        activeShifts: shifts.filter((s) => s.status === 'active').length,
        pendingConfirmation: shifts.filter((s) => s.status === 'completed' && !s.employer_confirmed).length,
        eligiblePayouts: shifts.filter((s) => s.payment_status === 'eligible').length,
        totalPaidAmount: round2(payoutRecords.reduce((sum, r) => sum + Number(r.net_amount || 0), 0)),
        totalOvertimeHours: round2(shifts.reduce((sum, s) => sum + Number(s.overtime_hours || 0), 0)),
      },
      shifts,
      payoutRecords,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/shifts/worker (Worker active shift timer, hours/overtime, payment eligibility & payout history)
router.get('/worker', requireRole('worker'), async (req, res, next) => {
  try {
    const [workerRows] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const worker = workerRows[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const [[shifts], [payoutRecords]] = await Promise.all([
      pool.query(
        'SELECT s.*, g.title AS gig_title, g.location_city, e.company_name, e.user_id AS employer_user_id, sa.attendance_state, sp.id AS shift_payment_id, sp.agreed_base_wage, sp.wage_type, sp.regular_pay, sp.overtime_pay, sp.gross_wage, sp.commission_rate, sp.commission_amount, sp.net_payout, sp.release_eligible, sp.status AS payment_status FROM shifts s JOIN gigs g ON g.id = s.gig_id JOIN employers e ON e.id = s.employer_id LEFT JOIN shift_attendance sa ON sa.shift_id = s.id LEFT JOIN shift_payments sp ON sp.shift_id = s.id WHERE s.worker_id = ? ORDER BY s.id DESC',
        [worker.id]
      ),
      pool.query(
        'SELECT pr.*, g.title AS gig_title, e.company_name FROM payout_records pr JOIN shifts s ON s.id = pr.shift_id JOIN gigs g ON g.id = s.gig_id JOIN employers e ON e.id = pr.employer_id WHERE pr.worker_id = ? ORDER BY pr.id DESC',
        [worker.id]
      ),
    ]);

    return res.json({
      ok: true,
      summary: {
        activeShifts: shifts.filter((s) => s.status === 'active').length,
        completedShifts: shifts.filter((s) => s.status === 'completed' || s.status === 'confirmed').length,
        eligibleAmount: round2(
          shifts
            .filter((s) => s.payment_status === 'eligible')
            .reduce((sum, s) => sum + Number(s.net_payout || 0), 0)
        ),
        totalPaidAmount: round2(payoutRecords.reduce((sum, r) => sum + Number(r.net_amount || 0), 0)),
        totalWorkedHours: round2(shifts.reduce((sum, s) => sum + Number(s.total_hours || 0), 0)),
        totalOvertimeHours: round2(shifts.reduce((sum, s) => sum + Number(s.overtime_hours || 0), 0)),
      },
      shifts,
      payoutRecords,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = {
  router,
  syncShiftFromPunchIn,
  syncShiftFromPunchOut,
  calculateShiftCompensation,
};
