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

const CHAT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

const uploadAttachment = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!CHAT_MIME_TYPES.has(file.mimetype)) {
      return cb(new Error('Unsupported attachment type. Allowed: JPG, PNG, WebP, PDF, DOC, DOCX, TXT.'));
    }
    return cb(null, true);
  },
}).single('attachment');

function runOptionalUpload(req, res, next) {
  const ct = String(req.headers['content-type'] || '');
  if (!ct.includes('multipart/form-data')) return next();
  uploadAttachment(req, res, (err) => {
    if (err) return res.status(400).json({ ok: false, error: err.message || 'Attachment upload failed.' });
    return next();
  });
}

function isUserOnline(lastSeenAt) {
  if (!lastSeenAt) return false;
  return Date.now() - new Date(lastSeenAt).getTime() <= 2 * 60 * 1000;
}

async function assertMembership(conversationId, userId) {
  const [members] = await pool.query(
    'SELECT * FROM conversation_members WHERE conversation_id = ? AND user_id = ? LIMIT 1',
    [conversationId, userId]
  );
  return members[0] || null;
}

// GET /api/chat/contacts (Potential chat partners for worker or employer)
router.get('/contacts', requireRole('worker', 'employer'), async (req, res, next) => {
  try {
    if (req.user.role === 'worker') {
      const [rows] = await pool.query(
        `SELECT u.id AS user_id, u.role, u.last_seen_at, e.id AS employer_id, e.company_name AS display_name, e.city
         FROM employers e
         INNER JOIN users u ON u.id = e.user_id
         WHERE u.status != 'suspended'
         ORDER BY e.company_name ASC`
      );
      return res.json({
        ok: true,
        contacts: rows.map((r) => ({ ...r, is_online: isUserOnline(r.last_seen_at) })),
      });
    }

    const [rows] = await pool.query(
      `SELECT u.id AS user_id, u.role, u.last_seen_at, w.id AS worker_id, w.full_name AS display_name, w.primary_skill, w.city
       FROM workers w
       INNER JOIN users u ON u.id = w.user_id
       WHERE u.status != 'suspended'
       ORDER BY w.full_name ASC`
    );
    return res.json({
      ok: true,
      contacts: rows.map((r) => ({ ...r, is_online: isUserOnline(r.last_seen_at) })),
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/chat/conversations (List conversations with unread counts & online status)
router.get('/conversations', requireRole('worker', 'employer'), async (req, res, next) => {
  try {
    const [myConvs] = await pool.query(
      `SELECT c.id, c.gig_id, c.last_message_at, c.created_at, g.title AS gig_title, cm.last_read_message_id
       FROM conversation_members cm
       INNER JOIN conversations c ON c.id = cm.conversation_id
       LEFT JOIN gigs g ON g.id = c.gig_id
       WHERE cm.user_id = ?
       ORDER BY COALESCE(c.last_message_at, c.created_at) DESC, c.id DESC`,
      [req.user.id]
    );

    if (!myConvs.length) return res.json({ ok: true, conversations: [], totalUnread: 0 });

    const convIds = myConvs.map((c) => c.id);
    const placeholders = convIds.map(() => '?').join(', ');

    const [[allMembers], [allMsgs], [myBlocks]] = await Promise.all([
      pool.query(
        `SELECT cm.conversation_id, cm.user_id, cm.role, u.email, u.last_seen_at,
                w.full_name AS worker_name, e.company_name AS employer_company
         FROM conversation_members cm
         INNER JOIN users u ON u.id = cm.user_id
         LEFT JOIN workers w ON w.user_id = u.id
         LEFT JOIN employers e ON e.user_id = u.id
         WHERE cm.conversation_id IN (${placeholders})`,
        convIds
      ),
      pool.query(
        `SELECT m.id, m.conversation_id, m.sender_user_id, m.body, m.message_type, m.is_deleted, m.created_at,
                ms.status AS recipient_status
         FROM messages m
         LEFT JOIN message_status ms ON ms.message_id = m.id AND ms.recipient_user_id = ?
         WHERE m.conversation_id IN (${placeholders})
         ORDER BY m.id DESC`,
        [req.user.id, ...convIds]
      ),
      pool.query('SELECT blocked_user_id FROM blocked_users WHERE blocker_user_id = ?', [req.user.id]),
    ]);

    const blockedSet = new Set(myBlocks.map((b) => b.blocked_user_id));

    let totalUnread = 0;
    const conversations = myConvs.map((conv) => {
      const partnerRow = allMembers.find((m) => m.conversation_id === conv.id && m.user_id !== req.user.id) || {};
      const convMsgs = allMsgs.filter((m) => m.conversation_id === conv.id);
      const lastMsg = convMsgs[0] || null;
      const unreadCount = convMsgs.filter(
        (m) => m.sender_user_id !== req.user.id && m.recipient_status !== 'read' && m.id > (conv.last_read_message_id || 0)
      ).length;
      totalUnread += unreadCount;

      return {
        id: conv.id,
        gig_id: conv.gig_id,
        gig_title: conv.gig_title,
        last_message_at: conv.last_message_at || conv.created_at,
        unread_count: unreadCount,
        last_message: lastMsg
          ? {
              id: lastMsg.id,
              body: lastMsg.is_deleted ? '[Message removed by moderation]' : lastMsg.body || '[Attachment]',
              created_at: lastMsg.created_at,
              sender_user_id: lastMsg.sender_user_id,
            }
          : null,
        partner: {
          user_id: partnerRow.user_id,
          role: partnerRow.role,
          name:
            partnerRow.role === 'worker'
              ? partnerRow.worker_name || partnerRow.email
              : partnerRow.employer_company || partnerRow.email,
          email: partnerRow.email,
          is_online: isUserOnline(partnerRow.last_seen_at),
          last_seen_at: partnerRow.last_seen_at,
          is_blocked: blockedSet.has(partnerRow.user_id),
        },
      };
    });

    return res.json({ ok: true, conversations, totalUnread });
  } catch (err) {
    return next(err);
  }
});

// POST /api/chat/conversations (Start or open existing conversation)
router.post('/conversations', requireRole('worker', 'employer'), async (req, res, next) => {
  const { targetUserId, workerId, employerId, gigId } = req.body || {};

  let conn;
  try {
    let resolvedTargetUserId = targetUserId ? Number(targetUserId) : null;
    if (!resolvedTargetUserId && workerId) {
      const [wRows] = await pool.query('SELECT user_id FROM workers WHERE id = ? LIMIT 1', [Number(workerId)]);
      resolvedTargetUserId = wRows[0]?.user_id || null;
    }
    if (!resolvedTargetUserId && employerId) {
      const [eRows] = await pool.query('SELECT user_id FROM employers WHERE id = ? LIMIT 1', [Number(employerId)]);
      resolvedTargetUserId = eRows[0]?.user_id || null;
    }

    if (!resolvedTargetUserId || resolvedTargetUserId === req.user.id) {
      return res.status(400).json({ ok: false, error: 'A valid target user is required.' });
    }

    const [targetUsers] = await pool.query('SELECT id, role, status FROM users WHERE id = ? LIMIT 1', [
      resolvedTargetUserId,
    ]);
    const targetUser = targetUsers[0];
    if (!targetUser || !['worker', 'employer'].includes(targetUser.role)) {
      return res.status(404).json({ ok: false, error: 'Chat partner not found.' });
    }

    const parsedGigId = gigId ? Number(gigId) : null;
    const [existing] = await pool.query(
      `SELECT c.id
       FROM conversations c
       INNER JOIN conversation_members cm1 ON cm1.conversation_id = c.id AND cm1.user_id = ?
       INNER JOIN conversation_members cm2 ON cm2.conversation_id = c.id AND cm2.user_id = ?
       WHERE (? IS NULL OR c.gig_id = ?)
       ORDER BY c.id DESC
       LIMIT 1`,
      [req.user.id, resolvedTargetUserId, parsedGigId, parsedGigId]
    );

    if (existing.length) {
      return res.json({ ok: true, existing: true, conversationId: existing[0].id });
    }

    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [convRes] = await conn.query(
      'INSERT INTO conversations (gig_id, created_by_user_id, last_message_at) VALUES (?, ?, NOW())',
      [parsedGigId, req.user.id]
    );
    const conversationId = convRes.insertId;

    await conn.query('INSERT INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, ?)', [
      conversationId,
      req.user.id,
      req.user.role,
    ]);
    await conn.query('INSERT INTO conversation_members (conversation_id, user_id, role) VALUES (?, ?, ?)', [
      conversationId,
      resolvedTargetUserId,
      targetUser.role,
    ]);

    await conn.commit();
    return res.status(201).json({ ok: true, conversationId });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// GET /api/chat/conversations/:id/messages (Periodic message fetch supporting ?afterId=)
router.get('/conversations/:id/messages', requireRole('worker', 'employer'), async (req, res, next) => {
  const conversationId = Number(req.params.id);
  const afterId = Number(req.query.afterId || 0);

  try {
    const member = await assertMembership(conversationId, req.user.id);
    if (!member) {
      return res.status(403).json({ ok: false, error: 'You are not a member of this conversation.' });
    }

    const [members] = await pool.query(
      `SELECT cm.user_id, cm.role, u.email, u.last_seen_at,
              w.full_name AS worker_name, e.company_name AS employer_company
       FROM conversation_members cm
       INNER JOIN users u ON u.id = cm.user_id
       LEFT JOIN workers w ON w.user_id = u.id
       LEFT JOIN employers e ON e.user_id = u.id
       WHERE cm.conversation_id = ?`,
      [conversationId]
    );
    const partner = members.find((m) => m.user_id !== req.user.id) || {};

    const [msgs] = await pool.query(
      `SELECT m.*, ms.status AS receipt_status
       FROM messages m
       LEFT JOIN message_status ms ON ms.message_id = m.id AND ms.recipient_user_id = ?
       WHERE m.conversation_id = ? AND m.id > ?
       ORDER BY m.id ASC`,
      [partner.user_id || 0, conversationId, afterId]
    );

    const msgIds = msgs.map((m) => m.id);
    let attachments = [];
    if (msgIds.length) {
      const ph = msgIds.map(() => '?').join(', ');
      const [attRows] = await pool.query(`SELECT * FROM message_attachments WHERE message_id IN (${ph})`, msgIds);
      attachments = attRows;

      // Mark incoming messages as delivered if still sent
      await pool.query(
        `UPDATE message_status SET status = 'delivered'
         WHERE recipient_user_id = ? AND message_id IN (${ph}) AND status = 'sent'`,
        [req.user.id, ...msgIds]
      );
    }

    const attByMsg = new Map();
    attachments.forEach((a) => {
      if (!attByMsg.has(a.message_id)) attByMsg.set(a.message_id, []);
      attByMsg.get(a.message_id).push(a);
    });

    const [blockRows] = await pool.query(
      'SELECT blocker_user_id, blocked_user_id FROM blocked_users WHERE (blocker_user_id = ? AND blocked_user_id = ?) OR (blocker_user_id = ? AND blocked_user_id = ?)',
      [req.user.id, partner.user_id || 0, partner.user_id || 0, req.user.id]
    );

    return res.json({
      ok: true,
      partner: {
        user_id: partner.user_id,
        role: partner.role,
        name:
          partner.role === 'worker'
            ? partner.worker_name || partner.email
            : partner.employer_company || partner.email,
        is_online: isUserOnline(partner.last_seen_at),
        blocked_by_me: blockRows.some((b) => b.blocker_user_id === req.user.id),
        blocked_me: blockRows.some((b) => b.blocker_user_id === partner.user_id),
      },
      messages: msgs.map((m) => ({
        ...m,
        body: m.is_deleted ? '[Message removed by moderation]' : m.body,
        attachments: m.is_deleted ? [] : attByMsg.get(m.id) || [],
      })),
    });
  } catch (err) {
    return next(err);
  }
});

// POST /api/chat/conversations/:id/messages (Send text and/or attachment)
router.post('/conversations/:id/messages', requireRole('worker', 'employer'), runOptionalUpload, async (req, res, next) => {
  const conversationId = Number(req.params.id);
  const body = String(req.body?.body || '').trim();

  if (!body && !req.file) {
    return res.status(400).json({ ok: false, error: 'Message text or an attachment is required.' });
  }

  let conn;
  try {
    const member = await assertMembership(conversationId, req.user.id);
    if (!member) {
      return res.status(403).json({ ok: false, error: 'You are not a member of this conversation.' });
    }

    const [members] = await pool.query(
      'SELECT user_id FROM conversation_members WHERE conversation_id = ? AND user_id != ?',
      [conversationId, req.user.id]
    );
    const recipientId = members[0]?.user_id;

    if (recipientId) {
      const [blocks] = await pool.query(
        'SELECT id FROM blocked_users WHERE (blocker_user_id = ? AND blocked_user_id = ?) OR (blocker_user_id = ? AND blocked_user_id = ?) LIMIT 1',
        [req.user.id, recipientId, recipientId, req.user.id]
      );
      if (blocks.length) {
        return res.status(403).json({ ok: false, error: 'Messaging is blocked between you and this user.' });
      }
    }

    const msgType = req.file ? 'attachment' : 'text';
    conn = await pool.getConnection();
    await conn.beginTransaction();

    const [msgRes] = await conn.query(
      'INSERT INTO messages (conversation_id, sender_user_id, body, message_type) VALUES (?, ?, ?, ?)',
      [conversationId, req.user.id, body || null, msgType]
    );
    const messageId = msgRes.insertId;

    let attachmentRecord = null;
    if (req.file) {
      const fileUrl = `/uploads/${req.file.filename}`;
      const fileName = String(req.file.originalname || req.file.filename).slice(0, 180);
      const [attRes] = await conn.query(
        'INSERT INTO message_attachments (message_id, file_name, file_path, mime_type, file_size) VALUES (?, ?, ?, ?, ?)',
        [messageId, fileName, fileUrl, req.file.mimetype, req.file.size]
      );
      attachmentRecord = {
        id: attRes.insertId,
        message_id: messageId,
        file_name: fileName,
        file_path: fileUrl,
        mime_type: req.file.mimetype,
        file_size: req.file.size,
      };
    }

    if (recipientId) {
      await conn.query(
        "INSERT INTO message_status (message_id, recipient_user_id, status) VALUES (?, ?, 'sent')",
        [messageId, recipientId]
      );
    }

    await conn.query('UPDATE conversations SET last_message_at = NOW() WHERE id = ?', [conversationId]);
    await conn.commit();

    return res.status(201).json({
      ok: true,
      message: {
        id: messageId,
        conversation_id: conversationId,
        sender_user_id: req.user.id,
        body: body || null,
        message_type: msgType,
        receipt_status: 'sent',
        created_at: new Date().toISOString(),
        attachments: attachmentRecord ? [attachmentRecord] : [],
      },
    });
  } catch (err) {
    if (conn) await conn.rollback().catch(() => {});
    return next(err);
  } finally {
    if (conn) conn.release();
  }
});

// POST /api/chat/conversations/:id/read (Mark conversation messages as read)
router.post('/conversations/:id/read', requireRole('worker', 'employer'), async (req, res, next) => {
  const conversationId = Number(req.params.id);
  try {
    const member = await assertMembership(conversationId, req.user.id);
    if (!member) {
      return res.status(403).json({ ok: false, error: 'You are not a member of this conversation.' });
    }

    const [maxRows] = await pool.query(
      'SELECT COALESCE(MAX(id), 0) AS maxId FROM messages WHERE conversation_id = ?',
      [conversationId]
    );
    const maxId = Number(maxRows[0]?.maxId || 0);

    await pool.query('UPDATE conversation_members SET last_read_message_id = ? WHERE conversation_id = ? AND user_id = ?', [
      maxId,
      conversationId,
      req.user.id,
    ]);

    await pool.query(
      `UPDATE message_status ms
       INNER JOIN messages m ON m.id = ms.message_id
       SET ms.status = 'read'
       WHERE m.conversation_id = ? AND ms.recipient_user_id = ? AND ms.status != 'read'`,
      [conversationId, req.user.id]
    );

    return res.json({ ok: true, conversationId, lastReadMessageId: maxId });
  } catch (err) {
    return next(err);
  }
});

// POST & DELETE /api/chat/users/:targetUserId/block
router.post('/users/:targetUserId/block', requireRole('worker', 'employer'), async (req, res, next) => {
  const targetUserId = Number(req.params.targetUserId);
  const { reason } = req.body || {};
  if (!targetUserId || targetUserId === req.user.id) {
    return res.status(400).json({ ok: false, error: 'Invalid target user.' });
  }

  try {
    await pool.query(
      `INSERT INTO blocked_users (blocker_user_id, blocked_user_id, reason)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE reason = VALUES(reason)`,
      [req.user.id, targetUserId, reason ? String(reason).trim() : null]
    );
    return res.status(201).json({ ok: true, message: 'User blocked.' });
  } catch (err) {
    return next(err);
  }
});

router.delete('/users/:targetUserId/block', requireRole('worker', 'employer'), async (req, res, next) => {
  try {
    await pool.query('DELETE FROM blocked_users WHERE blocker_user_id = ? AND blocked_user_id = ?', [
      req.user.id,
      Number(req.params.targetUserId),
    ]);
    return res.json({ ok: true, message: 'User unblocked.' });
  } catch (err) {
    return next(err);
  }
});

// POST /api/chat/messages/:messageId/report (Report offensive/spam message to Admin)
router.post('/messages/:messageId/report', requireRole('worker', 'employer'), async (req, res, next) => {
  const messageId = Number(req.params.messageId);
  const { reason } = req.body || {};
  if (!reason || !String(reason).trim()) {
    return res.status(400).json({ ok: false, error: 'A report reason is required.' });
  }

  try {
    const [msgRows] = await pool.query('SELECT * FROM messages WHERE id = ? LIMIT 1', [messageId]);
    const msg = msgRows[0];
    if (!msg) return res.status(404).json({ ok: false, error: 'Message not found.' });

    const member = await assertMembership(msg.conversation_id, req.user.id);
    if (!member) return res.status(403).json({ ok: false, error: 'Unauthorized to report this message.' });
    if (msg.sender_user_id === req.user.id) {
      return res.status(400).json({ ok: false, error: 'You cannot report your own message.' });
    }

    const [repRes] = await pool.query(
      `INSERT INTO message_reports (message_id, reported_by_user_id, reported_user_id, reason, status)
       VALUES (?, ?, ?, ?, 'open')`,
      [messageId, req.user.id, msg.sender_user_id, String(reason).trim().slice(0, 255)]
    );

    return res.status(201).json({
      ok: true,
      message: 'Message reported to Operations Admin.',
      reportId: repRes.insertId,
    });
  } catch (err) {
    return next(err);
  }
});

// ADMIN CHAT MODERATION & STATS
router.get('/admin/stats', requireRole('admin'), async (req, res, next) => {
  try {
    const [[convCount], [msgCount], [attCount], [repCounts], [blockCount]] = await Promise.all([
      pool.query('SELECT COUNT(*) AS count FROM conversations'),
      pool.query('SELECT COUNT(*) AS count FROM messages'),
      pool.query('SELECT COUNT(*) AS count FROM message_attachments'),
      pool.query(
        `SELECT COUNT(*) AS totalReports,
                SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS openReports
         FROM message_reports`
      ),
      pool.query('SELECT COUNT(*) AS count FROM blocked_users'),
    ]);

    return res.json({
      ok: true,
      stats: {
        totalConversations: Number(convCount[0]?.count || 0),
        totalMessages: Number(msgCount[0]?.count || 0),
        totalAttachments: Number(attCount[0]?.count || 0),
        totalReports: Number(repCounts[0]?.totalReports || 0),
        openReports: Number(repCounts[0]?.openReports || 0),
        blockedPairs: Number(blockCount[0]?.count || 0),
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/admin/reports', requireRole('admin'), async (req, res, next) => {
  try {
    const { status } = req.query || {};
    const params = [];
    let whereSql = '';
    if (status && ['open', 'reviewed', 'action_taken', 'dismissed'].includes(status)) {
      whereSql = 'WHERE mr.status = ?';
      params.push(status);
    }

    const [reports] = await pool.query(
      `SELECT mr.*, m.body AS message_body, m.is_deleted, m.conversation_id,
              ru.email AS reported_email, ru.role AS reported_role, ru.status AS reported_user_status,
              rbu.email AS reporter_email
       FROM message_reports mr
       INNER JOIN messages m ON m.id = mr.message_id
       INNER JOIN users ru ON ru.id = mr.reported_user_id
       INNER JOIN users rbu ON rbu.id = mr.reported_by_user_id
       ${whereSql}
       ORDER BY mr.created_at DESC, mr.id DESC`,
      params
    );

    return res.json({ ok: true, reports });
  } catch (err) {
    return next(err);
  }
});

router.post('/admin/reports/:reportId/resolve', requireRole('admin'), async (req, res, next) => {
  const reportId = Number(req.params.reportId);
  const { status = 'reviewed', adminNotes, deleteMessage = false, suspendUser = false } = req.body || {};

  if (!['reviewed', 'action_taken', 'dismissed'].includes(status)) {
    return res.status(400).json({ ok: false, error: 'Invalid report resolution status.' });
  }

  try {
    const [rows] = await pool.query('SELECT * FROM message_reports WHERE id = ? LIMIT 1', [reportId]);
    const report = rows[0];
    if (!report) return res.status(404).json({ ok: false, error: 'Report not found.' });

    if (deleteMessage) {
      await pool.query('UPDATE messages SET is_deleted = 1 WHERE id = ?', [report.message_id]);
    }
    if (suspendUser) {
      await pool.query("UPDATE users SET status = 'suspended' WHERE id = ?", [report.reported_user_id]);
      await pool.query('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL', [
        report.reported_user_id,
      ]);
    }

    const nextStatus = deleteMessage || suspendUser ? 'action_taken' : status;
    await pool.query(
      `UPDATE message_reports
       SET status = ?, admin_notes = ?, resolved_by = ?, resolved_at = NOW()
       WHERE id = ?`,
      [nextStatus, adminNotes ? String(adminNotes).trim() : null, req.user.id, reportId]
    );

    return res.json({
      ok: true,
      message: `Report marked as "${nextStatus}".`,
      status: nextStatus,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
