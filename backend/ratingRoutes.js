const express = require('express');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');

const router = express.Router();

function computeSummary(rows) {
  const list = rows || [];
  if (!list.length) {
    return {
      totalReviews: 0,
      avgStarRating: 0,
      avgReturnRating: 0,
      returnPercent: 0,
    };
  }
  const total = list.length;
  const starSum = list.reduce((acc, r) => acc + Number(r.star_rating || 0), 0);
  const retSum = list.reduce((acc, r) => acc + Number(r.return_rating || 0), 0);
  const yesCount = list.filter((r) => Number(r.would_return) === 1).length;
  return {
    totalReviews: total,
    avgStarRating: Math.round((starSum / total) * 10) / 10,
    avgReturnRating: Math.round((retSum / total) * 10) / 10,
    returnPercent: Math.round((yesCount / total) * 100),
  };
}

async function getRatingSummaryMap(targetRole, profileIds) {
  const cleanIds = Array.from(new Set((profileIds || []).map(Number).filter((n) => Number.isFinite(n) && n > 0)));
  const map = new Map();
  if (!cleanIds.length) return map;

  const col = targetRole === 'employer' ? 'employer_id' : 'worker_id';
  const ph = cleanIds.map(() => '?').join(', ');
  const [rows] = await pool.query(
    `SELECT ${col} AS profile_id, star_rating, return_rating, would_return
     FROM work_ratings
     WHERE target_role = ? AND ${col} IN (${ph})`,
    [targetRole, ...cleanIds]
  );

  const grouped = new Map();
  (rows || []).forEach((r) => {
    if (!grouped.has(r.profile_id)) grouped.set(r.profile_id, []);
    grouped.get(r.profile_id).push(r);
  });

  grouped.forEach((items, id) => {
    map.set(Number(id), computeSummary(items));
  });
  return map;
}

