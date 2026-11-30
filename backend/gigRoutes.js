const express = require('express');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');
const { createNotification } = require('./notificationRoutes');
const { CORE_CATEGORIES } = require('./skillExtractor');
const { getRatingSummaryMap } = require('./ratingRoutes');

const router = express.Router();

function computeMatchDetails(worker, workerSkills, isAvailable, gig, gigRequirements, videoKeywords = []) {
  const workerTokens = new Set();
  if (worker.primary_skill) {
    String(worker.primary_skill)
      .toLowerCase()
      .split(/[\s,]+/)
      .filter((w) => w.length > 2)
      .forEach((w) => workerTokens.add(w));
  }
  (workerSkills || []).forEach((s) => {
    const clean = String(s.skill_name || '').trim().toLowerCase();
    if (clean) workerTokens.add(clean);
    clean
      .split(/[\s,]+/)
      .filter((w) => w.length > 2)
      .forEach((w) => workerTokens.add(w));
  });
  (videoKeywords || []).forEach((kw) => {
    const clean = String(kw || '').trim().toLowerCase();
    if (clean && clean.length > 2) workerTokens.add(clean);
  });

  const matchedSkills = [];
  const reqSkills = (gigRequirements || []).map((r) => String(r.required_skill || '').trim()).filter(Boolean);

  reqSkills.forEach((reqSkill) => {
    const lowerReq = reqSkill.toLowerCase();
    const hit = Array.from(workerTokens).some(
      (tok) => lowerReq.includes(tok) || tok.includes(lowerReq)
    );
    if (hit) matchedSkills.push(reqSkill);
  });

  let skillScore = 0;
  if (reqSkills.length > 0) {
    skillScore = Math.round((matchedSkills.length / reqSkills.length) * 50);
  } else {
    const haystack = `${gig.title || ''} ${gig.description || ''}`.toLowerCase();
    const hits = Array.from(workerTokens).filter((tok) => haystack.includes(tok));
    skillScore = hits.length > 0 ? 35 : 15;
    matchedSkills.push(...hits.slice(0, 3));
  }

  const availabilityMatch = Boolean(isAvailable) && worker.availability_status !== 'offline';
  const availabilityScore = availabilityMatch ? 30 : 0;

  const sameCity =
    gig.work_mode === 'online' ||
    (worker.city &&
      gig.location_city &&
      String(worker.city).trim().toLowerCase() === String(gig.location_city).trim().toLowerCase());
  const cityScore = sameCity ? 20 : 0;

  return {
    matchScore: Math.min(100, skillScore + availabilityScore + cityScore),
    matchedSkills,
    availabilityMatch,
  };
}

async function attachGigRequirements(gigs) {
  if (!gigs.length) return [];
  const gigIds = gigs.map((g) => g.id);
  const empIds = gigs.map((g) => g.employer_id).filter(Boolean);
  const placeholders = gigIds.map(() => '?').join(', ');
  const [[reqs], empRatings] = await Promise.all([
    pool.query(
      `SELECT * FROM gig_requirements WHERE gig_id IN (${placeholders}) ORDER BY id ASC`,
      gigIds
    ),
    getRatingSummaryMap('employer', empIds).catch(() => new Map()),
  ]);
  const byGig = new Map();
  reqs.forEach((r) => {
    if (!byGig.has(r.gig_id)) byGig.set(r.gig_id, []);
    byGig.get(r.gig_id).push(r);
  });
  return gigs.map((g) => {
    const rating = empRatings.get(Number(g.employer_id)) || {
      totalReviews: 0,
      avgStarRating: 0,
      avgReturnRating: 0,
      returnPercent: 0,
    };
    return {
      ...g,
      requirements: byGig.get(g.id) || [],
      employer_star_rating: rating.avgStarRating,
      employer_return_rating: rating.avgReturnRating,
      employer_return_percent: rating.returnPercent,
      employer_reviews_count: rating.totalReviews,
    };
  });
}

// GET /api/gigs/categories
router.get('/categories', async (req, res, next) => {
  try {
    const [categories] = await pool.query('SELECT * FROM gig_categories WHERE is_active = 1 ORDER BY id ASC');
    return res.json({ ok: true, categories, coreCategories: CORE_CATEGORIES });
  } catch (err) {
    return next(err);
  }
});

