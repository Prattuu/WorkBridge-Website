const crypto = require('node:crypto');
const express = require('express');
const QRCode = require('qrcode');
const { pool } = require('./db');
const { requireRole, hashSha256 } = require('./authRoutes');
const { syncShiftFromPunchIn, syncShiftFromPunchOut } = require('./shiftRoutes');
const paymentRoutes = require('./paymentRoutes');
const { createNotification, checkAndTriggerCompletedShiftNotifications } = require('./notificationRoutes');

const router = express.Router();

async function generateQrSvg(payload) {
  try {
    return await QRCode.toString(String(payload || ''), {
      type: 'svg',
      margin: 2,
      width: 196,
      color: { dark: '#0f172a', light: '#ffffff' },
    });
  } catch (_) {
    return null;
  }
}

function extractTokenCode(rawInput) {
  const raw = String(rawInput || '').trim();
  if (!raw) return '';
  if (raw.includes('token=')) {
    try {
      const parsed = new URL(raw);
      const t = parsed.searchParams.get('token');
      if (t) return t.trim().toUpperCase();
    } catch (_) {
      const m = raw.match(/token=([^&\s]+)/i);
      if (m) return decodeURIComponent(m[1]).trim().toUpperCase();
    }
  }
  return raw.toUpperCase();
}

function buildQrPayload(gigId, actionType, tokenCode, targetWorkerId = null) {
  const base = `workbridge://attendance?gigId=${encodeURIComponent(gigId)}&action=${encodeURIComponent(actionType)}&token=${encodeURIComponent(tokenCode)}`;
  return targetWorkerId ? `${base}&workerId=${encodeURIComponent(targetWorkerId)}&scanner=workbridge_app_only` : base;
}

async function getHiredWorkersForGig(gigId) {
  const [[acceptedApps], [activeAgreements]] = await Promise.all([
    pool.query(
      "SELECT ga.worker_id, w.full_name, w.user_id FROM gig_applications ga JOIN workers w ON w.id = ga.worker_id WHERE ga.gig_id = ? AND ga.status = 'accepted' ORDER BY ga.id ASC",
      [gigId]
    ),
    pool.query(
      "SELECT ag.worker_id, w.full_name, w.user_id FROM gig_agreements ag JOIN workers w ON w.id = ag.worker_id WHERE ag.gig_id = ? AND ag.status = 'active' ORDER BY ag.id ASC",
      [gigId]
    ),
  ]);
  const map = new Map();
  [...acceptedApps, ...activeAgreements].forEach((row) => {
    if (!map.has(Number(row.worker_id))) {
      map.set(Number(row.worker_id), {
        worker_id: Number(row.worker_id),
        full_name: row.full_name || `Worker #${row.worker_id}`,
        user_id: row.user_id || null,
      });
    }
  });
  return Array.from(map.values());
}

async function logAttendanceEvent({ attendanceId = null, qrTokenId = null, gigId = null, workerId = null, eventType, details }) {
  await pool.query(
    'INSERT INTO attendance_logs (attendance_id, qr_token_id, gig_id, worker_id, event_type, details) VALUES (?, ?, ?, ?, ?, ?)',
    [attendanceId, qrTokenId, gigId, workerId, eventType, String(details || '').slice(0, 255)]
  );
}