// POST /api/ratings (Submit mutual Star Rating + Return Rating after completed gig/shift)
router.post('/', requireRole('worker', 'employer'), async (req, res, next) => {
  const { gigId, attendanceId = null, starRating, returnRating, wouldReturn, reviewText = '' } = req.body || {};

  const parsedGigId = Number(gigId);
  const stars = Math.round(Number(starRating));
  const retScore =
    returnRating !== undefined && returnRating !== null && returnRating !== ''
      ? Math.round(Number(returnRating))
      : wouldReturn === false || wouldReturn === 0 || wouldReturn === '0'
        ? 2
        : 5;
  const wouldRetFlag =
    wouldReturn !== undefined && wouldReturn !== null
      ? wouldReturn === true || wouldReturn === 1 || wouldReturn === '1' || wouldReturn === 'true'
        ? 1
        : 0
      : retScore >= 3
        ? 1
        : 0;

  if (!Number.isFinite(parsedGigId) || parsedGigId <= 0) {
    return res.status(400).json({ ok: false, error: 'Valid gigId is required to submit a rating.' });
  }
  if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
    return res.status(400).json({ ok: false, error: 'Star Rating must be between 1 and 5.' });
  }
  if (!Number.isFinite(retScore) || retScore < 1 || retScore > 5) {
    return res.status(400).json({ ok: false, error: 'Return Rating must be between 1 and 5.' });
  }

  try {
    const [gigRows] = await pool.query(
      `SELECT g.id, g.title, g.employer_id, e.user_id AS employer_user_id, e.company_name
       FROM gigs g
       INNER JOIN employers e ON e.id = g.employer_id
       WHERE g.id = ? LIMIT 1`,
      [parsedGigId]
    );
    const gig = gigRows[0];
    if (!gig) {
      return res.status(404).json({ ok: false, error: 'Gig not found.' });
    }

    let workerId = null;
    let workerUserId = null;
    let employerId = gig.employer_id;
    let employerUserId = gig.employer_user_id;
    let resolvedAttendanceId = attendanceId ? Number(attendanceId) : null;

    if (req.user.role === 'worker') {
      const [wRows] = await pool.query('SELECT id, user_id, full_name FROM workers WHERE user_id = ? LIMIT 1', [
        req.user.id,
      ]);
      const worker = wRows[0];
      if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });
      workerId = worker.id;
      workerUserId = worker.user_id;
    } else {
      const targetWorkerId = Number(req.body?.workerId || 0);
      const [eRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
      if (!eRows[0] || Number(eRows[0].id) !== Number(gig.employer_id)) {
        return res.status(403).json({ ok: false, error: 'You do not own this gig.' });
      }
      if (targetWorkerId) {
        const [wRows] = await pool.query('SELECT id, user_id FROM workers WHERE id = ? LIMIT 1', [targetWorkerId]);
        if (!wRows[0]) return res.status(404).json({ ok: false, error: 'Worker not found.' });
        workerId = wRows[0].id;
        workerUserId = wRows[0].user_id;
      } else {
        const [attRows] = await pool.query(
          "SELECT a.worker_id, w.user_id, a.id AS att_id FROM attendance a JOIN workers w ON w.id = a.worker_id WHERE a.gig_id = ? AND a.status IN ('checked_out', 'verified') ORDER BY a.id DESC LIMIT 1",
          [gig.id]
        );
        if (!attRows[0]) {
          return res.status(400).json({ ok: false, error: 'No completed worker shift found for this gig yet.' });
        }
        workerId = attRows[0].worker_id;
        workerUserId = attRows[0].user_id;
        resolvedAttendanceId = resolvedAttendanceId || attRows[0].att_id;
      }
    }

    // Confirm completed shift, payout, or active/hired gig engagement between this worker and employer
    const [[attCheck], [payCheck], [hireCheck], [agCheck]] = await Promise.all([
      pool.query(
        "SELECT id FROM attendance WHERE gig_id = ? AND worker_id = ? AND status IN ('checked_in', 'checked_out', 'verified') ORDER BY id DESC LIMIT 1",
        [gig.id, workerId]
      ),
      pool.query(
        "SELECT wp.id FROM worker_payouts wp JOIN payments p ON p.id = wp.payment_id WHERE p.gig_id = ? AND wp.worker_id = ? AND wp.status = 'paid' LIMIT 1",
        [gig.id, workerId]
      ),
      pool.query(
        "SELECT id FROM gig_applications WHERE gig_id = ? AND worker_id = ? AND status = 'accepted' LIMIT 1",
        [gig.id, workerId]
      ),
      pool.query(
        "SELECT id FROM gig_agreements WHERE gig_id = ? AND worker_id = ? AND status IN ('active', 'completed') LIMIT 1",
        [gig.id, workerId]
      ),
    ]);

    if (!attCheck[0] && !payCheck[0] && !hireCheck[0] && !agCheck[0]) {
      return res.status(400).json({
        ok: false,
        error: 'You can rate after hiring a worker or completing a shift.',
      });
    }
    resolvedAttendanceId = resolvedAttendanceId || attCheck[0]?.id || null;

    const targetUserId = req.user.role === 'worker' ? employerUserId : workerUserId;
    const targetRole = req.user.role === 'worker' ? 'employer' : 'worker';
    const cleanReview = reviewText ? String(reviewText).trim().slice(0, 400) : null;

    const [existingRows] = await pool.query(
      'SELECT id FROM work_ratings WHERE gig_id = ? AND rater_user_id = ? AND target_user_id = ? LIMIT 1',
      [gig.id, req.user.id, targetUserId]
    );

    let ratingId;
    if (existingRows[0]) {
      ratingId = existingRows[0].id;
      await pool.query(
        `UPDATE work_ratings
         SET star_rating = ?, return_rating = ?, would_return = ?, review_text = ?, attendance_id = COALESCE(?, attendance_id)
         WHERE id = ?`,
        [stars, retScore, wouldRetFlag, cleanReview, resolvedAttendanceId, ratingId]
      );
    } else {
      const [ins] = await pool.query(
        `INSERT INTO work_ratings (gig_id, attendance_id, rater_user_id, rater_role, target_user_id, target_role, worker_id, employer_id, star_rating, return_rating, would_return, review_text)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          gig.id,
          resolvedAttendanceId,
          req.user.id,
          req.user.role,
          targetUserId,
          targetRole,
          workerId,
          employerId,
          stars,
          retScore,
          wouldRetFlag,
          cleanReview,
        ]
      );
      ratingId = ins.insertId;
    }

    const summaryMap = await getRatingSummaryMap(targetRole, [targetRole === 'employer' ? employerId : workerId]);
    const targetSummary = summaryMap.get(Number(targetRole === 'employer' ? employerId : workerId)) || {
      totalReviews: 1,
      avgStarRating: stars,
      avgReturnRating: retScore,
      returnPercent: wouldRetFlag ? 100 : 0,
    };

    return res.status(existingRows[0] ? 200 : 201).json({
      ok: true,
      message: `Thank you! ${stars}★ Star Rating & ${retScore}/5 Return Rating saved.`,
      rating: {
        id: ratingId,
        gig_id: gig.id,
        star_rating: stars,
        return_rating: retScore,
        would_return: wouldRetFlag,
        review_text: cleanReview,
      },
      targetSummary,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/ratings/my (My received & given ratings + completed shifts waiting for my rating)
router.get('/my', requireRole('worker', 'employer'), async (req, res, next) => {
  try {
    const [receivedRatings] = await pool.query(
      `SELECT wr.*, g.title AS gig_title, w.full_name AS worker_name, e.company_name AS employer_company
       FROM work_ratings wr
       INNER JOIN gigs g ON g.id = wr.gig_id
       INNER JOIN workers w ON w.id = wr.worker_id
       INNER JOIN employers e ON e.id = wr.employer_id
       WHERE wr.target_user_id = ?
       ORDER BY wr.updated_at DESC, wr.id DESC`,
      [req.user.id]
    );

    const [givenRatings] = await pool.query(
      `SELECT wr.*, g.title AS gig_title, w.full_name AS worker_name, e.company_name AS employer_company
       FROM work_ratings wr
       INNER JOIN gigs g ON g.id = wr.gig_id
       INNER JOIN workers w ON w.id = wr.worker_id
       INNER JOIN employers e ON e.id = wr.employer_id
       WHERE wr.rater_user_id = ?
       ORDER BY wr.updated_at DESC, wr.id DESC`,
      [req.user.id]
    );

    let pendingToRate = [];
    if (req.user.role === 'worker') {
      const [wRows] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
      const worker = wRows[0];
      if (worker) {
        const [[completedAtts], [hiredApps]] = await Promise.all([
          pool.query(
            `SELECT a.id AS attendance_id, a.gig_id, a.punch_out_at, g.title AS gig_title,
                    e.id AS employer_id, e.user_id AS employer_user_id, e.company_name, e.contact_name
             FROM attendance a
             INNER JOIN gigs g ON g.id = a.gig_id
             INNER JOIN employers e ON e.id = a.employer_id
             WHERE a.worker_id = ? AND a.status IN ('checked_in', 'checked_out', 'verified')
             ORDER BY a.id DESC`,
            [worker.id]
          ),
          pool.query(
            `SELECT ga.gig_id, g.title AS gig_title, e.id AS employer_id, e.user_id AS employer_user_id, e.company_name, e.contact_name
             FROM gig_applications ga
             INNER JOIN gigs g ON g.id = ga.gig_id
             INNER JOIN employers e ON e.id = g.employer_id
             WHERE ga.worker_id = ? AND ga.status = 'accepted'
             ORDER BY ga.id DESC`,
            [worker.id]
          ),
        ]);
        const ratedGigIds = new Set(givenRatings.map((r) => Number(r.gig_id)));
        const seen = new Set();
        pendingToRate = [...completedAtts, ...hiredApps].filter((item) => {
          if (seen.has(item.gig_id) || ratedGigIds.has(Number(item.gig_id))) return false;
          seen.add(item.gig_id);
          return true;
        });
      }
    } else {
      const [eRows] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
      const employer = eRows[0];
      if (employer) {
        const [[completedAtts], [hiredApps]] = await Promise.all([
          pool.query(
            `SELECT a.id AS attendance_id, a.gig_id, a.punch_out_at, g.title AS gig_title,
                    w.id AS worker_id, w.user_id AS worker_user_id, w.full_name AS worker_name
             FROM attendance a
             INNER JOIN gigs g ON g.id = a.gig_id
             INNER JOIN workers w ON w.id = a.worker_id
             WHERE a.employer_id = ? AND a.status IN ('checked_in', 'checked_out', 'verified')
             ORDER BY a.id DESC`,
            [employer.id]
          ),
          pool.query(
            `SELECT ga.gig_id, g.title AS gig_title, w.id AS worker_id, w.user_id AS worker_user_id, w.full_name AS worker_name
             FROM gig_applications ga
             INNER JOIN gigs g ON g.id = ga.gig_id
             INNER JOIN workers w ON w.id = ga.worker_id
             WHERE g.employer_id = ? AND ga.status = 'accepted'
             ORDER BY ga.id DESC`,
            [employer.id]
          ),
        ]);
        const ratedPairs = new Set(givenRatings.map((r) => `${r.gig_id}:${r.worker_id}`));
        const seen = new Set();
        pendingToRate = [...completedAtts, ...hiredApps].filter((item) => {
          const key = `${item.gig_id}:${item.worker_id}`;
          if (seen.has(key) || ratedPairs.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
    }

    return res.json({
      ok: true,
      receivedSummary: computeSummary(receivedRatings),
      givenSummary: computeSummary(givenRatings),
      receivedRatings,
      givenRatings,
      pendingToRate,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/ratings/summary/:role/:id
router.get('/summary/:role/:id', async (req, res, next) => {
  const role = req.params.role === 'employer' ? 'employer' : req.params.role === 'worker' ? 'worker' : null;
  const profileId = Number(req.params.id);
  if (!role || !Number.isFinite(profileId) || profileId <= 0) {
    return res.status(400).json({ ok: false, error: 'Valid role and profile id are required.' });
  }
  const col = role === 'employer' ? 'employer_id' : 'worker_id';
  try {
    const [rows] = await pool.query(
      `SELECT wr.*, g.title AS gig_title, w.full_name AS worker_name, e.company_name AS employer_company
       FROM work_ratings wr
       INNER JOIN gigs g ON g.id = wr.gig_id
       INNER JOIN workers w ON w.id = wr.worker_id
       INNER JOIN employers e ON e.id = wr.employer_id
       WHERE wr.target_role = ? AND wr.${col} = ?
       ORDER BY wr.id DESC
       LIMIT 20`,
      [role, profileId]
    );
    return res.json({
      ok: true,
      summary: computeSummary(rows),
      reviews: rows,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = {
  router,
  getRatingSummaryMap,
  computeSummary,
};
