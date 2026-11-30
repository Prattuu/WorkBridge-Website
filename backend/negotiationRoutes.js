const express = require('express');
const { pool } = require('./db');
const { requireRole } = require('./authRoutes');

const router = express.Router();
router.use(requireRole('worker', 'employer'));

async function resolveParty(user) {
  if (user.role === 'worker') {
    const [rows] = await pool.query('SELECT id, full_name FROM workers WHERE user_id = ? LIMIT 1', [user.id]);
    if (!rows[0]) return null;
    return { role: 'worker', partyId: rows[0].id, name: rows[0].full_name };
  }
  const [rows] = await pool.query('SELECT id, company_name FROM employers WHERE user_id = ? LIMIT 1', [user.id]);
  if (!rows[0]) return null;
  return { role: 'employer', partyId: rows[0].id, name: rows[0].company_name };
}

async function loadNegotiationDetail(negotiationId, party) {
  const [rows] = await pool.query(
    `SELECT n.*, g.title AS gig_title, g.wage_type, g.location_city,
            e.company_name, w.full_name AS worker_name
     FROM negotiations n
     INNER JOIN gigs g ON g.id = n.gig_id
     INNER JOIN employers e ON e.id = n.employer_id
     INNER JOIN workers w ON w.id = n.worker_id
     WHERE n.id = ?
     LIMIT 1`,
    [negotiationId]
  );
  const negotiation = rows[0];
  if (!negotiation) return { status: 404, error: 'Negotiation not found.' };

  const authorized =
    (party.role === 'worker' && negotiation.worker_id === party.partyId) ||
    (party.role === 'employer' && negotiation.employer_id === party.partyId);
  if (!authorized) return { status: 403, error: 'You do not have access to this negotiation.' };

  const [[offers], [messages], [agreements]] = await Promise.all([
    pool.query('SELECT * FROM wage_offers WHERE negotiation_id = ? ORDER BY id ASC', [negotiationId]),
    pool.query('SELECT * FROM negotiation_messages WHERE negotiation_id = ? ORDER BY id ASC', [negotiationId]),
    pool.query('SELECT * FROM gig_agreements WHERE negotiation_id = ? LIMIT 1', [negotiationId]),
  ]);

  return {
    status: 200,
    negotiation,
    offers,
    messages,
    agreement: agreements[0] || null,
  };
}