// GET /api/gigs (display available gigs with keyword, category, core category, work mode, duration, instant & location filters)
router.get('/', async (req, res, next) => {
  try {
    const {
      q,
      categoryId,
      minWage,
      maxWage,
      location,
      wageType,
      coreCategory,
      workMode,
      durationTag,
      engagementType,
      isInstant,
    } = req.query || {};
    const conditions = ["g.status = 'open'"];
    const params = [];

    if (q && String(q).trim()) {
      const like = `%${String(q).trim()}%`;
      conditions.push('(g.title LIKE ? OR g.description LIKE ?)');
      params.push(like, like);
    }
    if (categoryId) {
      conditions.push('g.category_id = ?');
      params.push(Number(categoryId));
    }
    if (minWage !== undefined && minWage !== '') {
      conditions.push('g.base_wage >= ?');
      params.push(Number(minWage));
    }
    if (maxWage !== undefined && maxWage !== '') {
      conditions.push('g.base_wage <= ?');
      params.push(Number(maxWage));
    }
    if (wageType && ['hourly', 'daily', 'weekly', 'monthly', 'fixed'].includes(wageType)) {
      conditions.push('g.wage_type = ?');
      params.push(wageType);
    }
    if (coreCategory && ['unskilled', 'semi_skilled', 'skilled', 'online_freelancing'].includes(coreCategory)) {
      conditions.push('g.core_category = ?');
      params.push(coreCategory);
    }
    if (workMode && ['physical', 'online'].includes(workMode)) {
      conditions.push('g.work_mode = ?');
      params.push(workMode);
    }
    if (durationTag && ['hourly', 'daily', 'weekly', 'monthly'].includes(durationTag)) {
      conditions.push('g.duration_tag = ?');
      params.push(durationTag);
    }
    if (engagementType && ['part_time', 'full_time'].includes(engagementType)) {
      conditions.push('g.engagement_type = ?');
      params.push(engagementType);
    }
    if (isInstant === '1' || isInstant === 'true') {
      conditions.push('g.is_instant = 1');
    }
    if (location && String(location).trim()) {
      const locLike = `%${String(location).trim()}%`;
      conditions.push('(g.location_city LIKE ? OR g.location_area LIKE ?)');
      params.push(locLike, locLike);
    }

    const [rows] = await pool.query(
      `SELECT g.*, c.name AS category_name, e.company_name, e.contact_name, e.verification_status AS employer_verification
       FROM gigs g
       INNER JOIN employers e ON e.id = g.employer_id
       LEFT JOIN gig_categories c ON c.id = g.category_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY g.is_instant DESC, g.created_at DESC, g.id DESC`,
      params
    );

    const gigs = await attachGigRequirements(rows);
    return res.json({ ok: true, gigs });
  } catch (err) {
    return next(err);
  }
});

// GET /api/gigs/matches (Worker skill & availability matched gigs)
router.get('/matches', requireRole('worker'), async (req, res, next) => {
  try {
    const [workers] = await pool.query(
      'SELECT id, user_id, full_name, primary_skill, city, kyc_status, availability_status FROM workers WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    const worker = workers[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const [[skills], [availRows], [openGigRows], [videoRows]] = await Promise.all([
      pool.query('SELECT * FROM worker_skills WHERE worker_id = ?', [worker.id]),
      pool.query('SELECT is_available FROM worker_availability WHERE worker_id = ? LIMIT 1', [worker.id]),
      pool.query(
        `SELECT g.*, c.name AS category_name, e.company_name, e.contact_name, e.verification_status AS employer_verification
         FROM gigs g
         INNER JOIN employers e ON e.id = g.employer_id
         LEFT JOIN gig_categories c ON c.id = g.category_id
         WHERE g.status = 'open'
         ORDER BY g.id DESC`
      ),
      pool.query('SELECT extracted_keywords_json FROM worker_skill_videos WHERE worker_id = ?', [worker.id]),
    ]);

    const videoKeywords = [];
    (videoRows || []).forEach((vr) => {
      try {
        const arr = JSON.parse(vr.extracted_keywords_json || '[]');
        if (Array.isArray(arr)) videoKeywords.push(...arr);
      } catch (_) {}
    });

    const isAvailable = availRows[0] ? Boolean(availRows[0].is_available) : true;
    const gigs = await attachGigRequirements(openGigRows);

    const matches = [];
    for (const g of gigs) {
      const scoreInfo = computeMatchDetails(worker, skills, isAvailable, g, g.requirements, videoKeywords);
      await pool.query(
        `INSERT INTO worker_matches (gig_id, worker_id, match_score, matched_skills_json, availability_match)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           match_score = VALUES(match_score),
           matched_skills_json = VALUES(matched_skills_json),
           availability_match = VALUES(availability_match),
           computed_at = NOW()`,
        [g.id, worker.id, scoreInfo.matchScore, JSON.stringify(scoreInfo.matchedSkills), scoreInfo.availabilityMatch ? 1 : 0]
      );
      matches.push({
        ...g,
        match_score: scoreInfo.matchScore,
        matched_skills: scoreInfo.matchedSkills,
        availability_match: scoreInfo.availabilityMatch,
      });
    }

    matches.sort((a, b) => b.match_score - a.match_score);
    return res.json({ ok: true, matches });
  } catch (err) {
    return next(err);
  }
});