async function resolveWorker(userId) {
  const [rows] = await pool.query('SELECT id, full_name FROM workers WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0] || null;
}

async function resolveEmployer(userId) {
  const [rows] = await pool.query('SELECT id, company_name FROM employers WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0] || null;
}

async function isWorkerHiredForGig(gigId, workerId) {
  const [appRows] = await pool.query(
    "SELECT id AS app_id, status FROM gig_applications WHERE gig_id = ? AND worker_id = ? AND status = 'accepted' LIMIT 1",
    [gigId, workerId]
  );
  if (appRows[0]) return true;

  const [agRows] = await pool.query(
    "SELECT id AS agreement_id, status FROM gig_agreements WHERE gig_id = ? AND worker_id = ? AND status = 'active' LIMIT 1",
    [gigId, workerId]
  );
  return Boolean(agRows[0]);
}

async function validateScannedToken(tokenInput, expectedAction, workerId, optionalGigId, scanSource = 'in_app_scanner') {
  if (scanSource && !['in_app_scanner', 'workbridge_worker_app'].includes(String(scanSource).trim())) {
    await logAttendanceEvent({
      gigId: optionalGigId ? Number(optionalGigId) : null,
      workerId,
      eventType: 'invalid_attempt',
      details: `Blocked external camera/browser scan attempt (${String(scanSource).slice(0, 40)})`,
    });
    return {
      ok: false,
      status: 403,
      error: 'Security restriction: External phone cameras or browsers cannot scan WorkBridge QRs. Open WorkBridge Worker App -> In-App QR Scanner.',
    };
  }

  const tokenCode = extractTokenCode(tokenInput);
  if (!tokenCode) {
    return { ok: false, status: 400, error: 'Attendance QR token is required.' };
  }

  const tokenHash = hashSha256(tokenCode);
  const [tokRows] = await pool.query('SELECT * FROM qr_tokens WHERE token_hash = ? LIMIT 1', [tokenHash]);
  const qr = tokRows[0];

  if (!qr) {
    await logAttendanceEvent({
      gigId: optionalGigId ? Number(optionalGigId) : null,
      workerId,
      eventType: 'invalid_attempt',
      details: `Invalid unrecognized token attempt (${expectedAction})`,
    });
    return { ok: false, status: 404, error: 'Invalid or unrecognized QR attendance token.' };
  }

  if (qr.action_type !== expectedAction) {
    await logAttendanceEvent({
      qrTokenId: qr.id,
      gigId: qr.gig_id,
      workerId,
      eventType: 'invalid_attempt',
      details: `Wrong QR action type: used ${qr.action_type} token for ${expectedAction}`,
    });
    return {
      ok: false,
      status: 400,
      error: `This QR token is generated for ${qr.action_type.replace('_', '-')}, not ${expectedAction.replace('_', '-')}.`,
    };
  }

  if (optionalGigId && Number(optionalGigId) !== Number(qr.gig_id)) {
    await logAttendanceEvent({
      qrTokenId: qr.id,
      gigId: qr.gig_id,
      workerId,
      eventType: 'invalid_attempt',
      details: `Gig mismatch: selected gig ${optionalGigId} did not match token gig ${qr.gig_id}`,
    });
    return { ok: false, status: 400, error: 'QR token does not belong to the selected gig shift.' };
  }

  if (Number(qr.is_revoked) === 1) {
    await logAttendanceEvent({
      qrTokenId: qr.id,
      gigId: qr.gig_id,
      workerId,
      eventType: 'invalid_attempt',
      details: 'Attempted scan of revoked QR token',
    });
    return { ok: false, status: 400, error: 'This QR token has been revoked by the employer.' };
  }

  if (qr.used_at) {
    await logAttendanceEvent({
      qrTokenId: qr.id,
      gigId: qr.gig_id,
      workerId,
      eventType: 'invalid_attempt',
      details: 'Blocked duplicate reuse of already-consumed QR token',
    });
    return { ok: false, status: 409, error: 'This QR token has already been used and cannot be reused.' };
  }

  if (new Date(qr.expires_at).getTime() <= Date.now()) {
    await logAttendanceEvent({
      qrTokenId: qr.id,
      gigId: qr.gig_id,
      workerId,
      eventType: 'invalid_attempt',
      details: 'Blocked expired QR token scan',
    });
    return { ok: false, status: 400, error: 'This QR token has expired. Ask your employer for a new QR code.' };
  }

  const [gigRows] = await pool.query('SELECT * FROM gigs WHERE id = ? LIMIT 1', [qr.gig_id]);
  const gig = gigRows[0];
  if (!gig || gig.status === 'closed' || gig.status === 'rejected') {
    await logAttendanceEvent({
      qrTokenId: qr.id,
      gigId: qr.gig_id,
      workerId,
      eventType: 'invalid_attempt',
      details: `Shift unavailable (gig status: ${gig?.status || 'missing'})`,
    });
    return { ok: false, status: 400, error: 'This gig shift is closed or unavailable for attendance.' };
  }

  const hired = await isWorkerHiredForGig(qr.gig_id, workerId);
  if (!hired) {
    await logAttendanceEvent({
      qrTokenId: qr.id,
      gigId: qr.gig_id,
      workerId,
      eventType: 'invalid_attempt',
      details: 'Unauthorized attendance scan by unhired worker',
    });
    return { ok: false, status: 403, error: 'You are not assigned or hired for this gig shift.' };
  }

  if (qr.target_worker_id && Number(qr.target_worker_id) !== Number(workerId)) {
    await logAttendanceEvent({
      qrTokenId: qr.id,
      gigId: qr.gig_id,
      workerId,
      eventType: 'invalid_attempt',
      details: `Unique QR mismatch: QR issued for worker #${qr.target_worker_id}, scanned by #${workerId}`,
    });
    return {
      ok: false,
      status: 403,
      error: 'Unique QR mismatch: This QR belongs to another hired worker and cannot be used by your account.',
    };
  }

  if (gig.shift_date) {
    const shiftDateMs = new Date(gig.shift_date).getTime();
    if (Number.isFinite(shiftDateMs) && shiftDateMs - Date.now() > 36 * 3600 * 1000) {
      return {
        ok: false,
        status: 400,
        error: 'Shift window lock: Attendance QR can only be scanned on the scheduled shift day/time.',
      };
    }
  }

  return { ok: true, qr, gig, tokenCode };
}

async function connOrPoolInsertQr(gig, employer, actionType, tokenHash, tokenCode, expiresAt, lockedPayment, targetWorkerId = null) {
  const res = await pool.query(
    'INSERT INTO qr_tokens (gig_id, employer_id, action_type, token_hash, token_code, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
    [gig.id, employer.id, actionType, tokenHash, tokenCode, expiresAt]
  );
  if (res[0]?.insertId) {
    if (lockedPayment) {
      await pool.query('UPDATE qr_tokens SET payment_id = ?, escrow_verified = 1 WHERE id = ?', [
        lockedPayment.id,
        res[0].insertId,
      ]);
    }
    await pool.query('UPDATE qr_tokens SET target_worker_id = ?, app_scanner_required = 1 WHERE id = ?', [
      targetWorkerId || null,
      res[0].insertId,
    ]);
  }
  return res;
}

// POST /api/attendance/qr/generate (Employer creates gig-specific expiring QR token)
router.post('/qr/generate', requireRole('employer'), async (req, res, next) => {
  try {
    const employer = await resolveEmployer(req.user.id);
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const { gigId, workerId, actionType = 'punch_in', ttlMinutes = 15, ttlSeconds, requireEscrow = false } = req.body || {};
    if (!gigId) return res.status(400).json({ ok: false, error: 'gigId is required.' });
    if (!['punch_in', 'punch_out'].includes(actionType)) {
      return res.status(400).json({ ok: false, error: 'actionType must be punch_in or punch_out.' });
    }

    const [gigRows] = await pool.query(
      'SELECT id, employer_id, title, status, shift_date, start_time, end_time FROM gigs WHERE id = ? AND employer_id = ? LIMIT 1',
      [Number(gigId), employer.id]
    );
    const gig = gigRows[0];
    if (!gig) return res.status(404).json({ ok: false, error: 'Gig not found for this employer.' });
    if (gig.status === 'closed' || gig.status === 'rejected') {
      return res.status(400).json({ ok: false, error: 'Cannot generate attendance QR for a closed or rejected gig.' });
    }

    const hiredWorkers = await getHiredWorkersForGig(gig.id);
    if (!hiredWorkers.length) {
      return res.status(400).json({
        ok: false,
        error: 'Hire a worker first (review resume/video & click Hire) before generating an attendance QR code.',
      });
    }

    let targetWorker = null;
    if (workerId) {
      targetWorker = hiredWorkers.find((w) => Number(w.worker_id) === Number(workerId)) || null;
      if (!targetWorker) {
        return res.status(400).json({
          ok: false,
          error: 'Selected worker is not hired on this gig. Only hired workers can get a unique QR.',
        });
      }
    } else if (hiredWorkers.length === 1) {
      targetWorker = hiredWorkers[0];
    } else {
      return res.status(400).json({
        ok: false,
        error: 'Multiple workers are hired on this gig. Please select which hired worker this unique QR belongs to.',
      });
    }

    const [lockedPayRows] = await pool.query(
      "SELECT id, status, gross_amount FROM payments WHERE gig_id = ? AND employer_id = ? AND status IN ('locked', 'release_pending') ORDER BY id DESC LIMIT 1",
      [gig.id, employer.id]
    );
    const lockedPayment = lockedPayRows[0] || null;
    if (requireEscrow && !lockedPayment) {
      return res.status(400).json({
        ok: false,
        error: 'Please pre-pay and lock escrow funds via Razorpay before activating the shift QR scanner.',
      });
    }

    let durationMs = Number(ttlMinutes) * 60 * 1000;
    if (ttlSeconds !== undefined && ttlSeconds !== null && ttlSeconds !== '') {
      const sec = Number(ttlSeconds);
      if (!Number.isFinite(sec) || sec < 1 || sec > 86400) {
        return res.status(400).json({ ok: false, error: 'ttlSeconds must be between 1 and 86400.' });
      }
      durationMs = sec * 1000;
    } else if (!Number.isFinite(durationMs) || durationMs < 60000 || durationMs > 86400000) {
      return res.status(400).json({ ok: false, error: 'ttlMinutes must be between 1 and 1440.' });
    }

    const tag = actionType === 'punch_out' ? 'OUT' : 'IN';
    const tokenCode = `WBQR-${gig.id}-${tag}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const tokenHash = hashSha256(tokenCode);
    const expiresAt = new Date(Date.now() + durationMs);

    const [ins] = await connOrPoolInsertQr(
      gig,
      employer,
      actionType,
      tokenHash,
      tokenCode,
      expiresAt,
      lockedPayment,
      targetWorker.worker_id
    );

    await logAttendanceEvent({
      qrTokenId: ins.insertId,
      gigId: gig.id,
      workerId: targetWorker.worker_id,
      eventType: 'token_generated',
      details: `Generated unique ${actionType} QR for ${targetWorker.full_name} on ${gig.title}${lockedPayment ? ' (Escrow Locked)' : ''}`,
    });

    if (targetWorker.user_id) {
      await createNotification(pool, {
        userId: targetWorker.user_id,
        role: 'worker',
        gigId: gig.id,
        notifType: 'qr_ready',
        title: `Unique ${actionType === 'punch_out' ? 'Punch-Out' : 'Punch-In'} QR Ready`,
        message: `${employer.company_name} generated your personal ${actionType.replace('_', '-')} QR for "${gig.title}". Open WorkBridge In-App QR Scanner to scan.`,
        actionTab: 'attendance',
      }).catch(() => {});
    }

    const qrPayload = buildQrPayload(gig.id, actionType, tokenCode, targetWorker.worker_id);
    const qrSvg = await generateQrSvg(qrPayload);

    res.status(201).json({
      ok: true,
      message: `Unique ${actionType.replace('_', '-')} QR generated for ${targetWorker.full_name} (${gig.title}).`,
      qrToken: {
        id: ins.insertId,
        gig_id: gig.id,
        gig_title: gig.title,
        employer_id: employer.id,
        target_worker_id: targetWorker.worker_id,
        target_worker_name: targetWorker.full_name,
        app_scanner_required: 1,
        payment_id: lockedPayment?.id || null,
        escrow_verified: lockedPayment ? 1 : 0,
        action_type: actionType,
        token_code: tokenCode,
        qr_payload: qrPayload,
        qr_svg: qrSvg,
        expires_at: expiresAt.toISOString(),
        is_revoked: 0,
        used_at: null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/qr/:tokenId/revoke
router.post('/qr/:tokenId/revoke', requireRole('employer'), async (req, res, next) => {
  try {
    const employer = await resolveEmployer(req.user.id);
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [rows] = await pool.query('SELECT * FROM qr_tokens WHERE id = ? AND employer_id = ? LIMIT 1', [
      Number(req.params.tokenId),
      employer.id,
    ]);
    const tok = rows[0];
    if (!tok) return res.status(404).json({ ok: false, error: 'QR token not found.' });
    if (tok.used_at) return res.status(400).json({ ok: false, error: 'Token was already used.' });

    await pool.query('UPDATE qr_tokens SET is_revoked = 1 WHERE id = ? AND employer_id = ? AND used_at IS NULL', [
      tok.id,
      employer.id,
    ]);

    await logAttendanceEvent({
      qrTokenId: tok.id,
      gigId: tok.gig_id,
      workerId: null,
      eventType: 'token_revoked',
      details: `Employer revoked ${tok.action_type} QR token #${tok.id}`,
    });

    res.json({ ok: true, message: 'QR token revoked successfully.' });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/punch-in (Worker scans punch-in QR token)
router.post('/punch-in', requireRole('worker'), async (req, res, next) => {
  let conn;
  try {
    const worker = await resolveWorker(req.user.id);
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const { token, gigId, scanSource = 'in_app_scanner', notes = null } = req.body || {};
    const check = await validateScannedToken(token, 'punch_in', worker.id, gigId, scanSource);
    if (!check.ok) {
      return res.status(check.status).json({ ok: false, error: check.error });
    }

    const { qr, gig } = check;

    const [openAttRows] = await pool.query(
      "SELECT * FROM attendance WHERE gig_id = ? AND worker_id = ? AND status = 'checked_in' LIMIT 1",
      [gig.id, worker.id]
    );
    if (openAttRows[0]) {
      await logAttendanceEvent({
        attendanceId: openAttRows[0].id,
        qrTokenId: qr.id,
        gigId: gig.id,
        workerId: worker.id,
        eventType: 'invalid_attempt',
        details: 'Blocked duplicate punch-in while already checked in',
      });
      return res.status(409).json({ ok: false, error: 'You are already punched in for this shift.' });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [consumeRes] = await conn.query(
      'UPDATE qr_tokens SET used_at = NOW(), used_by_worker_id = ? WHERE id = ? AND used_at IS NULL AND is_revoked = 0',
      [worker.id, qr.id]
    );
    if (!consumeRes || consumeRes.affectedRows !== 1) {
      await conn.rollback();
      return res.status(409).json({ ok: false, error: 'QR token was already consumed.' });
    }

    const [attIns] = await conn.query(
      "INSERT INTO attendance (gig_id, employer_id, worker_id, punch_in_token_id, punch_in_at, status, shift_notes) VALUES (?, ?, ?, ?, NOW(), 'checked_in', ?)",
      [gig.id, gig.employer_id, worker.id, qr.id, notes ? String(notes).slice(0, 255) : null]
    );

    const [srIns] = await conn.query(
      "INSERT INTO shift_records (attendance_id, gig_id, employer_id, worker_id, scheduled_date, scheduled_start, scheduled_end, actual_minutes, shift_status) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'in_progress')",
      [
        attIns.insertId,
        gig.id,
        gig.employer_id,
        worker.id,
        gig.shift_date || null,
        gig.start_time || null,
        gig.end_time || null,
      ]
    );

    await conn.query(
      "INSERT INTO attendance_logs (attendance_id, qr_token_id, gig_id, worker_id, event_type, details) VALUES (?, ?, ?, ?, 'punch_in', ?)",
      [attIns.insertId, qr.id, gig.id, worker.id, `${worker.full_name} punched in for ${gig.title}`]
    );

    const shiftId = await syncShiftFromPunchIn(conn, {
      attendanceId: attIns.insertId,
      gig,
      employerId: gig.employer_id,
      workerId: worker.id,
      punchInAt: new Date(),
    });

    await conn.commit();

    const [shiftInfoRows] = await pool.query('SELECT scheduled_hours, planned_end_at FROM shifts WHERE id = ? LIMIT 1', [
      shiftId,
    ]);
    const shiftInfo = shiftInfoRows[0] || {};
    const hrsLabel = Number(shiftInfo.scheduled_hours || 4);

    const [empRows] = await pool.query('SELECT user_id, company_name FROM employers WHERE id = ? LIMIT 1', [
      gig.employer_id,
    ]);
    await createNotification(pool, {
      userId: req.user.id,
      role: 'worker',
      gigId: gig.id,
      shiftId,
      notifType: 'shift_started',
      title: `Punch-In Recorded — ${hrsLabel}h Shift Timer Started`,
      message: `You punched in for "${gig.title}" (${empRows[0]?.company_name || 'Employer'}). Live ${hrsLabel}h countdown is running — you'll get an alarm notification when work ends.`,
      actionTab: 'attendance',
    }).catch(() => {});
    if (empRows[0]?.user_id) {
      await createNotification(pool, {
        userId: empRows[0].user_id,
        role: 'employer',
        gigId: gig.id,
        shiftId,
        notifType: 'shift_started',
        title: `${worker.full_name} Punched In (${hrsLabel}h Timer Active)`,
        message: `${worker.full_name} scanned their unique QR for "${gig.title}". You will both receive an alert when the ${hrsLabel}h work timer finishes.`,
        actionTab: 'shifts',
      }).catch(() => {});
    }

    res.status(201).json({
      ok: true,
      message: `Punch-in recorded for ${gig.title}. Live ${hrsLabel}h shift timer started!`,
      attendance: {
        id: attIns.insertId,
        gig_id: gig.id,
        gig_title: gig.title,
        worker_id: worker.id,
        status: 'checked_in',
        punch_in_at: new Date().toISOString(),
        scheduled_hours: hrsLabel,
        planned_end_at: shiftInfo.planned_end_at || null,
      },
      scheduledHours: hrsLabel,
      plannedEndAt: shiftInfo.planned_end_at || null,
      shiftRecordId: srIns.insertId,
      shiftId,
    });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/attendance/punch-out (Worker scans punch-out QR token)
router.post('/punch-out', requireRole('worker'), async (req, res, next) => {
  let conn;
  try {
    const worker = await resolveWorker(req.user.id);
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const { token, gigId, scanSource = 'in_app_scanner', notes = null } = req.body || {};
    const check = await validateScannedToken(token, 'punch_out', worker.id, gigId, scanSource);
    if (!check.ok) {
      return res.status(check.status).json({ ok: false, error: check.error });
    }

    const { qr, gig } = check;

    const [openAttRows] = await pool.query(
      "SELECT * FROM attendance WHERE gig_id = ? AND worker_id = ? AND status = 'checked_in' LIMIT 1",
      [gig.id, worker.id]
    );
    const activeAtt = openAttRows[0];
    if (!activeAtt) {
      await logAttendanceEvent({
        qrTokenId: qr.id,
        gigId: gig.id,
        workerId: worker.id,
        eventType: 'invalid_attempt',
        details: 'Blocked punch-out without active check-in session',
      });
      return res.status(400).json({ ok: false, error: 'No active punch-in found for this gig shift. Punch in first.' });
    }

    const punchInMs = new Date(activeAtt.punch_in_at).getTime();
    const actualMinutes = Number.isFinite(punchInMs)
      ? Math.max(1, Math.round((Date.now() - punchInMs) / 60000))
      : 1;

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [consumeRes] = await conn.query(
      'UPDATE qr_tokens SET used_at = NOW(), used_by_worker_id = ? WHERE id = ? AND used_at IS NULL AND is_revoked = 0',
      [worker.id, qr.id]
    );
    if (!consumeRes || consumeRes.affectedRows !== 1) {
      await conn.rollback();
      return res.status(409).json({ ok: false, error: 'QR token was already consumed.' });
    }

    await conn.query(
      "UPDATE attendance SET punch_out_token_id = ?, punch_out_at = NOW(), status = 'checked_out', shift_notes = COALESCE(?, shift_notes) WHERE id = ?",
      [qr.id, notes ? String(notes).slice(0, 255) : null, activeAtt.id]
    );

    await conn.query(
      "UPDATE shift_records SET actual_minutes = ?, shift_status = 'completed' WHERE attendance_id = ?",
      [actualMinutes, activeAtt.id]
    );

    await conn.query(
      "INSERT INTO attendance_logs (attendance_id, qr_token_id, gig_id, worker_id, event_type, details) VALUES (?, ?, ?, ?, 'punch_out', ?)",
      [activeAtt.id, qr.id, gig.id, worker.id, `${worker.full_name} punched out for ${gig.title} (${actualMinutes} mins)`]
    );

    const shiftSummary = await syncShiftFromPunchOut(conn, {
      attendanceId: activeAtt.id,
      punchOutAt: new Date(),
      actualMinutes,
    });

    const escrowReleased = await paymentRoutes.releaseEscrowPaymentOnPunchOut(conn, {
      gigId: gig.id,
      workerId: worker.id,
      shiftSummary,
    });

    await conn.commit();

    const [empRows] = await pool.query('SELECT user_id, company_name FROM employers WHERE id = ? LIMIT 1', [
      gig.employer_id,
    ]);
    const employerCompany = empRows[0]?.company_name || 'Employer';
    const releaseText = escrowReleased.released
      ? `₹${escrowReleased.netWorkerAmount} has been automatically released from Escrow to your Wallet.`
      : 'Your work shift has been logged.';

    await createNotification(pool, {
      userId: req.user.id,
      role: 'worker',
      gigId: gig.id,
      shiftId: shiftSummary?.shiftId || null,
      notifType: 'work_completed_rating',
      title: `Thank You! Work Completed & Payment Processed — Please Rate ${employerCompany}`,
      message: `Thank you for completing "${gig.title}"! ${releaseText} Share your Star & Return Rating for ${employerCompany}.`,
      actionTab: 'vlogs',
    }).catch(() => {});

    if (empRows[0]?.user_id) {
      await createNotification(pool, {
        userId: empRows[0].user_id,
        role: 'employer',
        gigId: gig.id,
        shiftId: shiftSummary?.shiftId || null,
        notifType: 'work_completed_rating',
        title: `Work Completed! Thank You & Rate ${worker.full_name}`,
        message: `Thank you for using WorkBridge! ${worker.full_name} completed "${gig.title}" (${actualMinutes} min)${escrowReleased.released ? ` and ₹${escrowReleased.netWorkerAmount} released automatically` : ''}. Please give a Star & Return Rating.`,
        actionTab: 'ratings',
      }).catch(() => {});
    }

    res.json({
      ok: true,
      message: escrowReleased.released
        ? `Thank you for completing your work! Punch-out recorded (${actualMinutes} min) & ₹${escrowReleased.netWorkerAmount} released automatically from escrow! Please rate your employer.`
        : `Thank you for completing "${gig.title}"! Punch-out recorded (${actualMinutes} min). Please leave a rating.`,
      attendance: {
        id: activeAtt.id,
        gig_id: gig.id,
        gig_title: gig.title,
        worker_id: worker.id,
        status: 'checked_out',
        punch_in_at: activeAtt.punch_in_at,
        punch_out_at: new Date().toISOString(),
        actual_minutes: actualMinutes,
      },
      shiftSummary,
      escrowReleased,
      promptRatings: true,
      ratingTarget: {
        gigId: gig.id,
        gigTitle: gig.title,
        employerId: gig.employer_id,
        employerUserId: empRows[0]?.user_id || null,
        employerName: employerCompany,
      },
    });
  } catch (err) {
    if (conn) {
      try {
        await conn.rollback();
      } catch (_) {}
    }
    next(err);
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/attendance/external-scan-block (Security block if scanned by normal phone camera / outside browser)
router.get('/external-scan-block', (req, res) => {
  res.status(403).json({
    ok: false,
    error: 'Security Warning: External phone cameras and outside browsers cannot verify attendance. Open WorkBridge Worker App -> In-App QR Scanner.',
  });
});

// POST /api/attendance/shifts/:shiftId/complete-timer (Simulate / mark scheduled work hours elapsed -> fires dual Alarm & Punch-Out QR notifications)
router.post('/shifts/:shiftId/complete-timer', requireRole('worker', 'employer'), async (req, res, next) => {
  try {
    const shiftId = Number(req.params.shiftId);
    const [rows] = await pool.query('SELECT * FROM shifts WHERE id = ? LIMIT 1', [shiftId]);
    const shift = rows[0];
    if (!shift) return res.status(404).json({ ok: false, error: 'Active shift not found.' });

    if (req.user.role === 'worker') {
      const worker = await resolveWorker(req.user.id);
      if (!worker || Number(worker.id) !== Number(shift.worker_id)) {
        return res.status(403).json({ ok: false, error: 'You do not own this shift.' });
      }
    } else if (req.user.role === 'employer') {
      const employer = await resolveEmployer(req.user.id);
      if (!employer || Number(employer.id) !== Number(shift.employer_id)) {
        return res.status(403).json({ ok: false, error: 'You do not own this shift.' });
      }
    }

    await pool.query('UPDATE shifts SET planned_end_at = NOW() WHERE id = ?', [shift.id]);
    const triggered = await checkAndTriggerCompletedShiftNotifications(req.user.id, req.user.role);

    return res.json({
      ok: true,
      shiftId: shift.id,
      triggeredCount: triggered.length,
      message: 'Work duration complete! Completion alarm & Punch-Out QR notifications sent to both Worker and Employer.',
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/attendance/worker/history
router.get('/worker/history', requireRole('worker'), async (req, res, next) => {
  try {
    const worker = await resolveWorker(req.user.id);
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const [[history], [logs], [acceptedApps], [activeAgreements]] = await Promise.all([
      pool.query(
        'SELECT a.*, g.title AS gig_title, g.location_city, g.shift_date, g.start_time, g.end_time, e.company_name, sr.actual_minutes, sr.shift_status FROM attendance a JOIN gigs g ON g.id = a.gig_id JOIN employers e ON e.id = a.employer_id LEFT JOIN shift_records sr ON sr.attendance_id = a.id WHERE a.worker_id = ? ORDER BY a.punch_in_at DESC, a.id DESC',
        [worker.id]
      ),
      pool.query(
        'SELECT al.*, g.title AS gig_title FROM attendance_logs al LEFT JOIN gigs g ON g.id = al.gig_id WHERE al.worker_id = ? ORDER BY al.created_at DESC, al.id DESC LIMIT 50',
        [worker.id]
      ),
      pool.query(
        "SELECT g.id AS gig_id, g.title, g.location_city, g.shift_date, g.start_time, g.end_time, g.status AS gig_status, e.company_name FROM gig_applications ga JOIN gigs g ON g.id = ga.gig_id JOIN employers e ON e.id = g.employer_id WHERE ga.worker_id = ? AND ga.status = 'accepted' ORDER BY ga.id DESC",
        [worker.id]
      ),
      pool.query(
        "SELECT g.id AS gig_id, g.title, g.location_city, g.shift_date, g.start_time, g.end_time, g.status AS gig_status, e.company_name FROM gig_agreements ag JOIN gigs g ON g.id = ag.gig_id JOIN employers e ON e.id = ag.employer_id WHERE ag.worker_id = ? AND ag.status = 'active' ORDER BY ag.id DESC",
        [worker.id]
      ),
    ]);

    const hiredMap = new Map();
    [...acceptedApps, ...activeAgreements].forEach((row) => {
      if (!hiredMap.has(row.gig_id)) hiredMap.set(row.gig_id, row);
    });

    const activeShifts = history.filter((h) => h.status === 'checked_in');
    const completedShifts = history.filter((h) => h.status !== 'checked_in');
    const totalMinutesWorked = history.reduce((sum, h) => sum + Number(h.actual_minutes || 0), 0);

    res.json({
      ok: true,
      summary: {
        activeShifts: activeShifts.length,
        completedShifts: completedShifts.length,
        totalMinutesWorked,
        assignedGigs: hiredMap.size,
      },
      hiredGigs: Array.from(hiredMap.values()),
      activeShifts,
      history,
      logs,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/attendance/employer/records
router.get('/employer/records', requireRole('employer'), async (req, res, next) => {
  try {
    const employer = await resolveEmployer(req.user.id);
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [[tokens], [records], [logs]] = await Promise.all([
      pool.query(
        'SELECT qt.*, g.title AS gig_title FROM qr_tokens qt JOIN gigs g ON g.id = qt.gig_id WHERE qt.employer_id = ? ORDER BY qt.created_at DESC, qt.id DESC LIMIT 30',
        [employer.id]
      ),
      pool.query(
        'SELECT a.*, g.title AS gig_title, w.full_name AS worker_name, w.primary_skill, sr.actual_minutes, sr.shift_status FROM attendance a JOIN gigs g ON g.id = a.gig_id JOIN workers w ON w.id = a.worker_id LEFT JOIN shift_records sr ON sr.attendance_id = a.id WHERE a.employer_id = ? ORDER BY a.punch_in_at DESC, a.id DESC LIMIT 60',
        [employer.id]
      ),
      pool.query(
        'SELECT al.*, g.title AS gig_title, w.full_name AS worker_name FROM attendance_logs al JOIN gigs g ON g.id = al.gig_id LEFT JOIN workers w ON w.id = al.worker_id WHERE g.employer_id = ? ORDER BY al.created_at DESC, al.id DESC LIMIT 50',
        [employer.id]
      ),
    ]);

    const now = Date.now();
    const [allWorkers] = await pool.query('SELECT id, full_name FROM workers');
    const workerNameMap = new Map((allWorkers || []).map((w) => [Number(w.id), w.full_name]));

    const enrichedTokens = await Promise.all(
      tokens.map(async (t) => {
        const expired = new Date(t.expires_at).getTime() <= now;
        const tokenStatus = t.used_at
          ? 'used'
          : Number(t.is_revoked) === 1
            ? 'revoked'
            : expired
              ? 'expired'
              : 'active';
        const qrPayload = buildQrPayload(t.gig_id, t.action_type, t.token_code, t.target_worker_id || null);
        const qrSvg = await generateQrSvg(qrPayload);
        return {
          ...t,
          target_worker_name: t.target_worker_id
            ? workerNameMap.get(Number(t.target_worker_id)) || `Worker #${t.target_worker_id}`
            : null,
          token_status: tokenStatus,
          qr_payload: qrPayload,
          qr_svg: qrSvg,
        };
      })
    );

    res.json({
      ok: true,
      summary: {
        activeTokens: enrichedTokens.filter((t) => t.token_status === 'active').length,
        checkedInNow: records.filter((r) => r.status === 'checked_in').length,
        completedShifts: records.filter((r) => r.status !== 'checked_in').length,
        totalMinutesWorked: records.reduce((s, r) => s + Number(r.actual_minutes || 0), 0),
      },
      tokens: enrichedTokens,
      records,
      logs,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