// GET /api/negotiations (List negotiations & agreements for the current worker or employer)
router.get('/', async (req, res, next) => {
  try {
    const party = await resolveParty(req.user);
    if (!party) return res.status(404).json({ ok: false, error: 'Profile not found.' });

    const whereClause = party.role === 'worker' ? 'n.worker_id = ?' : 'n.employer_id = ?';
    const agreeWhere = party.role === 'worker' ? 'ga.worker_id = ?' : 'ga.employer_id = ?';

    const [[negotiations], [agreements]] = await Promise.all([
      pool.query(
        `SELECT n.*, g.title AS gig_title, g.wage_type, g.location_city,
                e.company_name, w.full_name AS worker_name
         FROM negotiations n
         INNER JOIN gigs g ON g.id = n.gig_id
         INNER JOIN employers e ON e.id = n.employer_id
         INNER JOIN workers w ON w.id = n.worker_id
         WHERE ${whereClause}
         ORDER BY n.updated_at DESC, n.id DESC`,
        [party.partyId]
      ),
      pool.query(
        `SELECT ga.*, g.title AS gig_title, g.location_city, e.company_name, w.full_name AS worker_name
         FROM gig_agreements ga
         INNER JOIN gigs g ON g.id = ga.gig_id
         INNER JOIN employers e ON e.id = ga.employer_id
         INNER JOIN workers w ON w.id = ga.worker_id
         WHERE ${agreeWhere}
         ORDER BY ga.agreed_at DESC, ga.id DESC`,
        [party.partyId]
      ),
    ]);

    return res.json({
      ok: true,
      role: party.role,
      negotiations,
      agreements,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/negotiations/start
router.post('/start', async (req, res, next) => {
  const { gigId, workerId: bodyWorkerId, applicationId, requestedAmount, message } = req.body || {};

  let conn;
  try {
    const party = await resolveParty(req.user);
    if (!party) return res.status(404).json({ ok: false, error: 'Profile not found.' });

    let targetGigId = gigId ? Number(gigId) : null;
    let targetWorkerId = party.role === 'worker' ? party.partyId : bodyWorkerId ? Number(bodyWorkerId) : null;
    let targetAppId = applicationId ? Number(applicationId) : null;

    if (targetAppId && (!targetGigId || !targetWorkerId)) {
      const [appRows] = await pool.query('SELECT id, gig_id, worker_id FROM gig_applications WHERE id = ? LIMIT 1', [
        targetAppId,
      ]);
      if (appRows[0]) {
        targetGigId = targetGigId || appRows[0].gig_id;
        if (party.role === 'employer') targetWorkerId = targetWorkerId || appRows[0].worker_id;
      }
    }

    if (!targetGigId || !targetWorkerId) {
      return res.status(400).json({ ok: false, error: 'gigId and worker are required to start a negotiation.' });
    }

    const [gigRows] = await pool.query('SELECT id, employer_id, base_wage, wage_type, status FROM gigs WHERE id = ? LIMIT 1', [
      targetGigId,
    ]);
    const gig = gigRows[0];
    if (!gig) return res.status(404).json({ ok: false, error: 'Gig not found.' });
    if (party.role === 'employer' && gig.employer_id !== party.partyId) {
      return res.status(403).json({ ok: false, error: 'You can only negotiate on your own gigs.' });
    }

    const [existingRows] = await pool.query(
      'SELECT id FROM negotiations WHERE gig_id = ? AND worker_id = ? LIMIT 1',
      [targetGigId, targetWorkerId]
    );
    if (existingRows.length) {
      const detail = await loadNegotiationDetail(existingRows[0].id, party);
      return res.json({
        ok: true,
        existing: true,
        message: 'Loaded existing negotiation thread.',
        negotiation: detail.negotiation,
        offers: detail.offers,
        messages: detail.messages,
        agreement: detail.agreement,
      });
    }

    const offerAmount = requestedAmount ? Number(requestedAmount) : Number(gig.base_wage);
    if (!(offerAmount > 0)) {
      return res.status(400).json({ ok: false, error: 'Proposed wage amount must be positive.' });
    }

    if (!targetAppId) {
      const [appLookup] = await pool.query(
        'SELECT id FROM gig_applications WHERE gig_id = ? AND worker_id = ? LIMIT 1',
        [targetGigId, targetWorkerId]
      );
      if (appLookup[0]) targetAppId = appLookup[0].id;
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [negRes] = await conn.query(
      `INSERT INTO negotiations (gig_id, application_id, employer_id, worker_id, base_wage, current_offer, last_actor_role, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'open')`,
      [targetGigId, targetAppId, gig.employer_id, targetWorkerId, Number(gig.base_wage), offerAmount, party.role]
    );
    const negotiationId = negRes.insertId;

    if (party.role === 'worker' && offerAmount !== Number(gig.base_wage)) {
      const [empUsers] = await conn.query('SELECT user_id FROM employers WHERE id = ? LIMIT 1', [gig.employer_id]);
      const empUserId = empUsers[0]?.user_id || req.user.id;
      await conn.query(
        `INSERT INTO wage_offers (negotiation_id, offered_by_role, offered_by_user_id, amount, offer_type, status)
         VALUES (?, 'employer', ?, ?, 'base', 'superseded')`,
        [negotiationId, empUserId, Number(gig.base_wage)]
      );
      await conn.query(
        `INSERT INTO wage_offers (negotiation_id, offered_by_role, offered_by_user_id, amount, offer_type, status)
         VALUES (?, 'worker', ?, ?, 'request', 'pending')`,
        [negotiationId, req.user.id, offerAmount]
      );
    } else {
      await conn.query(
        `INSERT INTO wage_offers (negotiation_id, offered_by_role, offered_by_user_id, amount, offer_type, status)
         VALUES (?, ?, ?, ?, ?, 'pending')`,
        [negotiationId, party.role, req.user.id, offerAmount, party.role === 'employer' ? 'base' : 'request']
      );
    }

    if (message && String(message).trim()) {
      await conn.query(
        `INSERT INTO negotiation_messages (negotiation_id, sender_user_id, sender_role, message_text)
         VALUES (?, ?, ?, ?)`,
        [negotiationId, req.user.id, party.role, String(message).trim().slice(0, 500)]
      );
    }

    if (targetAppId) {
      await conn.query(
        "UPDATE gig_applications SET status = 'negotiating' WHERE id = ? AND status IN ('applied', 'shortlisted')",
        [targetAppId]
      );
    }

    await conn.commit();
    const detail = await loadNegotiationDetail(negotiationId, party);

    return res.status(201).json({
      ok: true,
      message: 'Wage negotiation started.',
      negotiation: detail.negotiation,
      offers: detail.offers,
      messages: detail.messages,
      agreement: detail.agreement,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/negotiations/:id
router.get('/:id', async (req, res, next) => {
  try {
    const party = await resolveParty(req.user);
    if (!party) return res.status(404).json({ ok: false, error: 'Profile not found.' });

    const detail = await loadNegotiationDetail(Number(req.params.id), party);
    if (detail.status !== 200) return res.status(detail.status).json({ ok: false, error: detail.error });

    return res.json({
      ok: true,
      negotiation: detail.negotiation,
      offers: detail.offers,
      messages: detail.messages,
      agreement: detail.agreement,
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/negotiations/:id/offer (worker request, employer counteroffer, or employer revised offer)
router.post('/:id/offer', async (req, res, next) => {
  const negotiationId = Number(req.params.id);
  const { amount, offerType, message } = req.body || {};
  const numericAmount = Number(amount);

  if (!(numericAmount > 0)) {
    return res.status(400).json({ ok: false, error: 'Offer amount must be greater than 0.' });
  }

  let conn;
  try {
    const party = await resolveParty(req.user);
    if (!party) return res.status(404).json({ ok: false, error: 'Profile not found.' });

    const detail = await loadNegotiationDetail(negotiationId, party);
    if (detail.status !== 200) return res.status(detail.status).json({ ok: false, error: detail.error });

    const neg = detail.negotiation;
    if (neg.status === 'accepted' || neg.status === 'expired') {
      return res.status(400).json({ ok: false, error: `Cannot submit offer on an ${neg.status} negotiation.` });
    }
    if (neg.status === 'rejected' && party.role !== 'employer') {
      return res.status(400).json({ ok: false, error: 'Only the employer can reopen with a revised offer after rejection.' });
    }

    let resolvedOfferType = offerType;
    if (!['request', 'counteroffer', 'revised'].includes(resolvedOfferType)) {
      if (party.role === 'worker') resolvedOfferType = 'request';
      else resolvedOfferType = neg.status === 'rejected' ? 'revised' : 'counteroffer';
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("UPDATE wage_offers SET status = 'superseded' WHERE negotiation_id = ? AND status = 'pending'", [
      negotiationId,
    ]);
    await conn.query(
      `INSERT INTO wage_offers (negotiation_id, offered_by_role, offered_by_user_id, amount, offer_type, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [negotiationId, party.role, req.user.id, numericAmount, resolvedOfferType]
    );
    await conn.query(
      "UPDATE negotiations SET current_offer = ?, last_actor_role = ?, status = 'countered' WHERE id = ?",
      [numericAmount, party.role, negotiationId]
    );

    if (message && String(message).trim()) {
      await conn.query(
        `INSERT INTO negotiation_messages (negotiation_id, sender_user_id, sender_role, message_text)
         VALUES (?, ?, ?, ?)`,
        [negotiationId, req.user.id, party.role, String(message).trim().slice(0, 500)]
      );
    }

    await conn.commit();
    const updated = await loadNegotiationDetail(negotiationId, party);
    return res.status(201).json({
      ok: true,
      message: `${resolvedOfferType} of ₹${numericAmount} sent.`,
      negotiation: updated.negotiation,
      offers: updated.offers,
      messages: updated.messages,
      agreement: updated.agreement,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/negotiations/:id/accept (Accept other party's current offer -> locks gig_agreements)
router.post('/:id/accept', async (req, res, next) => {
  const negotiationId = Number(req.params.id);
  let conn;

  try {
    const party = await resolveParty(req.user);
    if (!party) return res.status(404).json({ ok: false, error: 'Profile not found.' });

    const detail = await loadNegotiationDetail(negotiationId, party);
    if (detail.status !== 200) return res.status(detail.status).json({ ok: false, error: detail.error });

    const neg = detail.negotiation;
    if (!['open', 'countered'].includes(neg.status)) {
      return res.status(400).json({ ok: false, error: `Negotiation is already ${neg.status}.` });
    }
    if (neg.last_actor_role === party.role) {
      return res.status(400).json({ ok: false, error: 'Wait for the other party to respond or accept your latest offer.' });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("UPDATE wage_offers SET status = 'accepted' WHERE negotiation_id = ? AND status = 'pending'", [
      negotiationId,
    ]);
    await conn.query(
      "UPDATE negotiations SET agreed_wage = current_offer, status = 'accepted' WHERE id = ?",
      [negotiationId]
    );
    await conn.query(
      `INSERT INTO gig_agreements (negotiation_id, gig_id, employer_id, worker_id, final_wage, wage_type, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [negotiationId, neg.gig_id, neg.employer_id, neg.worker_id, Number(neg.current_offer), neg.wage_type || 'daily']
    );

    if (neg.application_id) {
      await conn.query("UPDATE gig_applications SET status = 'accepted' WHERE id = ?", [neg.application_id]);
    }

    await conn.query(
      `INSERT INTO negotiation_messages (negotiation_id, sender_user_id, sender_role, message_text)
       VALUES (?, ?, ?, ?)`,
      [negotiationId, req.user.id, party.role, `Accepted final wage agreement of ₹${neg.current_offer}.`]
    );

    await conn.commit();
    const updated = await loadNegotiationDetail(negotiationId, party);

    return res.json({
      ok: true,
      message: `Wage agreement finalized at ₹${updated.agreement.final_wage}.`,
      negotiation: updated.negotiation,
      offers: updated.offers,
      messages: updated.messages,
      agreement: updated.agreement,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/negotiations/:id/reject (Reject current pending offer)
router.post('/:id/reject', async (req, res, next) => {
  const negotiationId = Number(req.params.id);
  const { reason } = req.body || {};
  let conn;

  try {
    const party = await resolveParty(req.user);
    if (!party) return res.status(404).json({ ok: false, error: 'Profile not found.' });

    const detail = await loadNegotiationDetail(negotiationId, party);
    if (detail.status !== 200) return res.status(detail.status).json({ ok: false, error: detail.error });

    const neg = detail.negotiation;
    if (!['open', 'countered'].includes(neg.status)) {
      return res.status(400).json({ ok: false, error: `Negotiation is already ${neg.status}.` });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    await conn.query("UPDATE wage_offers SET status = 'rejected' WHERE negotiation_id = ? AND status = 'pending'", [
      negotiationId,
    ]);
    await conn.query("UPDATE negotiations SET status = 'rejected' WHERE id = ?", [negotiationId]);

    await conn.query(
      `INSERT INTO negotiation_messages (negotiation_id, sender_user_id, sender_role, message_text)
       VALUES (?, ?, ?, ?)`,
      [
        negotiationId,
        req.user.id,
        party.role,
        reason && String(reason).trim() ? `Rejected offer: ${String(reason).trim()}` : 'Rejected current offer.',
      ]
    );

    await conn.commit();
    const updated = await loadNegotiationDetail(negotiationId, party);

    return res.json({
      ok: true,
      message: 'Offer rejected.',
      negotiation: updated.negotiation,
      offers: updated.offers,
      messages: updated.messages,
      agreement: updated.agreement,
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/negotiations/:id/messages
router.post('/:id/messages', async (req, res, next) => {
  const negotiationId = Number(req.params.id);
  const { message } = req.body || {};
  if (!message || !String(message).trim()) {
    return res.status(400).json({ ok: false, error: 'Message text is required.' });
  }

  try {
    const party = await resolveParty(req.user);
    if (!party) return res.status(404).json({ ok: false, error: 'Profile not found.' });

    const detail = await loadNegotiationDetail(negotiationId, party);
    if (detail.status !== 200) return res.status(detail.status).json({ ok: false, error: detail.error });

    const [result] = await pool.query(
      `INSERT INTO negotiation_messages (negotiation_id, sender_user_id, sender_role, message_text)
       VALUES (?, ?, ?, ?)`,
      [negotiationId, req.user.id, party.role, String(message).trim().slice(0, 500)]
    );

    return res.status(201).json({
      ok: true,
      message: 'Note added.',
      note: {
        id: result.insertId,
        negotiation_id: negotiationId,
        sender_user_id: req.user.id,
        sender_role: party.role,
        message_text: String(message).trim().slice(0, 500),
      },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