// GET /api/gigs/my-applications (Worker's applications)
router.get('/my-applications', requireRole('worker'), async (req, res, next) => {
  try {
    const [workers] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const worker = workers[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const [applications] = await pool.query(
      `SELECT ga.*, g.title AS gig_title, g.location_city, g.base_wage, g.wage_type, g.shift_date, g.status AS gig_status,
              e.company_name
       FROM gig_applications ga
       INNER JOIN gigs g ON g.id = ga.gig_id
       INNER JOIN employers e ON e.id = g.employer_id
       WHERE ga.worker_id = ?
       ORDER BY ga.applied_at DESC, ga.id DESC`,
      [worker.id]
    );

    return res.json({ ok: true, applications });
  } catch (err) {
    return next(err);
  }
});

// POST /api/gigs/applications/:appId/withdraw (Worker withdraws application)
router.post('/applications/:appId/withdraw', requireRole('worker'), async (req, res, next) => {
  const appId = Number(req.params.appId);
  try {
    const [workers] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const worker = workers[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const [apps] = await pool.query('SELECT * FROM gig_applications WHERE id = ? AND worker_id = ? LIMIT 1', [
      appId,
      worker.id,
    ]);
    const app = apps[0];
    if (!app) return res.status(404).json({ ok: false, error: 'Application not found.' });
    if (['withdrawn', 'rejected'].includes(app.status)) {
      return res.status(400).json({ ok: false, error: `Cannot withdraw an application that is already ${app.status}.` });
    }

    await pool.query("UPDATE gig_applications SET status = 'withdrawn' WHERE id = ?", [appId]);
    return res.json({ ok: true, message: 'Application withdrawn.', applicationId: appId, status: 'withdrawn' });
  } catch (err) {
    return next(err);
  }
});

// GET /api/gigs/employer/applicants (Employer views applicants across gigs)
router.get('/employer/applicants', requireRole('employer'), async (req, res, next) => {
  try {
    const [employers] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = employers[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const gigIdFilter = req.query.gigId ? Number(req.query.gigId) : null;
    const params = [employer.id];
    let gigWhere = '';
    if (gigIdFilter) {
      gigWhere = 'AND g.id = ?';
      params.push(gigIdFilter);
    }

    const [rows] = await pool.query(
      `SELECT ga.*, g.title AS gig_title, g.base_wage, g.wage_type, g.location_city AS gig_city,
              w.full_name, w.primary_skill, w.city AS worker_city, w.kyc_status, w.availability_status,
              gs.id AS shortlist_id, wm.match_score
       FROM gig_applications ga
       INNER JOIN gigs g ON g.id = ga.gig_id
       INNER JOIN workers w ON w.id = ga.worker_id
       LEFT JOIN gig_shortlists gs ON gs.gig_id = ga.gig_id AND gs.worker_id = ga.worker_id
       LEFT JOIN worker_matches wm ON wm.gig_id = ga.gig_id AND wm.worker_id = ga.worker_id
       WHERE g.employer_id = ? ${gigWhere}
       ORDER BY ga.applied_at DESC, ga.id DESC`,
      params
    );

    const applicants = rows.map((r) => ({
      ...r,
      is_shortlisted: Boolean(r.shortlist_id),
    }));

    return res.json({ ok: true, applicants });
  } catch (err) {
    return next(err);
  }
});

// GET /api/gigs/employer/:gigId/matched-workers (Employer views matched workers for a gig)
router.get('/employer/:gigId/matched-workers', requireRole('employer'), async (req, res, next) => {
  const gigId = Number(req.params.gigId);
  try {
    const [employers] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = employers[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [gigRows] = await pool.query('SELECT * FROM gigs WHERE id = ? AND employer_id = ? LIMIT 1', [
      gigId,
      employer.id,
    ]);
    const gig = gigRows[0];
    if (!gig) return res.status(404).json({ ok: false, error: 'Gig not found.' });

    const [[reqs], [workers], [allSkills], [allAvail], [shortlists]] = await Promise.all([
      pool.query('SELECT * FROM gig_requirements WHERE gig_id = ?', [gigId]),
      pool.query('SELECT id, full_name, primary_skill, city, kyc_status, availability_status FROM workers'),
      pool.query('SELECT * FROM worker_skills'),
      pool.query('SELECT worker_id, is_available FROM worker_availability'),
      pool.query('SELECT worker_id FROM gig_shortlists WHERE gig_id = ?', [gigId]),
    ]);

    const skillsByWorker = new Map();
    allSkills.forEach((s) => {
      if (!skillsByWorker.has(s.worker_id)) skillsByWorker.set(s.worker_id, []);
      skillsByWorker.get(s.worker_id).push(s);
    });
    const availByWorker = new Map(allAvail.map((a) => [a.worker_id, Boolean(a.is_available)]));
    const shortlistedSet = new Set(shortlists.map((s) => s.worker_id));

    const matchedWorkers = [];
    for (const w of workers) {
      const wSkills = skillsByWorker.get(w.id) || [];
      const isAvail = availByWorker.has(w.id) ? availByWorker.get(w.id) : w.availability_status !== 'offline';
      const scoreInfo = computeMatchDetails(w, wSkills, isAvail, gig, reqs);

      await pool.query(
        `INSERT INTO worker_matches (gig_id, worker_id, match_score, matched_skills_json, availability_match)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           match_score = VALUES(match_score),
           matched_skills_json = VALUES(matched_skills_json),
           availability_match = VALUES(availability_match),
           computed_at = NOW()`,
        [gigId, w.id, scoreInfo.matchScore, JSON.stringify(scoreInfo.matchedSkills), scoreInfo.availabilityMatch ? 1 : 0]
      );

      matchedWorkers.push({
        ...w,
        skills: wSkills,
        match_score: scoreInfo.matchScore,
        matched_skills: scoreInfo.matchedSkills,
        availability_match: scoreInfo.availabilityMatch,
        is_shortlisted: shortlistedSet.has(w.id),
      });
    }

    matchedWorkers.sort((a, b) => b.match_score - a.match_score);
    return res.json({ ok: true, gig, matchedWorkers });
  } catch (err) {
    return next(err);
  }
});

// POST /api/gigs/employer/:gigId/shortlist (Employer shortlists a worker)
router.post('/employer/:gigId/shortlist', requireRole('employer'), async (req, res, next) => {
  const gigId = Number(req.params.gigId);
  const { workerId, notes } = req.body || {};
  if (!workerId) return res.status(400).json({ ok: false, error: 'workerId is required.' });

  try {
    const [employers] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = employers[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [gigRows] = await pool.query('SELECT id FROM gigs WHERE id = ? AND employer_id = ? LIMIT 1', [
      gigId,
      employer.id,
    ]);
    if (!gigRows.length) return res.status(404).json({ ok: false, error: 'Gig not found.' });

    await pool.query(
      `INSERT INTO gig_shortlists (gig_id, employer_id, worker_id, notes)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE notes = VALUES(notes)`,
      [gigId, employer.id, Number(workerId), notes ? String(notes).trim() : null]
    );

    await pool.query(
      "UPDATE gig_applications SET status = 'shortlisted' WHERE gig_id = ? AND worker_id = ? AND status = 'applied'",
      [gigId, Number(workerId)]
    );

    return res.status(201).json({ ok: true, message: 'Worker shortlisted for gig.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/gigs/employer/applications/:appId/decision (Employer accepts or rejects application)
router.post('/employer/applications/:appId/decision', requireRole('employer'), async (req, res, next) => {
  const appId = Number(req.params.appId);
  const { decision, note } = req.body || {};
  if (!['accept', 'reject'].includes(decision)) {
    return res.status(400).json({ ok: false, error: 'Decision must be "accept" or "reject".' });
  }

  try {
    const [employers] = await pool.query('SELECT id FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const employer = employers[0];
    if (!employer) return res.status(404).json({ ok: false, error: 'Employer profile not found.' });

    const [rows] = await pool.query(
      `SELECT ga.id, ga.gig_id, ga.worker_id, ga.status
       FROM gig_applications ga
       INNER JOIN gigs g ON g.id = ga.gig_id
       WHERE ga.id = ? AND g.employer_id = ?
       LIMIT 1`,
      [appId, employer.id]
    );
    const app = rows[0];
    if (!app) return res.status(404).json({ ok: false, error: 'Application not found.' });
    if (app.status === 'withdrawn') {
      return res.status(400).json({ ok: false, error: 'Cannot decide on a withdrawn application.' });
    }

    const nextStatus = decision === 'accept' ? 'accepted' : 'rejected';
    await pool.query('UPDATE gig_applications SET status = ?, decision_note = ? WHERE id = ?', [
      nextStatus,
      note ? String(note).trim() : null,
      appId,
    ]);

    if (nextStatus === 'accepted') {
      const [[wRows], [gRows]] = await Promise.all([
        pool.query('SELECT user_id FROM workers WHERE id = ? LIMIT 1', [app.worker_id]),
        pool.query('SELECT g.title, e.company_name FROM gigs g JOIN employers e ON e.id = g.employer_id WHERE g.id = ? LIMIT 1', [app.gig_id]),
      ]);
      if (wRows[0]?.user_id) {
        await createNotification(pool, {
          userId: wRows[0].user_id,
          role: 'worker',
          gigId: app.gig_id,
          notifType: 'hired',
          title: `Application Accepted — Hired!`,
          message: `${gRows[0]?.company_name || 'Employer'} hired you for "${gRows[0]?.title || 'Shift'}". Use WorkBridge In-App QR Scanner when shifting begins.`,
          actionTab: 'attendance',
        }).catch(() => {});
      }
    }

    return res.json({
      ok: true,
      message: `Application ${nextStatus}.`,
      applicationId: appId,
      status: nextStatus,
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/gigs/:id (View gig details)
router.get('/:id', async (req, res, next) => {
  const gigId = Number(req.params.id);
  if (!gigId) return res.status(400).json({ ok: false, error: 'Invalid gig ID.' });

  try {
    const [rows] = await pool.query(
      `SELECT g.*, c.name AS category_name, e.company_name, e.contact_name, e.verification_status AS employer_verification
       FROM gigs g
       INNER JOIN employers e ON e.id = g.employer_id
       LEFT JOIN gig_categories c ON c.id = g.category_id
       WHERE g.id = ?
       LIMIT 1`,
      [gigId]
    );
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Gig not found.' });

    const [gig] = await attachGigRequirements(rows);
    return res.json({ ok: true, gig });
  } catch (err) {
    return next(err);
  }
});

// POST /api/gigs/:id/apply (Worker applies for a gig)
router.post('/:id/apply', requireRole('worker'), async (req, res, next) => {
  const gigId = Number(req.params.id);
  const { coverNote, expectedWage } = req.body || {};

  try {
    const [workers] = await pool.query('SELECT id FROM workers WHERE user_id = ? LIMIT 1', [req.user.id]);
    const worker = workers[0];
    if (!worker) return res.status(404).json({ ok: false, error: 'Worker profile not found.' });

    const [gigRows] = await pool.query('SELECT id, status, base_wage FROM gigs WHERE id = ? LIMIT 1', [gigId]);
    const gig = gigRows[0];
    if (!gig) return res.status(404).json({ ok: false, error: 'Gig not found.' });
    if (gig.status !== 'open') {
      return res.status(400).json({ ok: false, error: 'This gig is no longer accepting applications.' });
    }

    const [existing] = await pool.query(
      'SELECT id, status FROM gig_applications WHERE gig_id = ? AND worker_id = ? LIMIT 1',
      [gigId, worker.id]
    );

    if (existing.length) {
      if (existing[0].status !== 'withdrawn') {
        return res.status(409).json({
          ok: false,
          error: `You already applied to this gig (current status: ${existing[0].status}).`,
        });
      }
      await pool.query(
        "UPDATE gig_applications SET status = 'applied', cover_note = ?, expected_wage = ?, applied_at = NOW() WHERE id = ?",
        [
          coverNote ? String(coverNote).trim() : null,
          expectedWage ? Number(expectedWage) : gig.base_wage,
          existing[0].id,
        ]
      );
      return res.status(201).json({
        ok: true,
        message: 'Application re-submitted.',
        application: { id: existing[0].id, gig_id: gigId, worker_id: worker.id, status: 'applied' },
      });
    }

    const [result] = await pool.query(
      `INSERT INTO gig_applications (gig_id, worker_id, cover_note, expected_wage, status)
       VALUES (?, ?, ?, ?, 'applied')`,
      [
        gigId,
        worker.id,
        coverNote ? String(coverNote).trim() : null,
        expectedWage ? Number(expectedWage) : gig.base_wage,
      ]
    );

    return res.status(201).json({
      ok: true,
      message: 'Application submitted successfully.',
      application: {
        id: result.insertId,
        gig_id: gigId,
        worker_id: worker.id,
        status: 'applied',
        expected_wage: expectedWage ? Number(expectedWage) : gig.base_wage,
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
