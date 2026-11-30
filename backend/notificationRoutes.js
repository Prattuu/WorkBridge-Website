const express = require('express');
const { pool } = require('./db');
const { requireAuth } = require('./authRoutes');

const router = express.Router();

async function createNotification(
  executor,
  { userId, role, gigId = null, shiftId = null, notifType, title, message, actionTab = null }
) {
  if (!userId || !notifType || !title) return null;
  const conn = executor || pool;
  const [res] = await conn.query(
    'INSERT INTO notifications (user_id, role, gig_id, shift_id, notif_type, title, message, action_tab, is_read) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)',
    [userId, role || 'worker', gigId, shiftId, notifType, String(title).slice(0, 180), String(message || '').slice(0, 500), actionTab]
  );
  return res.insertId || null;
}

async function notificationExists(userId, shiftId, notifType) {
  const [rows] = await pool.query(
    'SELECT id FROM notifications WHERE user_id = ? AND shift_id = ? AND notif_type = ? LIMIT 1',
    [userId, shiftId, notifType]
  );
  return rows.length > 0;
}

async function checkAndTriggerCompletedShiftNotifications(userId, role) {
  if (!userId) return [];
  const triggered = [];
  let actorWorkerId = null;
  let actorEmployerId = null;

  if (role === 'worker') {
    const [wRows] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [userId]);
    actorWorkerId = wRows[0]?.id || null;
  } else if (role === 'employer') {
    const [eRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [userId]);
    actorEmployerId = eRows[0]?.id || null;
  }

  let shiftRows = [];
  if (actorWorkerId) {
    const [rows] = await pool.query('SELECT * FROM shifts WHERE worker_id = ? AND status = ? ORDER BY id DESC', [
      actorWorkerId,
      'active',
    ]);
    shiftRows = rows;
  } else if (actorEmployerId) {
    const [rows] = await pool.query('SELECT * FROM shifts WHERE employer_id = ? AND status = ? ORDER BY id DESC', [
      actorEmployerId,
      'active',
    ]);
    shiftRows = rows;
  } else {
    return triggered;
  }

  const nowMs = Date.now();
  for (const shift of shiftRows) {
    if (!shift.planned_end_at) continue;
    const endMs = new Date(shift.planned_end_at).getTime();
    if (!Number.isFinite(endMs) || endMs > nowMs) continue;

    const [gigRows] = await pool.query('SELECT id, title FROM gigs WHERE id = ? LIMIT 1', [shift.gig_id]);
    const [workerRows] = await pool.query('SELECT id, user_id, full_name FROM workers WHERE id = ? LIMIT 1', [
      shift.worker_id,
    ]);
    const [empRows] = await pool.query('SELECT id, user_id, company_name FROM employers WHERE id = ? LIMIT 1', [
      shift.employer_id,
    ]);

    const gigTitle = gigRows[0]?.title || `Gig #${shift.gig_id}`;
    const worker = workerRows[0];
    const employer = empRows[0];
    const hrsLabel = Number(shift.scheduled_hours || 4);

    if (worker && !(await notificationExists(worker.user_id, shift.id, 'shift_time_complete'))) {
      await createNotification(pool, {
        userId: worker.user_id,
        role: 'worker',
        gigId: shift.gig_id,
        shiftId: shift.id,
        notifType: 'shift_time_complete',
        title: `Shift Time Over (${hrsLabel}h) — Scan Punch-Out QR`,
        message: `Your scheduled ${hrsLabel}h shift for "${gigTitle}" is complete! Scan the Employer's Punch-Out QR inside the WorkBridge scanner to release escrow payment automatically.`,
        actionTab: 'attendance',
      });
      triggered.push({ shiftId: shift.id, userId: worker.user_id, role: 'worker' });
    }

    if (employer && !(await notificationExists(employer.user_id, shift.id, 'shift_time_complete'))) {
      await createNotification(pool, {
        userId: employer.user_id,
        role: 'employer',
        gigId: shift.gig_id,
        shiftId: shift.id,
        notifType: 'shift_time_complete',
        title: `Work Time Complete — Show Punch-Out QR (${worker?.full_name || 'Worker'})`,
        message: `${worker?.full_name || 'Worker'} completed ${hrsLabel}h on "${gigTitle}". Generate & show their Punch-Out QR so escrow pays out automatically.`,
        actionTab: 'qr',
      });
      triggered.push({ shiftId: shift.id, userId: employer.user_id, role: 'employer' });
    }
  }

  return triggered;
}

// GET /api/notifications
router.get('/', requireAuth, async (req, res, next) => {
  try {
    await checkAndTriggerCompletedShiftNotifications(req.user.id, req.user.role).catch(() => {});
    const limit = Math.max(5, Math.min(50, Number(req.query.limit) || 25));
    const [notifications] = await pool.query(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT ?',
      [req.user.id, limit]
    );
    const unreadCount = notifications.filter((n) => !Number(n.is_read)).length;
    return res.json({
      ok: true,
      unreadCount,
      notifications,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/notifications/read-all
router.post('/read-all', requireAuth, async (req, res, next) => {
  try {
    await pool.query('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [req.user.id]);
    return res.json({ ok: true, message: 'All notifications marked as read.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/notifications/:id/read
router.post('/:id/read', requireAuth, async (req, res, next) => {
  try {
    await pool.query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [
      Number(req.params.id),
      req.user.id,
    ]);
    return res.json({ ok: true, message: 'Notification marked as read.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = {
  router,
  createNotification,
  checkAndTriggerCompletedShiftNotifications,
};
