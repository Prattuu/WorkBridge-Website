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

const VLOG_MEDIA_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
]);

const uploadVlogMedia = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!VLOG_MEDIA_MIMES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, WebP images or MP4, WebM, MOV videos are allowed for Work Vlogs.'));
    }
    return cb(null, true);
  },
}).single('media');

function runOptionalMediaUpload(req, res, next) {
  const ct = String(req.headers['content-type'] || '');
  if (!ct.includes('multipart/form-data')) return next();
  uploadVlogMedia(req, res, (err) => {
    if (err) return res.status(400).json({ ok: false, error: err.message || 'Media upload failed.' });
    return next();
  });
}

// GET /api/vlogs/public (Public safe highlights for landing page / preview)
router.get('/public', async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT v.id, v.author_role, v.post_type, v.title, v.content, v.media_path, v.media_type,
              v.skill_tag, v.city, v.likes_count, v.created_at,
              w.full_name AS worker_name, e.company_name AS employer_company
       FROM work_vlogs v
       LEFT JOIN workers w ON w.id = v.worker_id
       LEFT JOIN employers e ON e.id = v.employer_id
       ORDER BY v.id DESC
       LIMIT 6`
    );
    const vlogs = rows.map((r) => ({
      ...r,
      author_name: r.worker_name || r.employer_company || 'WorkBridge Member',
    }));
    return res.json({ ok: true, vlogs });
  } catch (err) {
    return next(err);
  }
});

// GET /api/vlogs (Feed of Work Vlogs, Experience Posts & Status Updates)
router.get('/', requireRole('worker', 'employer', 'admin'), async (req, res, next) => {
  try {
    const { postType, skill, city, mine, authorRole } = req.query || {};
    const conditions = [];
    const params = [req.user.id];

    if (postType && ['vlog', 'experience', 'status', 'milestone'].includes(postType)) {
      conditions.push('v.post_type = ?');
      params.push(postType);
    }
    if (authorRole && ['worker', 'employer', 'admin'].includes(authorRole)) {
      conditions.push('v.author_role = ?');
      params.push(authorRole);
    }
    if (skill && String(skill).trim()) {
      conditions.push('(v.skill_tag LIKE ? OR v.title LIKE ? OR v.content LIKE ?)');
      const like = `%${String(skill).trim()}%`;
      params.push(like, like, like);
    }
    if (city && String(city).trim()) {
      conditions.push('v.city LIKE ?');
      params.push(`%${String(city).trim()}%`);
    }
    if (mine === '1' || mine === 'true') {
      conditions.push('v.user_id = ?');
      params.push(req.user.id);
    }

    const whereSql = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const [rows] = await pool.query(
      `SELECT v.*, w.full_name AS worker_name, w.primary_skill AS worker_skill, wp.profile_photo_path,
              e.company_name AS employer_company, e.contact_name AS employer_contact,
              g.title AS gig_title,
              CASE WHEN l.id IS NULL THEN 0 ELSE 1 END AS liked_by_me
       FROM work_vlogs v
       LEFT JOIN workers w ON w.id = v.worker_id
       LEFT JOIN worker_profiles wp ON wp.worker_id = w.id
       LEFT JOIN employers e ON e.id = v.employer_id
       LEFT JOIN gigs g ON g.id = v.gig_id
       LEFT JOIN work_vlog_likes l ON l.vlog_id = v.id AND l.user_id = ?
       ${whereSql}
       ORDER BY v.id DESC
       LIMIT 50`,
      params
    );

    const vlogs = rows.map((r) => ({
      ...r,
      author_name:
        r.author_role === 'worker'
          ? r.worker_name || 'Worker'
          : r.author_role === 'employer'
            ? r.employer_company || r.employer_contact || 'Employer'
            : 'Operations Admin',
      liked_by_me: Boolean(r.liked_by_me),
      is_mine: Number(r.user_id) === Number(req.user.id),
    }));

    return res.json({ ok: true, vlogs });
  } catch (err) {
    return next(err);
  }
});

// POST /api/vlogs (Create a Work Vlog, Experience Post, or Status Update)
router.post('/', requireRole('worker', 'employer', 'admin'), runOptionalMediaUpload, async (req, res, next) => {
  const { postType = 'experience', title, content, skillTag, city, gigId } = req.body || {};

  if (!title || !String(title).trim() || !content || !String(content).trim()) {
    return res.status(400).json({ ok: false, error: 'Title and story/status update text are required.' });
  }

  const validPostType = ['vlog', 'experience', 'status', 'milestone'].includes(postType) ? postType : 'experience';

  try {
    let workerId = null;
    let employerId = null;
    let resolvedCity = city ? String(city).trim() : null;
    let resolvedSkill = skillTag ? String(skillTag).trim() : null;

    if (req.user.role === 'worker') {
      const [wRows] = await pool.query('SELECT id, city, primary_skill FROM workers WHERE user_id = ? LIMIT 1', [
        req.user.id,
      ]);
      if (wRows[0]) {
        workerId = wRows[0].id;
        resolvedCity = resolvedCity || wRows[0].city || null;
        resolvedSkill = resolvedSkill || wRows[0].primary_skill || null;
      }
    } else if (req.user.role === 'employer') {
      const [eRows] = await pool.query('SELECT id, city FROM employers WHERE user_id = ? LIMIT 1', [req.user.id]);
      if (eRows[0]) {
        employerId = eRows[0].id;
        resolvedCity = resolvedCity || eRows[0].city || null;
      }
    }

    let mediaPath = null;
    let mediaType = 'none';
    if (req.file) {
      mediaPath = `/uploads/${req.file.filename}`;
      mediaType = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
    }

    const parsedGigId = gigId ? Number(gigId) : null;
    const [ins] = await pool.query(
      `INSERT INTO work_vlogs (user_id, author_role, worker_id, employer_id, gig_id, post_type, title, content, media_path, media_type, skill_tag, city)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        req.user.role,
        workerId,
        employerId,
        parsedGigId,
        validPostType,
        String(title).trim().slice(0, 180),
        String(content).trim(),
        mediaPath,
        mediaType,
        resolvedSkill ? resolvedSkill.slice(0, 100) : null,
        resolvedCity ? resolvedCity.slice(0, 100) : null,
      ]
    );

    return res.status(201).json({
      ok: true,
      message: 'Work vlog / status posted!',
      vlog: {
        id: ins.insertId,
        user_id: req.user.id,
        author_role: req.user.role,
        worker_id: workerId,
        employer_id: employerId,
        gig_id: parsedGigId,
        post_type: validPostType,
        title: String(title).trim().slice(0, 180),
        content: String(content).trim(),
        media_path: mediaPath,
        media_type: mediaType,
        skill_tag: resolvedSkill,
        city: resolvedCity,
        likes_count: 0,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/vlogs/:id/like (Toggle applause/like on a Work Vlog post)
router.post('/:id/like', requireRole('worker', 'employer', 'admin'), async (req, res, next) => {
  const vlogId = Number(req.params.id);
  try {
    const [rows] = await pool.query('SELECT id, likes_count FROM work_vlogs WHERE id = ? LIMIT 1', [vlogId]);
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Work vlog post not found.' });

    const [existing] = await pool.query('SELECT id FROM work_vlog_likes WHERE vlog_id = ? AND user_id = ? LIMIT 1', [
      vlogId,
      req.user.id,
    ]);

    let liked = false;
    if (existing.length) {
      await pool.query('DELETE FROM work_vlog_likes WHERE id = ?', [existing[0].id]);
      await pool.query('UPDATE work_vlogs SET likes_count = GREATEST(0, likes_count - 1) WHERE id = ?', [vlogId]);
      liked = false;
    } else {
      await pool.query('INSERT INTO work_vlog_likes (vlog_id, user_id) VALUES (?, ?)', [vlogId, req.user.id]);
      await pool.query('UPDATE work_vlogs SET likes_count = likes_count + 1 WHERE id = ?', [vlogId]);
      liked = true;
    }

    const [updated] = await pool.query('SELECT likes_count FROM work_vlogs WHERE id = ? LIMIT 1', [vlogId]);
    return res.json({
      ok: true,
      liked,
      likesCount: Number(updated[0]?.likes_count || 0),
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/vlogs/:id
router.delete('/:id', requireRole('worker', 'employer', 'admin'), async (req, res, next) => {
  const vlogId = Number(req.params.id);
  try {
    const [rows] = await pool.query('SELECT id, user_id FROM work_vlogs WHERE id = ? LIMIT 1', [vlogId]);
    if (!rows.length) return res.status(404).json({ ok: false, error: 'Post not found.' });
    if (rows[0].user_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'You can only delete your own posts.' });
    }
    await pool.query('DELETE FROM work_vlogs WHERE id = ?', [vlogId]);
    return res.json({ ok: true, message: 'Post deleted.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
