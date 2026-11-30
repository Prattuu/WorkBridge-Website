const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const db = require('./db');

function createInMemoryDb() {
  let nextIds = {
    users: 2,
    workers: 1,
    employers: 1,
    admins: 2,
    otp: 1,
    sessions: 1,
    wp: 1,
    wd: 1,
    ws: 1,
    we: 1,
    wa: 1,
    wx: 1,
    ep: 1,
    ed: 1,
    ev: 1,
    gigs: 1,
    gr: 1,
    kycSub: 1,
    kycDoc: 1,
    kycLog: 1,
    apps: 1,
    matches: 1,
    shortlists: 1,
    negs: 1,
    offers: 1,
    negMsgs: 1,
    agreements: 1,
    convs: 1,
    cm: 1,
    msgs: 1,
    atts: 1,
    ms: 1,
    blocks: 1,
    reports: 1,
    payments: 1,
    escrowTx: 1,
    commissions: 1,
    payouts: 1,
    txHistory: 1,
    qrTokens: 1,
    attendance: 1,
    attendanceLogs: 1,
    shiftRecords: 1,
    shifts: 1,
    shiftAttendance: 1,
    shiftPayments: 1,
    payoutRecords: 1,
    auditLogs: 1,
    disputes: 1,
    skillVideos: 1,
    workVlogs: 1,
    workVlogLikes: 1,
    payoutMethods: 1,
    wallets: 1,
    withdrawals: 1,
    workRatings: 1,
    notifications: 1,
  };
  const tables = {
    users: [
      {
        id: 1,
        email: 'admin@workbridge.local',
        phone: '+91 9000000000',
        password_hash: '$2a$10$o2fYezJ3/rp/R2NbGsG.V.tHQ7JX8xPd7M4o96fdzYbVvO3vd5Ps.',
        role: 'admin',
        status: 'active',
        is_verified: 1,
        last_seen_at: null,
      },
    ],
    workers: [],
    employers: [],
    admins: [{ id: 1, user_id: 1, full_name: 'WorkBridge Operations Admin', admin_level: 'super_admin' }],
    otp_verifications: [],
    user_sessions: [],
    worker_profiles: [],
    worker_documents: [],
    worker_skills: [],
    worker_education: [],
    worker_availability: [],
    worker_experience: [],
    employer_profiles: [],
    employer_documents: [],
    employer_verification: [],
    gig_categories: [
      { id: 1, name: 'Delivery & Logistics', slug: 'delivery-logistics', description: 'Delivery shifts', is_active: 1 },
      { id: 2, name: 'Warehouse & Packaging', slug: 'warehouse-packaging', description: 'Warehouse shifts', is_active: 1 },
    ],
    gigs: [],
    gig_requirements: [],
    kyc_submissions: [],
    kyc_documents: [],
    kyc_verification_logs: [],
    gig_applications: [],
    worker_matches: [],
    gig_shortlists: [],
    negotiations: [],
    wage_offers: [],
    negotiation_messages: [],
    gig_agreements: [],
    conversations: [],
    conversation_members: [],
    messages: [],
    message_attachments: [],
    message_status: [],
    blocked_users: [],
    message_reports: [],
    payments: [],
    escrow_transactions: [],
    commissions: [],
    worker_payouts: [],
    transaction_history: [],
    admin_settings: [
      { id: 1, setting_key: 'commission_rate_percent', setting_value: '10', description: 'Commission %' },
      { id: 2, setting_key: 'overtime_multiplier', setting_value: '1.5', description: 'Overtime multiplier' },
      { id: 3, setting_key: 'qr_token_ttl_minutes', setting_value: '15', description: 'QR TTL minutes' },
      { id: 4, setting_key: 'platform_support_email', setting_value: 'support@workbridge.local', description: 'Support email' },
    ],
    qr_tokens: [],
    attendance: [],
    attendance_logs: [],
    shift_records: [],
    shifts: [],
    shift_attendance: [],
    shift_payments: [],
    payout_records: [],
    audit_logs: [],
    disputes: [],
    worker_skill_videos: [],
    work_vlogs: [],
    work_vlog_likes: [],
    worker_payout_methods: [],
    worker_wallets: [],
    wallet_withdrawals: [],
    work_ratings: [],
    notifications: [],
  };

  async function query(sql, params = []) {
    const q = sql.replace(/\s+/g, ' ').trim();

    if (q === 'SELECT 1 AS ok') return [[{ ok: 1 }]];

    if (q.startsWith('SELECT id FROM users WHERE email = ?')) {
      return [tables.users.filter((u) => u.email === params[0]).map((u) => ({ id: u.id }))];
    }

    if (q.startsWith('INSERT INTO users')) {
      const role = q.includes("'employer'") ? 'employer' : q.includes("'admin'") ? 'admin' : 'worker';
      const user = {
        id: nextIds.users++,
        email: params[0],
        phone: params[1],
        password_hash: params[2],
        role,
        status: 'pending',
        is_verified: 0,
        last_seen_at: null,
      };
      tables.users.push(user);
      return [{ insertId: user.id }];
    }

    if (q.startsWith('INSERT INTO workers')) {
      const w = {
        id: nextIds.workers++,
        user_id: params[0],
        full_name: params[1],
        primary_skill: params[2],
        city: params[3],
        kyc_status: 'not_submitted',
        availability_status: 'available',
      };
      tables.workers.push(w);
      return [{ insertId: w.id }];
    }

    if (q.startsWith('INSERT INTO employers')) {
      const e = {
        id: nextIds.employers++,
        user_id: params[0],
        company_name: params[1],
        contact_name: params[2],
        city: params[3],
        verification_status: 'unverified',
      };
      tables.employers.push(e);
      return [{ insertId: e.id }];
    }

    if (q.startsWith('UPDATE otp_verifications SET consumed_at = NOW() WHERE user_id = ?')) {
      tables.otp_verifications.forEach((o) => {
        if (o.user_id === params[0] && o.purpose === params[1] && o.consumed_at === null) {
          o.consumed_at = new Date();
        }
      });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO otp_verifications')) {
      const hasPhone = q.includes('(user_id, phone, purpose');
      const o = {
        id: nextIds.otp++,
        user_id: params[0],
        phone: hasPhone ? params[1] : null,
        purpose: hasPhone ? params[2] : params[1],
        otp_code_hash: hasPhone ? params[3] : params[2],
        expires_at: hasPhone ? params[4] : params[3],
        consumed_at: null,
        attempts: 0,
        created_at: new Date(),
      };
      tables.otp_verifications.push(o);
      return [{ insertId: o.id }];
    }

    if (q.startsWith('SELECT id, user_id, phone, attempts, consumed_at, created_at FROM otp_verifications')) {
      const normPhone = params[0];
      const userId = Number(params[2] || 0);
      return [
        tables.otp_verifications
          .filter((o) => (normPhone && o.phone === normPhone) || (userId && o.user_id === userId))
          .sort((a, b) => b.id - a.id)
          .slice(0, 20),
      ];
    }

    if (q.startsWith('SELECT id, email, phone, role, status, is_verified FROM users WHERE email = ?')) {
      return [tables.users.filter((u) => u.email === params[0])];
    }

    if (q.startsWith('SELECT id, email, phone, role, status, is_verified FROM users WHERE id = ?')) {
      return [tables.users.filter((u) => u.id === params[0])];
    }

    if (q.startsWith('SELECT id, status FROM users WHERE email = ?') || q.startsWith('SELECT id, status, phone FROM users WHERE email = ?')) {
      return [tables.users.filter((u) => u.email === params[0]).map((u) => ({ id: u.id, status: u.status, phone: u.phone }))];
    }

    if (q.startsWith('SELECT id, email, phone, password_hash, role, status, is_verified FROM users WHERE phone IS NOT NULL')) {
      return [tables.users.filter((u) => Boolean(u.phone)).slice(0, 200)];
    }

    if (q.startsWith('UPDATE users SET terms_accepted_at = COALESCE')) {
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT id, otp_code_hash, attempts, expires_at FROM otp_verifications')) {
      const purpose = params[1] || (q.includes("'reset_password'") ? 'reset_password' : 'register');
      const matches = tables.otp_verifications
        .filter((o) => o.user_id === params[0] && o.purpose === purpose && o.consumed_at === null)
        .sort((a, b) => b.id - a.id);
      return [matches.slice(0, 1)];
    }

    if (q.startsWith('UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = ?')) {
      const rec = tables.otp_verifications.find((o) => o.id === params[0]);
      if (rec) rec.attempts += 1;
      return [{ affectedRows: rec ? 1 : 0 }];
    }

    if (q.startsWith('UPDATE otp_verifications SET consumed_at = NOW() WHERE id = ?')) {
      const rec = tables.otp_verifications.find((o) => o.id === params[0]);
      if (rec) rec.consumed_at = new Date();
      return [{ affectedRows: rec ? 1 : 0 }];
    }

    if (q.startsWith('UPDATE users SET is_verified = 1')) {
      const u = tables.users.find((x) => x.id === params[0]);
      if (u) {
        u.is_verified = 1;
        if (u.status === 'pending') u.status = 'active';
      }
      return [{ affectedRows: u ? 1 : 0 }];
    }

    if (q.startsWith('INSERT INTO user_sessions')) {
      const s = {
        id: nextIds.sessions++,
        user_id: params[0],
        session_token_hash: params[1],
        role: params[2],
        ip_address: params[3],
        user_agent: params[4],
        expires_at: params[5],
        revoked_at: null,
      };
      tables.user_sessions.push(s);
      return [{ insertId: s.id }];
    }

    if (q.startsWith('SELECT s.id AS session_id, s.user_id')) {
      const s = tables.user_sessions.find(
        (x) =>
          x.session_token_hash === params[0] &&
          x.revoked_at === null &&
          new Date(x.expires_at).getTime() > Date.now()
      );
      if (!s) return [[]];
      const u = tables.users.find((x) => x.id === s.user_id);
      if (!u) return [[]];
      return [[{
        session_id: s.id,
        user_id: u.id,
        session_role: s.role,
        expires_at: s.expires_at,
        email: u.email,
        phone: u.phone,
        role: u.role,
        status: u.status,
        is_verified: u.is_verified,
        last_seen_at: u.last_seen_at,
      }]];
    }

    if (q.startsWith('SELECT id, email, phone, password_hash, role, status, is_verified FROM users')) {
      const key = params[0];
      return [tables.users.filter((u) => u.email.toLowerCase() === key || u.phone === params[1])];
    }

    if (q.startsWith('SELECT id, full_name, primary_skill') && q.includes('WHERE user_id = ?')) {
      return [tables.workers.filter((w) => w.user_id === params[0])];
    }
    if (q.startsWith('SELECT id, company_name, contact_name')) {
      return [tables.employers.filter((e) => e.user_id === params[0])];
    }
    if (q.startsWith('SELECT id, full_name, admin_level')) {
      return [tables.admins.filter((a) => a.user_id === params[0])];
    }

    if (q.startsWith('UPDATE users SET last_seen_at = NOW()')) {
      const u = tables.users.find((x) => x.id === params[0]);
      if (u) u.last_seen_at = new Date();
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE user_sessions SET revoked_at = NOW() WHERE session_token_hash = ?')) {
      const s = tables.user_sessions.find((x) => x.session_token_hash === params[0] && x.revoked_at === null);
      if (s) s.revoked_at = new Date();
      return [{ affectedRows: s ? 1 : 0 }];
    }

    if (q.startsWith('UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = ?')) {
      tables.user_sessions.forEach((s) => {
        if (s.user_id === params[0] && s.revoked_at === null) s.revoked_at = new Date();
      });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT password_hash FROM users WHERE id = ?')) {
      return [tables.users.filter((u) => u.id === params[0]).map((u) => ({ password_hash: u.password_hash }))];
    }

    if (q.startsWith('UPDATE users SET password_hash = ? WHERE id = ?')) {
      const u = tables.users.find((x) => x.id === params[1]);
      if (u) u.password_hash = params[0];
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE users SET phone = ? WHERE id = ?')) {
      const u = tables.users.find((x) => x.id === params[1]);
      if (u) u.phone = params[0];
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE workers SET full_name = COALESCE') && q.includes('WHERE user_id = ?')) {
      const w = tables.workers.find((x) => x.user_id === params[3]);
      if (w) {
        if (params[0] !== null) w.full_name = params[0];
        if (params[1] !== null) w.primary_skill = params[1];
        if (params[2] !== null) w.city = params[2];
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE employers SET company_name = COALESCE') && q.includes('WHERE user_id = ?')) {
      const e = tables.employers.find((x) => x.user_id === params[3]);
      if (e) {
        if (params[0] !== null) e.company_name = params[0];
        if (params[1] !== null) e.contact_name = params[1];
        if (params[2] !== null) e.city = params[2];
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE admins SET full_name = ?')) {
      const a = tables.admins.find((x) => x.user_id === params[1]);
      if (a) a.full_name = params[0];
      return [{ affectedRows: 1 }];
    }

    // Phase 3 Worker queries
    if (q.startsWith('SELECT id, user_id, full_name, primary_skill, city, kyc_status, availability_status FROM workers WHERE user_id = ?')) {
      return [tables.workers.filter((w) => w.user_id === params[0])];
    }

    if (q.startsWith('INSERT IGNORE INTO worker_profiles')) {
      if (!tables.worker_profiles.some((p) => p.worker_id === params[0])) {
        tables.worker_profiles.push({
          id: nextIds.wp++,
          worker_id: params[0],
          bio: null,
          date_of_birth: null,
          gender: null,
          address: null,
          city: params[1],
          state: null,
          pincode: null,
          profile_photo_path: null,
          resume_path: null,
          hourly_rate_min: null,
          daily_rate_min: null,
        });
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT IGNORE INTO worker_availability')) {
      if (!tables.worker_availability.some((a) => a.worker_id === params[0])) {
        tables.worker_availability.push({
          id: nextIds.wa++,
          worker_id: params[0],
          is_available: 1,
          preferred_shift: 'flexible',
          days_available: 'Mon,Tue,Wed,Thu,Fri,Sat',
          notes: null,
        });
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT IGNORE INTO worker_payout_methods')) {
      if (!tables.worker_payout_methods.some((m) => m.worker_id === Number(params[0]))) {
        tables.worker_payout_methods.push({
          id: nextIds.payoutMethods++,
          worker_id: Number(params[0]),
          method_type: 'upi',
          upi_id: null,
          account_holder_name: null,
          bank_name: null,
          account_number_masked: null,
          ifsc_code: null,
          payout_status: 'not_configured',
        });
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT IGNORE INTO worker_wallets')) {
      if (!tables.worker_wallets.some((w) => w.worker_id === Number(params[0]))) {
        tables.worker_wallets.push({
          id: nextIds.wallets++,
          worker_id: Number(params[0]),
          available_balance: 0,
          total_earned: 0,
          total_withdrawn: 0,
          currency: 'INR',
        });
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT * FROM worker_skill_videos WHERE worker_id = ?')) {
      return [tables.worker_skill_videos.filter((v) => v.worker_id === Number(params[0])).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM worker_payout_methods WHERE worker_id = ?')) {
      return [tables.worker_payout_methods.filter((m) => m.worker_id === Number(params[0])).slice(0, 1)];
    }
    if (q.startsWith('SELECT * FROM worker_wallets WHERE worker_id = ?')) {
      return [tables.worker_wallets.filter((w) => w.worker_id === Number(params[0])).slice(0, 1)];
    }

    if (q.startsWith('SELECT * FROM worker_profiles WHERE worker_id = ?')) {
      return [tables.worker_profiles.filter((p) => p.worker_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM worker_availability WHERE worker_id = ?')) {
      return [tables.worker_availability.filter((a) => a.worker_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM worker_skills WHERE worker_id = ?')) {
      return [tables.worker_skills.filter((s) => s.worker_id === params[0]).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM worker_education WHERE worker_id = ?')) {
      return [tables.worker_education.filter((e) => e.worker_id === params[0]).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM worker_experience WHERE worker_id = ?')) {
      return [tables.worker_experience.filter((x) => x.worker_id === params[0]).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM worker_documents WHERE worker_id = ?')) {
      return [tables.worker_documents.filter((d) => d.worker_id === params[0]).sort((a, b) => b.id - a.id)];
    }

    if (q.startsWith('UPDATE workers SET full_name = COALESCE(?, full_name)') && q.includes('WHERE id = ?')) {
      const w = tables.workers.find((x) => x.id === params[3]);
      if (w) {
        if (params[0] !== null) w.full_name = params[0];
        if (params[1] !== null) w.primary_skill = params[1];
        if (params[2] !== null) w.city = params[2];
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE worker_profiles SET bio = ?')) {
      const p = tables.worker_profiles.find((x) => x.worker_id === params[9]);
      if (p) {
        p.bio = params[0];
        p.date_of_birth = params[1];
        p.gender = params[2];
        p.address = params[3];
        p.city = params[4];
        p.state = params[5];
        p.pincode = params[6];
        p.hourly_rate_min = params[7];
        p.daily_rate_min = params[8];
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE worker_profiles SET profile_photo_path = ?')) {
      const p = tables.worker_profiles.find((x) => x.worker_id === params[1]);
      if (p) p.profile_photo_path = params[0];
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE worker_profiles SET resume_path = ?')) {
      const p = tables.worker_profiles.find((x) => x.worker_id === params[1]);
      if (p) p.resume_path = params[0];
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO worker_documents')) {
      const docType = q.includes("'gov_id'") ? 'gov_id' : 'resume';
      const status = q.includes("'pending'") ? 'pending' : 'approved';
      const doc = {
        id: nextIds.wd++,
        worker_id: params[0],
        document_type: docType,
        document_name: params[1],
        document_number_masked: docType === 'gov_id' ? params[2] : null,
        file_path: docType === 'gov_id' ? params[3] : params[2],
        mime_type: docType === 'gov_id' ? params[4] : params[3],
        file_size: docType === 'gov_id' ? params[5] : params[4],
        status,
        uploaded_at: new Date(),
      };
      tables.worker_documents.push(doc);
      return [{ insertId: doc.id }];
    }

    if (q.startsWith('UPDATE workers SET kyc_status =')) {
      const w = tables.workers.find((x) => x.id === params[0]);
      if (w && w.kyc_status !== 'approved') w.kyc_status = 'pending';
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('DELETE FROM worker_documents WHERE id = ?')) {
      const idx = tables.worker_documents.findIndex((d) => d.id === params[0] && d.worker_id === params[1]);
      if (idx === -1) return [{ affectedRows: 0 }];
      tables.worker_documents.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO worker_skills')) {
      const s = { id: nextIds.ws++, worker_id: params[0], skill_name: params[1], proficiency_level: params[2], years_experience: params[3] };
      tables.worker_skills.push(s);
      return [{ insertId: s.id }];
    }
    if (q.startsWith('DELETE FROM worker_skills WHERE id = ?')) {
      const idx = tables.worker_skills.findIndex((s) => s.id === params[0] && s.worker_id === params[1]);
      if (idx === -1) return [{ affectedRows: 0 }];
      tables.worker_skills.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO worker_education')) {
      const e = { id: nextIds.we++, worker_id: params[0], institution: params[1], qualification: params[2], field_of_study: params[3], start_year: params[4], end_year: params[5] };
      tables.worker_education.push(e);
      return [{ insertId: e.id }];
    }
    if (q.startsWith('DELETE FROM worker_education WHERE id = ?')) {
      const idx = tables.worker_education.findIndex((e) => e.id === params[0] && e.worker_id === params[1]);
      if (idx === -1) return [{ affectedRows: 0 }];
      tables.worker_education.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO worker_experience')) {
      const x = { id: nextIds.wx++, worker_id: params[0], job_title: params[1], company_name: params[2], start_date: params[3], end_date: params[4], is_current: params[5], description: params[6] };
      tables.worker_experience.push(x);
      return [{ insertId: x.id }];
    }
    if (q.startsWith('DELETE FROM worker_experience WHERE id = ?')) {
      const idx = tables.worker_experience.findIndex((x) => x.id === params[0] && x.worker_id === params[1]);
      if (idx === -1) return [{ affectedRows: 0 }];
      tables.worker_experience.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE worker_availability SET')) {
      const a = tables.worker_availability.find((x) => x.worker_id === params[4]);
      if (a) {
        a.is_available = params[0];
        a.preferred_shift = params[1];
        a.days_available = params[2];
        a.notes = params[3];
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE workers SET availability_status = ?')) {
      const w = tables.workers.find((x) => x.id === params[1]);
      if (w) w.availability_status = params[0];
      return [{ affectedRows: 1 }];
    }

    // Phase 4 Employer & Gig queries
    if (q.startsWith('SELECT id, user_id, company_name, contact_name, city, verification_status FROM employers WHERE user_id = ?')) {
      return [tables.employers.filter((e) => e.user_id === params[0])];
    }

    if (q.startsWith('INSERT IGNORE INTO employer_profiles')) {
      if (!tables.employer_profiles.some((p) => p.employer_id === params[0])) {
        tables.employer_profiles.push({
          id: nextIds.ep++,
          employer_id: params[0],
          company_name: params[1],
          business_type: null,
          registration_number: null,
          tax_id: null,
          description: null,
          logo_path: null,
          website: null,
          address_line: null,
          city: params[2],
          state: null,
          pincode: null,
        });
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT IGNORE INTO employer_verification')) {
      if (!tables.employer_verification.some((v) => v.employer_id === params[0])) {
        tables.employer_verification.push({
          id: nextIds.ev++,
          employer_id: params[0],
          status: params[1] || 'unverified',
          submitted_at: null,
          verified_by: null,
          verified_at: null,
          notes: null,
        });
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT * FROM employer_profiles WHERE employer_id = ?')) {
      return [tables.employer_profiles.filter((p) => p.employer_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM employer_verification WHERE employer_id = ?')) {
      return [tables.employer_verification.filter((v) => v.employer_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM employer_documents WHERE employer_id = ?')) {
      return [tables.employer_documents.filter((d) => d.employer_id === params[0]).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT id, document_name, status, uploaded_at FROM employer_documents WHERE employer_id = ?')) {
      return [tables.employer_documents.filter((d) => d.employer_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM gig_categories WHERE is_active = 1')) {
      return [tables.gig_categories.filter((c) => c.is_active === 1)];
    }

    if (q.startsWith('SELECT g.*, c.name AS category_name FROM gigs g')) {
      const list = tables.gigs
        .filter((g) => g.employer_id === params[0])
        .map((g) => ({
          ...g,
          category_name: tables.gig_categories.find((c) => c.id === g.category_id)?.name || null,
        }))
        .sort((a, b) => b.id - a.id);
      return [list];
    }

    if (q.startsWith('SELECT * FROM gig_requirements WHERE gig_id IN')) {
      return [tables.gig_requirements.filter((r) => params.includes(r.gig_id))];
    }

    if (q.startsWith('UPDATE employers SET company_name = COALESCE') && q.includes('WHERE id = ?')) {
      const e = tables.employers.find((x) => x.id === params[3]);
      if (e) {
        if (params[0] !== null) e.company_name = params[0];
        if (params[1] !== null) e.contact_name = params[1];
        if (params[2] !== null) e.city = params[2];
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE employer_profiles SET company_name = COALESCE')) {
      const p = tables.employer_profiles.find((x) => x.employer_id === params[10]);
      if (p) {
        if (params[0] !== null) p.company_name = params[0];
        p.business_type = params[1];
        p.registration_number = params[2];
        p.tax_id = params[3];
        p.description = params[4];
        p.website = params[5];
        p.address_line = params[6];
        p.city = params[7];
        p.state = params[8];
        p.pincode = params[9];
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE employer_profiles SET logo_path = ?')) {
      const p = tables.employer_profiles.find((x) => x.employer_id === params[1]);
      if (p) p.logo_path = params[0];
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO employer_documents')) {
      const doc = {
        id: nextIds.ed++,
        employer_id: params[0],
        document_type: params[1],
        document_name: params[2],
        document_number_masked: params[3],
        file_path: params[4],
        mime_type: params[5],
        file_size: params[6],
        status: 'pending',
        uploaded_at: new Date(),
      };
      tables.employer_documents.push(doc);
      return [{ insertId: doc.id }];
    }

    if (q.startsWith('UPDATE employer_verification SET status =')) {
      const v = tables.employer_verification.find((x) => x.employer_id === params[0]);
      if (v && v.status !== 'verified') {
        v.status = 'pending';
        v.submitted_at = v.submitted_at || new Date();
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE employers SET verification_status =')) {
      const e = tables.employers.find((x) => x.id === params[0]);
      if (e && e.verification_status !== 'verified') e.verification_status = 'pending';
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('DELETE FROM employer_documents WHERE id = ?')) {
      const idx = tables.employer_documents.findIndex((d) => d.id === params[0] && d.employer_id === params[1]);
      if (idx === -1) return [{ affectedRows: 0 }];
      tables.employer_documents.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO gigs')) {
      const g = {
        id: nextIds.gigs++,
        employer_id: params[0],
        category_id: params[1],
        core_category: 'semi_skilled',
        work_mode: 'physical',
        duration_tag: 'daily',
        engagement_type: 'part_time',
        is_instant: 0,
        urgency_minutes: null,
        is_replacement: 0,
        title: params[2],
        description: params[3],
        location_city: params[4],
        location_area: params[5],
        address: params[6],
        base_wage: params[7],
        wage_type: params[8],
        shift_date: params[9],
        start_time: params[10],
        end_time: params[11],
        workers_needed: params[12],
        status: 'open',
        created_at: new Date(),
        updated_at: new Date(),
      };
      tables.gigs.push(g);
      return [{ insertId: g.id }];
    }

    if (q.startsWith('UPDATE gigs SET core_category = ?')) {
      const g = tables.gigs.find((x) => x.id === Number(params[params.length - 1]));
      if (g) {
        if (q.includes("work_mode = 'physical'") && q.includes('is_instant = 1')) {
          g.core_category = params[0];
          g.work_mode = 'physical';
          g.duration_tag = params[1];
          g.engagement_type = 'part_time';
          g.is_instant = 1;
          g.urgency_minutes = params[2];
          g.is_replacement = params[3];
        } else {
          g.core_category = params[0];
          g.work_mode = params[1];
          g.duration_tag = params[2];
          g.engagement_type = params[3];
          g.is_instant = params[4];
          g.urgency_minutes = params[5];
          g.is_replacement = params[6];
        }
      }
      return [{ affectedRows: g ? 1 : 0 }];
    }

    if (q.startsWith('INSERT INTO gig_requirements')) {
      const r = {
        id: nextIds.gr++,
        gig_id: params[0],
        required_skill: params[1],
        min_experience_years: params[2],
        notes: params[3],
      };
      tables.gig_requirements.push(r);
      return [{ insertId: r.id }];
    }

    if (q.startsWith('SELECT id, status, wage_type FROM gigs WHERE id = ? AND employer_id = ?')) {
      return [tables.gigs.filter((g) => g.id === params[0] && g.employer_id === params[1])];
    }

    if (q.startsWith('UPDATE gigs SET category_id = ?')) {
      const g = tables.gigs.find((x) => x.id === params[13] && x.employer_id === params[14]);
      if (g) {
        g.category_id = params[0];
        g.title = params[1];
        g.description = params[2];
        g.location_city = params[3];
        g.location_area = params[4];
        g.address = params[5];
        g.base_wage = params[6];
        g.wage_type = params[7];
        g.shift_date = params[8];
        g.start_time = params[9];
        g.end_time = params[10];
        g.workers_needed = params[11];
        g.status = params[12];
        g.updated_at = new Date();
      }
      return [{ affectedRows: g ? 1 : 0 }];
    }

    if (q.startsWith('DELETE FROM gig_requirements WHERE gig_id = ?')) {
      tables.gig_requirements = tables.gig_requirements.filter((r) => r.gig_id !== params[0]);
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('DELETE FROM gigs WHERE id = ? AND employer_id = ?')) {
      const idx = tables.gigs.findIndex((g) => g.id === params[0] && g.employer_id === params[1]);
      if (idx === -1) return [{ affectedRows: 0 }];
      tables.gigs.splice(idx, 1);
      tables.gig_requirements = tables.gig_requirements.filter((r) => r.gig_id !== params[0]);
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT w.id, w.full_name, w.primary_skill, w.city, w.kyc_status, w.availability_status, wp.bio')) {
      return [
        tables.workers.map((w) => {
          const wp = tables.worker_profiles.find((p) => p.worker_id === w.id) || {};
          return { ...w, bio: wp.bio || null, hourly_rate_min: wp.hourly_rate_min || null, daily_rate_min: wp.daily_rate_min || null, profile_photo_path: wp.profile_photo_path || null };
        }),
      ];
    }

    if (q.startsWith('SELECT worker_id, skill_name, proficiency_level FROM worker_skills')) {
      return [tables.worker_skills];
    }
    if (q.startsWith('SELECT id, worker_id, title, video_path, duration_seconds, core_category, extracted_keywords_json FROM worker_skill_videos')) {
      return [tables.worker_skill_videos];
    }
    if (q.startsWith('SELECT id, title, description, video_path, duration_seconds, core_category, extracted_keywords_json, created_at FROM worker_skill_videos WHERE worker_id = ?')) {
      return [tables.worker_skill_videos.filter((v) => v.worker_id === Number(params[0])).sort((a, b) => b.id - a.id)];
    }

    if (q.startsWith('SELECT w.id, w.full_name, w.primary_skill, w.city, w.kyc_status, w.availability_status FROM workers w WHERE w.id = ?')) {
      return [tables.workers.filter((w) => w.id === params[0])];
    }

    if (q.startsWith('SELECT bio, city, state, profile_photo_path')) {
      return [tables.worker_profiles.filter((p) => p.worker_id === params[0])];
    }
    if (q.startsWith('SELECT skill_name, proficiency_level, years_experience FROM worker_skills')) {
      return [tables.worker_skills.filter((s) => s.worker_id === params[0])];
    }
    if (q.startsWith('SELECT institution, qualification, field_of_study')) {
      return [tables.worker_education.filter((e) => e.worker_id === params[0])];
    }
    if (q.startsWith('SELECT job_title, company_name, start_date')) {
      return [tables.worker_experience.filter((x) => x.worker_id === params[0])];
    }
    if (q.startsWith('SELECT is_available, preferred_shift, days_available FROM worker_availability')) {
      return [tables.worker_availability.filter((a) => a.worker_id === params[0])];
    }

    // Phase 5 KYC & Admin Overview queries
    if (q.startsWith('SELECT COUNT(*) AS count FROM workers')) {
      return [[{ count: tables.workers.length }]];
    }
    if (q.startsWith('SELECT COUNT(*) AS count FROM employers')) {
      return [[{ count: tables.employers.length }]];
    }
    if (q.startsWith('SELECT SUM(CASE WHEN status IN') && q.includes('FROM kyc_submissions')) {
      const pendingCount = tables.kyc_submissions.filter((s) => ['pending', 'under_review'].includes(s.status)).length;
      const approvedCount = tables.kyc_submissions.filter((s) => s.status === 'approved').length;
      const rejectedCount = tables.kyc_submissions.filter((s) => s.status === 'rejected').length;
      return [[{ pendingCount, approvedCount, rejectedCount }]];
    }

    if (q.startsWith('SELECT id, status, resubmission_count FROM kyc_submissions WHERE user_id = ?')) {
      return [tables.kyc_submissions.filter((s) => s.user_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM kyc_submissions WHERE user_id = ?')) {
      return [tables.kyc_submissions.filter((s) => s.user_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM kyc_submissions WHERE id = ?')) {
      return [tables.kyc_submissions.filter((s) => s.id === params[0])];
    }

    if (q.startsWith('INSERT INTO kyc_submissions')) {
      const sub = {
        id: nextIds.kycSub++,
        user_id: params[0],
        subject_type: params[1],
        status: 'pending',
        rejection_reason: null,
        resubmission_count: 0,
        submitted_at: new Date(),
        reviewed_by: null,
        reviewed_at: null,
      };
      tables.kyc_submissions.push(sub);
      return [{ insertId: sub.id }];
    }

    if (q.startsWith("UPDATE kyc_submissions SET status = 'pending'")) {
      const sub = tables.kyc_submissions.find((s) => s.id === params[1]);
      if (sub) {
        sub.status = 'pending';
        sub.rejection_reason = null;
        sub.resubmission_count = params[0];
        sub.submitted_at = new Date();
        sub.reviewed_by = null;
        sub.reviewed_at = null;
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith("UPDATE kyc_submissions SET status = 'approved'")) {
      const sub = tables.kyc_submissions.find((s) => s.id === params[1]);
      if (sub) {
        sub.status = 'approved';
        sub.rejection_reason = null;
        sub.reviewed_by = params[0];
        sub.reviewed_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith("UPDATE kyc_submissions SET status = 'rejected'")) {
      const sub = tables.kyc_submissions.find((s) => s.id === params[2]);
      if (sub) {
        sub.status = 'rejected';
        sub.rejection_reason = params[0];
        sub.reviewed_by = params[1];
        sub.reviewed_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE kyc_submissions SET status = ?, rejection_reason = ?')) {
      const sub = tables.kyc_submissions.find((s) => s.id === params[3]);
      if (sub) {
        sub.status = params[0];
        sub.rejection_reason = params[1];
        sub.reviewed_by = params[2];
        sub.reviewed_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO kyc_documents')) {
      const d = {
        id: nextIds.kycDoc++,
        submission_id: params[0],
        user_id: params[1],
        document_type: params[2],
        document_name: params[3],
        document_number_masked: params[4],
        file_path: params[5],
        status: 'pending',
        rejection_reason: null,
        reviewed_by: null,
        reviewed_at: null,
        created_at: new Date(),
      };
      tables.kyc_documents.push(d);
      return [{ insertId: d.id }];
    }

    if (q.startsWith('SELECT * FROM kyc_documents WHERE submission_id = ?')) {
      return [tables.kyc_documents.filter((d) => d.submission_id === params[0]).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM kyc_documents WHERE submission_id IN')) {
      return [tables.kyc_documents.filter((d) => params.includes(d.submission_id)).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM kyc_documents WHERE id = ?')) {
      return [tables.kyc_documents.filter((d) => d.id === params[0])];
    }
    if (q.startsWith('SELECT status FROM kyc_documents WHERE submission_id = ?')) {
      return [tables.kyc_documents.filter((d) => d.submission_id === params[0]).map((d) => ({ status: d.status }))];
    }

    if (q.startsWith("UPDATE kyc_documents SET status = 'approved'")) {
      tables.kyc_documents.forEach((d) => {
        if (d.submission_id === params[1] && d.status !== 'approved') {
          d.status = 'approved';
          d.rejection_reason = null;
          d.reviewed_by = params[0];
          d.reviewed_at = new Date();
        }
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE kyc_documents SET status = 'rejected'")) {
      tables.kyc_documents.forEach((d) => {
        if (d.submission_id === params[2] && d.status === 'pending') {
          d.status = 'rejected';
          d.rejection_reason = params[0];
          d.reviewed_by = params[1];
          d.reviewed_at = new Date();
        }
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE kyc_documents SET status = ?, rejection_reason = ?')) {
      const d = tables.kyc_documents.find((x) => x.id === params[3]);
      if (d) {
        d.status = params[0];
        d.rejection_reason = params[1];
        d.reviewed_by = params[2];
        d.reviewed_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('INSERT INTO kyc_verification_logs')) {
      const l = {
        id: nextIds.kycLog++,
        submission_id: params[0],
        actor_user_id: params[1],
        action: params[2],
        reason: params[3],
        created_at: new Date(),
      };
      tables.kyc_verification_logs.push(l);
      return [{ insertId: l.id }];
    }

    if (q.startsWith('SELECT * FROM kyc_verification_logs WHERE submission_id = ?')) {
      return [tables.kyc_verification_logs.filter((l) => l.submission_id === params[0]).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM kyc_verification_logs WHERE submission_id IN')) {
      return [tables.kyc_verification_logs.filter((l) => params.includes(l.submission_id)).sort((a, b) => b.id - a.id)];
    }

    if (q.startsWith("UPDATE workers SET kyc_status = 'pending' WHERE user_id = ?")) {
      const w = tables.workers.find((x) => x.user_id === params[0]);
      if (w) w.kyc_status = 'pending';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE workers SET kyc_status = ? WHERE user_id = ?')) {
      const w = tables.workers.find((x) => x.user_id === params[1]);
      if (w) w.kyc_status = params[0];
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith("UPDATE employers SET verification_status = 'pending' WHERE user_id = ?")) {
      const e = tables.employers.find((x) => x.user_id === params[0]);
      if (e) e.verification_status = 'pending';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE employers SET verification_status = ? WHERE user_id = ?')) {
      const e = tables.employers.find((x) => x.user_id === params[1]);
      if (e) e.verification_status = params[0];
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT id FROM workers WHERE user_id = ?')) {
      return [tables.workers.filter((w) => w.user_id === params[0]).map((w) => ({ id: w.id }))];
    }
    if (q.startsWith('SELECT id FROM employers WHERE user_id = ?')) {
      return [tables.employers.filter((e) => e.user_id === params[0]).map((e) => ({ id: e.id }))];
    }

    if (q.startsWith("UPDATE employer_verification SET status = 'pending', submitted_at = NOW(), notes = NULL")) {
      const v = tables.employer_verification.find((x) => x.employer_id === params[0]);
      if (v) {
        v.status = 'pending';
        v.notes = null;
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE employer_verification SET status = ?, verified_by = ?')) {
      const v = tables.employer_verification.find((x) => x.employer_id === params[3]);
      if (v) {
        v.status = params[0];
        v.verified_by = params[1];
        v.notes = params[2];
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('UPDATE worker_documents wd INNER JOIN workers w')) {
      const w = tables.workers.find((x) => x.user_id === params[0]);
      if (w) {
        tables.worker_documents.forEach((d) => {
          if (d.worker_id === w.id && d.document_type === 'gov_id') {
            if (q.includes("SET wd.status = 'approved'")) d.status = 'approved';
            else if (d.status === 'pending') d.status = 'rejected';
          }
        });
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE employer_documents ed INNER JOIN employers e')) {
      const e = tables.employers.find((x) => x.user_id === params[0]);
      if (e) {
        tables.employer_documents.forEach((d) => {
          if (d.employer_id === e.id) {
            if (q.includes("SET ed.status = 'approved'")) d.status = 'approved';
            else if (d.status === 'pending') d.status = 'rejected';
          }
        });
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE worker_documents SET status = ? WHERE file_path = ?')) {
      tables.worker_documents.forEach((d) => {
        if (d.file_path === params[1]) d.status = params[0];
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE employer_documents SET status = ? WHERE file_path = ?')) {
      tables.employer_documents.forEach((d) => {
        if (d.file_path === params[1]) d.status = params[0];
      });
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT ks.*, u.email, u.phone')) {
      let rows = tables.kyc_submissions.map((ks) => {
        const u = tables.users.find((x) => x.id === ks.user_id) || {};
        const w = tables.workers.find((x) => x.user_id === ks.user_id) || {};
        const e = tables.employers.find((x) => x.user_id === ks.user_id) || {};
        return {
          ...ks,
          email: u.email,
          phone: u.phone,
          worker_name: w.full_name || null,
          worker_city: w.city || null,
          employer_company: e.company_name || null,
          employer_contact: e.contact_name || null,
          employer_city: e.city || null,
        };
      });
      if (q.includes('ks.subject_type = ?') && q.includes('ks.status = ?')) {
        rows = rows.filter((r) => r.subject_type === params[0] && r.status === params[1]);
      } else if (q.includes('ks.subject_type = ?')) {
        rows = rows.filter((r) => r.subject_type === params[0]);
      } else if (q.includes('ks.status = ?')) {
        rows = rows.filter((r) => r.status === params[0]);
      }
      return [rows.sort((a, b) => b.id - a.id)];
    }

    if (q.startsWith('SELECT l.*, ks.subject_type')) {
      const rows = tables.kyc_verification_logs
        .map((l) => {
          const ks = tables.kyc_submissions.find((s) => s.id === l.submission_id) || {};
          const u = tables.users.find((x) => x.id === ks.user_id) || {};
          const w = tables.workers.find((x) => x.user_id === ks.user_id) || {};
          const e = tables.employers.find((x) => x.user_id === ks.user_id) || {};
          return {
            ...l,
            subject_type: ks.subject_type,
            subject_email: u.email,
            worker_name: w.full_name || null,
            employer_company: e.company_name || null,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }

    // Phase 6 Gig Search, Matching, Applications & Shortlists
    if (q.startsWith('SELECT SUM(CASE WHEN status IN') && q.includes('FROM gig_applications')) {
      const apps = tables.gig_applications.filter((a) => a.worker_id === params[0]);
      const activeApps = apps.filter((a) => ['applied', 'shortlisted', 'negotiating', 'accepted'].includes(a.status)).length;
      const acceptedApps = apps.filter((a) => a.status === 'accepted').length;
      return [[{ activeApps, acceptedApps }]];
    }

    if (q.startsWith('SELECT ga.id, ga.gig_id, ga.status, ga.expected_wage AS wage')) {
      const rows = tables.gig_applications
        .filter((a) => a.worker_id === params[0])
        .map((a) => {
          const g = tables.gigs.find((x) => x.id === a.gig_id) || {};
          const e = tables.employers.find((x) => x.id === g.employer_id) || {};
          return {
            id: a.id,
            gig_id: a.gig_id,
            status: a.status,
            wage: a.expected_wage,
            date: a.applied_at,
            title: g.title,
            location_city: g.location_city,
            wage_type: g.wage_type,
            company: e.company_name,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }

    if (q.startsWith('SELECT COUNT(*) AS count FROM gig_applications ga')) {
      const empGigs = new Set(tables.gigs.filter((g) => g.employer_id === params[0]).map((g) => g.id));
      const count = tables.gig_applications.filter((a) => empGigs.has(a.gig_id) && a.status !== 'withdrawn').length;
      return [[{ count }]];
    }

    if (q.startsWith('SELECT ga.*, g.title AS gig_title, w.full_name')) {
      const empGigs = new Map(tables.gigs.filter((g) => g.employer_id === params[0]).map((g) => [g.id, g]));
      const rows = tables.gig_applications
        .filter((a) => empGigs.has(a.gig_id))
        .map((a) => {
          const g = empGigs.get(a.gig_id);
          const w = tables.workers.find((x) => x.id === a.worker_id) || {};
          return {
            ...a,
            gig_title: g.title,
            full_name: w.full_name,
            primary_skill: w.primary_skill,
            worker_city: w.city,
            kyc_status: w.kyc_status,
          };
        });
      return [rows];
    }

    if (q.startsWith('SELECT g.*, c.name AS category_name, e.company_name') && q.includes("WHERE g.status = 'open'")) {
      let rows = tables.gigs
        .filter((g) => g.status === 'open')
        .map((g) => {
          const e = tables.employers.find((x) => x.id === g.employer_id) || {};
          const c = tables.gig_categories.find((x) => x.id === g.category_id) || {};
          return {
            ...g,
            category_name: c.name || null,
            company_name: e.company_name,
            employer_verification: e.verification_status,
          };
        });
      let pIdx = 0;
      if (q.includes('(g.title LIKE ? OR g.description LIKE ?)')) {
        const kw = params[pIdx].replace(/%/g, '').toLowerCase();
        rows = rows.filter((g) => g.title.toLowerCase().includes(kw) || g.description.toLowerCase().includes(kw));
        pIdx += 2;
      }
      if (q.includes('g.category_id = ?')) {
        const catId = params[pIdx++];
        rows = rows.filter((g) => g.category_id === catId);
      }
      if (q.includes('g.base_wage >= ?')) {
        const minW = params[pIdx++];
        rows = rows.filter((g) => Number(g.base_wage) >= minW);
      }
      if (q.includes('g.base_wage <= ?')) {
        const maxW = params[pIdx++];
        rows = rows.filter((g) => Number(g.base_wage) <= maxW);
      }
      if (q.includes('g.wage_type = ?')) {
        const wt = params[pIdx++];
        rows = rows.filter((g) => g.wage_type === wt);
      }
      if (q.includes('g.core_category = ?')) {
        const cc = params[pIdx++];
        rows = rows.filter((g) => g.core_category === cc);
      }
      if (q.includes('g.work_mode = ?')) {
        const wm = params[pIdx++];
        rows = rows.filter((g) => g.work_mode === wm);
      }
      if (q.includes('g.duration_tag = ?')) {
        const dt = params[pIdx++];
        rows = rows.filter((g) => g.duration_tag === dt);
      }
      if (q.includes('g.engagement_type = ?')) {
        const et = params[pIdx++];
        rows = rows.filter((g) => g.engagement_type === et);
      }
      if (q.includes('g.is_instant = 1')) {
        rows = rows.filter((g) => Number(g.is_instant) === 1);
      }
      if (q.includes('(g.location_city LIKE ? OR g.location_area LIKE ?)')) {
        const loc = params[pIdx].replace(/%/g, '').toLowerCase();
        rows = rows.filter(
          (g) =>
            (g.location_city && g.location_city.toLowerCase().includes(loc)) ||
            (g.location_area && g.location_area.toLowerCase().includes(loc))
        );
      }
      return [rows.sort((a, b) => b.id - a.id)];
    }

    if (q.startsWith('SELECT g.*, c.name AS category_name, e.company_name') && q.includes('WHERE g.id = ?')) {
      const rows = tables.gigs
        .filter((g) => g.id === params[0])
        .map((g) => {
          const e = tables.employers.find((x) => x.id === g.employer_id) || {};
          const c = tables.gig_categories.find((x) => x.id === g.category_id) || {};
          return {
            ...g,
            category_name: c.name || null,
            company_name: e.company_name,
            contact_name: e.contact_name,
            employer_verification: e.verification_status,
          };
        });
      return [rows];
    }

    if (q.startsWith('SELECT is_available FROM worker_availability WHERE worker_id = ?')) {
      return [tables.worker_availability.filter((a) => a.worker_id === params[0]).map((a) => ({ is_available: a.is_available }))];
    }

    if (q.startsWith('INSERT INTO worker_matches')) {
      const existing = tables.worker_matches.find((m) => m.gig_id === params[0] && m.worker_id === params[1]);
      if (existing) {
        existing.match_score = params[2];
        existing.matched_skills_json = params[3];
        existing.availability_match = params[4];
      } else {
        tables.worker_matches.push({
          id: nextIds.matches++,
          gig_id: params[0],
          worker_id: params[1],
          match_score: params[2],
          matched_skills_json: params[3],
          availability_match: params[4],
        });
      }
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT id, status, base_wage FROM gigs WHERE id = ?')) {
      return [tables.gigs.filter((g) => g.id === params[0])];
    }
    if (q.startsWith('SELECT id, status FROM gig_applications WHERE gig_id = ? AND worker_id = ?')) {
      return [tables.gig_applications.filter((a) => a.gig_id === params[0] && a.worker_id === params[1])];
    }
    if (q.startsWith("UPDATE gig_applications SET status = 'applied'")) {
      const app = tables.gig_applications.find((a) => a.id === params[2]);
      if (app) {
        app.status = 'applied';
        app.cover_note = params[0];
        app.expected_wage = params[1];
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO gig_applications (gig_id, worker_id, cover_note, status, decision_note)')) {
      const app = {
        id: nextIds.apps++,
        gig_id: Number(params[0]),
        worker_id: Number(params[1]),
        cover_note: 'Direct employer hire offer',
        expected_wage: null,
        status: 'accepted',
        decision_note: params[2],
        applied_at: new Date(),
      };
      tables.gig_applications.push(app);
      return [{ insertId: app.id }];
    }
    if (q.startsWith('INSERT INTO gig_applications')) {
      const app = {
        id: nextIds.apps++,
        gig_id: params[0],
        worker_id: params[1],
        cover_note: params[2],
        expected_wage: params[3],
        status: 'applied',
        decision_note: null,
        applied_at: new Date(),
      };
      tables.gig_applications.push(app);
      return [{ insertId: app.id }];
    }

    if (q.startsWith('SELECT ga.*, g.title AS gig_title, g.location_city') && q.includes('FROM gig_applications')) {
      const rows = tables.gig_applications
        .filter((a) => a.worker_id === params[0])
        .map((a) => {
          const g = tables.gigs.find((x) => x.id === a.gig_id) || {};
          const e = tables.employers.find((x) => x.id === g.employer_id) || {};
          return {
            ...a,
            gig_title: g.title,
            location_city: g.location_city,
            base_wage: g.base_wage,
            wage_type: g.wage_type,
            shift_date: g.shift_date,
            gig_status: g.status,
            company_name: e.company_name,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }

    if (q.startsWith('SELECT * FROM gig_applications WHERE id = ? AND worker_id = ?')) {
      return [tables.gig_applications.filter((a) => a.id === params[0] && a.worker_id === params[1])];
    }
    if (q.startsWith("UPDATE gig_applications SET status = 'withdrawn'")) {
      const app = tables.gig_applications.find((a) => a.id === params[0]);
      if (app) app.status = 'withdrawn';
      return [{ affectedRows: 1 }];
    }

    if (q.startsWith('SELECT ga.*, g.title AS gig_title, g.base_wage')) {
      const empId = params[0];
      const gigFilter = params.length > 1 ? params[1] : null;
      const rows = tables.gig_applications
        .filter((a) => {
          const g = tables.gigs.find((x) => x.id === a.gig_id);
          if (!g || g.employer_id !== empId) return false;
          if (gigFilter && g.id !== gigFilter) return false;
          return true;
        })
        .map((a) => {
          const g = tables.gigs.find((x) => x.id === a.gig_id);
          const w = tables.workers.find((x) => x.id === a.worker_id) || {};
          const sl = tables.gig_shortlists.find((s) => s.gig_id === a.gig_id && s.worker_id === a.worker_id);
          const wm = tables.worker_matches.find((m) => m.gig_id === a.gig_id && m.worker_id === a.worker_id);
          return {
            ...a,
            gig_title: g.title,
            base_wage: g.base_wage,
            wage_type: g.wage_type,
            gig_city: g.location_city,
            full_name: w.full_name,
            primary_skill: w.primary_skill,
            worker_city: w.city,
            kyc_status: w.kyc_status,
            availability_status: w.availability_status,
            shortlist_id: sl ? sl.id : null,
            match_score: wm ? wm.match_score : null,
          };
        });
      return [rows];
    }

    if (q.startsWith('SELECT * FROM gigs WHERE id = ? AND employer_id = ?')) {
      return [tables.gigs.filter((g) => g.id === params[0] && g.employer_id === params[1])];
    }
    if (q.startsWith('SELECT id FROM gigs WHERE id = ? AND employer_id = ?')) {
      return [tables.gigs.filter((g) => g.id === params[0] && g.employer_id === params[1]).map((g) => ({ id: g.id }))];
    }
    if (q.startsWith('SELECT * FROM gig_requirements WHERE gig_id = ?')) {
      return [tables.gig_requirements.filter((r) => r.gig_id === params[0])];
    }
    if (q.startsWith('SELECT id, full_name, primary_skill, city, kyc_status, availability_status FROM workers')) {
      return [tables.workers];
    }
    if (q === 'SELECT * FROM worker_skills') {
      return [tables.worker_skills];
    }
    if (q === 'SELECT worker_id, is_available FROM worker_availability') {
      return [tables.worker_availability];
    }
    if (q.startsWith('SELECT worker_id FROM gig_shortlists WHERE gig_id = ?')) {
      return [tables.gig_shortlists.filter((s) => s.gig_id === params[0]).map((s) => ({ worker_id: s.worker_id }))];
    }
    if (q.startsWith('INSERT INTO gig_shortlists')) {
      const existing = tables.gig_shortlists.find((s) => s.gig_id === params[0] && s.worker_id === params[2]);
      if (existing) {
        existing.notes = params[3];
      } else {
        tables.gig_shortlists.push({
          id: nextIds.shortlists++,
          gig_id: params[0],
          employer_id: params[1],
          worker_id: params[2],
          notes: params[3],
        });
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE gig_applications SET status = 'shortlisted'")) {
      const app = tables.gig_applications.find(
        (a) => a.gig_id === params[0] && a.worker_id === params[1] && a.status === 'applied'
      );
      if (app) app.status = 'shortlisted';
      return [{ affectedRows: app ? 1 : 0 }];
    }
    if (q.startsWith('SELECT ga.id, ga.gig_id, ga.worker_id, ga.status FROM gig_applications ga')) {
      const rows = tables.gig_applications
        .filter((a) => {
          const g = tables.gigs.find((x) => x.id === a.gig_id);
          return a.id === params[0] && g && g.employer_id === params[1];
        })
        .map((a) => ({ id: a.id, gig_id: a.gig_id, worker_id: a.worker_id, status: a.status }));
      return [rows];
    }
    if (q.startsWith('UPDATE gig_applications SET status = ?, decision_note = ?')) {
      const app = tables.gig_applications.find((a) => a.id === params[2]);
      if (app) {
        app.status = params[0];
        app.decision_note = params[1];
      }
      return [{ affectedRows: 1 }];
    }

    // Phase 7 Wage Negotiation queries
    if (q.startsWith('SELECT id, full_name FROM workers WHERE user_id = ?')) {
      return [tables.workers.filter((w) => w.user_id === params[0]).map((w) => ({ id: w.id, full_name: w.full_name }))];
    }
    if (q.startsWith('SELECT id, company_name FROM employers WHERE user_id = ?')) {
      return [tables.employers.filter((e) => e.user_id === params[0]).map((e) => ({ id: e.id, company_name: e.company_name }))];
    }
    if (q.startsWith('SELECT user_id FROM employers WHERE id = ?')) {
      return [tables.employers.filter((e) => e.id === params[0]).map((e) => ({ user_id: e.user_id }))];
    }
    if (q.startsWith('SELECT id, employer_id, base_wage, wage_type, status FROM gigs WHERE id = ?')) {
      return [tables.gigs.filter((g) => g.id === params[0])];
    }
    if (q.startsWith('SELECT id, gig_id, worker_id FROM gig_applications WHERE id = ?')) {
      return [tables.gig_applications.filter((a) => a.id === params[0])];
    }
    if (q.startsWith('SELECT id FROM gig_applications WHERE gig_id = ? AND worker_id = ?')) {
      return [tables.gig_applications.filter((a) => a.gig_id === params[0] && a.worker_id === params[1]).map((a) => ({ id: a.id }))];
    }
    if (q.startsWith('SELECT id FROM negotiations WHERE gig_id = ? AND worker_id = ?')) {
      return [tables.negotiations.filter((n) => n.gig_id === params[0] && n.worker_id === params[1]).map((n) => ({ id: n.id }))];
    }
    if (q.startsWith('INSERT INTO negotiations')) {
      const neg = {
        id: nextIds.negs++,
        gig_id: params[0],
        application_id: params[1],
        employer_id: params[2],
        worker_id: params[3],
        base_wage: params[4],
        current_offer: params[5],
        agreed_wage: null,
        last_actor_role: params[6],
        status: 'open',
        created_at: new Date(),
        updated_at: new Date(),
      };
      tables.negotiations.push(neg);
      return [{ insertId: neg.id }];
    }
    if (q.startsWith('INSERT INTO wage_offers')) {
      const o = {
        id: nextIds.offers++,
        negotiation_id: params[0],
        offered_by_role: params[1],
        offered_by_user_id: params[2],
        amount: params[3],
        offer_type: params[4],
        status: q.includes("'superseded'") ? 'superseded' : 'pending',
        created_at: new Date(),
      };
      tables.wage_offers.push(o);
      return [{ insertId: o.id }];
    }
    if (q.startsWith('INSERT INTO negotiation_messages')) {
      const m = {
        id: nextIds.negMsgs++,
        negotiation_id: params[0],
        sender_user_id: params[1],
        sender_role: params[2],
        message_text: params[3],
        created_at: new Date(),
      };
      tables.negotiation_messages.push(m);
      return [{ insertId: m.id }];
    }
    if (q.startsWith("UPDATE gig_applications SET status = 'negotiating'")) {
      const app = tables.gig_applications.find((a) => a.id === params[0] && ['applied', 'shortlisted'].includes(a.status));
      if (app) app.status = 'negotiating';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT n.*, g.title AS gig_title, g.wage_type, g.location_city')) {
      let rows = tables.negotiations.map((n) => {
        const g = tables.gigs.find((x) => x.id === n.gig_id) || {};
        const e = tables.employers.find((x) => x.id === n.employer_id) || {};
        const w = tables.workers.find((x) => x.id === n.worker_id) || {};
        return {
          ...n,
          gig_title: g.title,
          wage_type: g.wage_type,
          location_city: g.location_city,
          company_name: e.company_name,
          worker_name: w.full_name,
        };
      });
      if (q.includes('WHERE n.id = ?')) rows = rows.filter((n) => n.id === params[0]);
      else if (q.includes('WHERE n.worker_id = ?')) rows = rows.filter((n) => n.worker_id === params[0]);
      else if (q.includes('WHERE n.employer_id = ?')) rows = rows.filter((n) => n.employer_id === params[0]);
      return [rows];
    }
    if (q.startsWith('SELECT ga.*, g.title AS gig_title, g.location_city, e.company_name') && q.includes('FROM gig_agreements')) {
      let rows = tables.gig_agreements.map((ga) => {
        const g = tables.gigs.find((x) => x.id === ga.gig_id) || {};
        const e = tables.employers.find((x) => x.id === ga.employer_id) || {};
        const w = tables.workers.find((x) => x.id === ga.worker_id) || {};
        return {
          ...ga,
          gig_title: g.title,
          location_city: g.location_city,
          company_name: e.company_name,
          worker_name: w.full_name,
        };
      });
      if (q.includes('WHERE ga.worker_id = ?')) rows = rows.filter((r) => r.worker_id === params[0]);
      else if (q.includes('WHERE ga.employer_id = ?')) rows = rows.filter((r) => r.employer_id === params[0]);
      return [rows];
    }
    if (q.startsWith('SELECT * FROM wage_offers WHERE negotiation_id = ?')) {
      return [tables.wage_offers.filter((o) => o.negotiation_id === params[0]).sort((a, b) => a.id - b.id)];
    }
    if (q.startsWith('SELECT * FROM negotiation_messages WHERE negotiation_id = ?')) {
      return [tables.negotiation_messages.filter((m) => m.negotiation_id === params[0]).sort((a, b) => a.id - b.id)];
    }
    if (q.startsWith('SELECT * FROM gig_agreements WHERE negotiation_id = ?')) {
      return [tables.gig_agreements.filter((a) => a.negotiation_id === params[0])];
    }
    if (q.startsWith("UPDATE wage_offers SET status = 'superseded'")) {
      tables.wage_offers.forEach((o) => {
        if (o.negotiation_id === params[0] && o.status === 'pending') o.status = 'superseded';
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE wage_offers SET status = 'accepted'")) {
      tables.wage_offers.forEach((o) => {
        if (o.negotiation_id === params[0] && o.status === 'pending') o.status = 'accepted';
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE wage_offers SET status = 'rejected'")) {
      tables.wage_offers.forEach((o) => {
        if (o.negotiation_id === params[0] && o.status === 'pending') o.status = 'rejected';
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE negotiations SET current_offer = ?')) {
      const n = tables.negotiations.find((x) => x.id === params[2]);
      if (n) {
        n.current_offer = params[0];
        n.last_actor_role = params[1];
        n.status = 'countered';
        n.updated_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE negotiations SET agreed_wage = current_offer')) {
      const n = tables.negotiations.find((x) => x.id === params[0]);
      if (n) {
        n.agreed_wage = n.current_offer;
        n.status = 'accepted';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE negotiations SET status = 'rejected'")) {
      const n = tables.negotiations.find((x) => x.id === params[0]);
      if (n) n.status = 'rejected';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO gig_agreements')) {
      const ag = {
        id: nextIds.agreements++,
        negotiation_id: params[0],
        gig_id: params[1],
        employer_id: params[2],
        worker_id: params[3],
        final_wage: params[4],
        wage_type: params[5],
        status: 'active',
        agreed_at: new Date(),
      };
      tables.gig_agreements.push(ag);
      return [{ insertId: ag.id }];
    }
    if (q.startsWith("UPDATE gig_applications SET status = 'accepted' WHERE id = ?")) {
      const app = tables.gig_applications.find((a) => a.id === params[0]);
      if (app) app.status = 'accepted';
      return [{ affectedRows: 1 }];
    }

    // Phase 8 Chat & Moderation queries
    if (q.startsWith('SELECT * FROM conversation_members WHERE conversation_id = ? AND user_id = ?')) {
      return [tables.conversation_members.filter((m) => m.conversation_id === params[0] && m.user_id === params[1])];
    }
    if (q.startsWith('SELECT u.id AS user_id, u.role, u.last_seen_at, e.id AS employer_id')) {
      const rows = tables.employers
        .map((e) => {
          const u = tables.users.find((x) => x.id === e.user_id) || {};
          return { user_id: u.id, role: u.role, last_seen_at: u.last_seen_at, employer_id: e.id, display_name: e.company_name, city: e.city, status: u.status };
        })
        .filter((r) => r.status !== 'suspended');
      return [rows];
    }
    if (q.startsWith('SELECT u.id AS user_id, u.role, u.last_seen_at, w.id AS worker_id')) {
      const rows = tables.workers
        .map((w) => {
          const u = tables.users.find((x) => x.id === w.user_id) || {};
          return { user_id: u.id, role: u.role, last_seen_at: u.last_seen_at, worker_id: w.id, display_name: w.full_name, primary_skill: w.primary_skill, city: w.city, status: u.status };
        })
        .filter((r) => r.status !== 'suspended');
      return [rows];
    }
    if (q.startsWith('SELECT c.id, c.gig_id, c.last_message_at, c.created_at, g.title AS gig_title')) {
      const rows = tables.conversation_members
        .filter((cm) => cm.user_id === params[0])
        .map((cm) => {
          const c = tables.conversations.find((x) => x.id === cm.conversation_id) || {};
          const g = tables.gigs.find((x) => x.id === c.gig_id) || {};
          return {
            id: c.id,
            gig_id: c.gig_id,
            last_message_at: c.last_message_at,
            created_at: c.created_at,
            gig_title: g.title || null,
            last_read_message_id: cm.last_read_message_id || 0,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT cm.conversation_id, cm.user_id, cm.role, u.email')) {
      const rows = tables.conversation_members
        .filter((cm) => params.includes(cm.conversation_id))
        .map((cm) => {
          const u = tables.users.find((x) => x.id === cm.user_id) || {};
          const w = tables.workers.find((x) => x.user_id === u.id) || {};
          const e = tables.employers.find((x) => x.user_id === u.id) || {};
          return {
            conversation_id: cm.conversation_id,
            user_id: cm.user_id,
            role: cm.role,
            email: u.email,
            last_seen_at: u.last_seen_at,
            worker_name: w.full_name || null,
            employer_company: e.company_name || null,
          };
        });
      return [rows];
    }
    if (q.startsWith('SELECT m.id, m.conversation_id, m.sender_user_id, m.body')) {
      const userId = params[0];
      const convIds = params.slice(1);
      const rows = tables.messages
        .filter((m) => convIds.includes(m.conversation_id))
        .map((m) => {
          const ms = tables.message_status.find((s) => s.message_id === m.id && s.recipient_user_id === userId);
          return { ...m, recipient_status: ms ? ms.status : null };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT blocked_user_id FROM blocked_users WHERE blocker_user_id = ?')) {
      return [tables.blocked_users.filter((b) => b.blocker_user_id === params[0]).map((b) => ({ blocked_user_id: b.blocked_user_id }))];
    }
    if (q.startsWith('SELECT user_id FROM workers WHERE id = ?')) {
      return [tables.workers.filter((w) => w.id === params[0]).map((w) => ({ user_id: w.user_id }))];
    }
    if (q.startsWith('SELECT user_id FROM employers WHERE id = ?')) {
      return [tables.employers.filter((e) => e.id === params[0]).map((e) => ({ user_id: e.user_id }))];
    }
    if (q.startsWith('SELECT id, role, status FROM users WHERE id = ?')) {
      return [tables.users.filter((u) => u.id === params[0]).map((u) => ({ id: u.id, role: u.role, status: u.status }))];
    }
    if (q.startsWith('SELECT c.id FROM conversations c INNER JOIN conversation_members cm1')) {
      const u1 = params[0];
      const u2 = params[1];
      const gigId = params[2];
      const found = tables.conversations.filter((c) => {
        const members = tables.conversation_members.filter((m) => m.conversation_id === c.id).map((m) => m.user_id);
        return members.includes(u1) && members.includes(u2) && (gigId === null || c.gig_id === gigId);
      });
      return [found.map((c) => ({ id: c.id }))];
    }
    if (q.startsWith('INSERT INTO conversations')) {
      const c = { id: nextIds.convs++, gig_id: params[0], created_by_user_id: params[1], last_message_at: new Date(), created_at: new Date() };
      tables.conversations.push(c);
      return [{ insertId: c.id }];
    }
    if (q.startsWith('INSERT INTO conversation_members')) {
      const cm = { id: nextIds.cm++, conversation_id: params[0], user_id: params[1], role: params[2], last_read_message_id: 0 };
      tables.conversation_members.push(cm);
      return [{ insertId: cm.id }];
    }
    if (q.startsWith('SELECT cm.user_id, cm.role, u.email, u.last_seen_at')) {
      const rows = tables.conversation_members
        .filter((cm) => cm.conversation_id === params[0])
        .map((cm) => {
          const u = tables.users.find((x) => x.id === cm.user_id) || {};
          const w = tables.workers.find((x) => x.user_id === u.id) || {};
          const e = tables.employers.find((x) => x.user_id === u.id) || {};
          return {
            user_id: cm.user_id,
            role: cm.role,
            email: u.email,
            last_seen_at: u.last_seen_at,
            worker_name: w.full_name || null,
            employer_company: e.company_name || null,
          };
        });
      return [rows];
    }
    if (q.startsWith('SELECT m.*, ms.status AS receipt_status FROM messages m')) {
      const partnerId = params[0];
      const convId = params[1];
      const afterId = params[2];
      const rows = tables.messages
        .filter((m) => m.conversation_id === convId && m.id > afterId)
        .map((m) => {
          const ms = tables.message_status.find((s) => s.message_id === m.id && s.recipient_user_id === partnerId);
          return { ...m, receipt_status: ms ? ms.status : null };
        })
        .sort((a, b) => a.id - b.id);
      return [rows];
    }
    if (q.startsWith('SELECT * FROM message_attachments WHERE message_id IN')) {
      return [tables.message_attachments.filter((a) => params.includes(a.message_id))];
    }
    if (q.startsWith("UPDATE message_status SET status = 'delivered'")) {
      const recipientId = params[0];
      const msgIds = params.slice(1);
      tables.message_status.forEach((s) => {
        if (s.recipient_user_id === recipientId && msgIds.includes(s.message_id) && s.status === 'sent') {
          s.status = 'delivered';
        }
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT blocker_user_id, blocked_user_id FROM blocked_users')) {
      const rows = tables.blocked_users.filter(
        (b) =>
          (b.blocker_user_id === params[0] && b.blocked_user_id === params[1]) ||
          (b.blocker_user_id === params[2] && b.blocked_user_id === params[3])
      );
      return [rows];
    }
    if (q.startsWith('SELECT user_id FROM conversation_members WHERE conversation_id = ? AND user_id != ?')) {
      return [
        tables.conversation_members
          .filter((cm) => cm.conversation_id === params[0] && cm.user_id !== params[1])
          .map((cm) => ({ user_id: cm.user_id })),
      ];
    }
    if (q.startsWith('SELECT id FROM blocked_users WHERE')) {
      const rows = tables.blocked_users.filter(
        (b) =>
          (b.blocker_user_id === params[0] && b.blocked_user_id === params[1]) ||
          (b.blocker_user_id === params[2] && b.blocked_user_id === params[3])
      );
      return [rows.map((b) => ({ id: b.id }))];
    }
    if (q.startsWith('INSERT INTO messages')) {
      const m = {
        id: nextIds.msgs++,
        conversation_id: params[0],
        sender_user_id: params[1],
        body: params[2],
        message_type: params[3],
        is_deleted: 0,
        created_at: new Date(),
      };
      tables.messages.push(m);
      return [{ insertId: m.id }];
    }
    if (q.startsWith('INSERT INTO message_attachments')) {
      const a = { id: nextIds.atts++, message_id: params[0], file_name: params[1], file_path: params[2], mime_type: params[3], file_size: params[4] };
      tables.message_attachments.push(a);
      return [{ insertId: a.id }];
    }
    if (q.startsWith('INSERT INTO message_status')) {
      const ms = { id: nextIds.ms++, message_id: params[0], recipient_user_id: params[1], status: 'sent' };
      tables.message_status.push(ms);
      return [{ insertId: ms.id }];
    }
    if (q.startsWith('UPDATE conversations SET last_message_at = NOW()')) {
      const c = tables.conversations.find((x) => x.id === params[0]);
      if (c) c.last_message_at = new Date();
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT COALESCE(MAX(id), 0) AS maxId FROM messages')) {
      const ids = tables.messages.filter((m) => m.conversation_id === params[0]).map((m) => m.id);
      return [[{ maxId: ids.length ? Math.max(...ids) : 0 }]];
    }
    if (q.startsWith('UPDATE conversation_members SET last_read_message_id = ?')) {
      const cm = tables.conversation_members.find((x) => x.conversation_id === params[1] && x.user_id === params[2]);
      if (cm) cm.last_read_message_id = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE message_status ms INNER JOIN messages m')) {
      const convMsgs = new Set(tables.messages.filter((m) => m.conversation_id === params[0]).map((m) => m.id));
      tables.message_status.forEach((s) => {
        if (convMsgs.has(s.message_id) && s.recipient_user_id === params[1] && s.status !== 'read') {
          s.status = 'read';
        }
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO blocked_users')) {
      const existing = tables.blocked_users.find((b) => b.blocker_user_id === params[0] && b.blocked_user_id === params[1]);
      if (existing) existing.reason = params[2];
      else tables.blocked_users.push({ id: nextIds.blocks++, blocker_user_id: params[0], blocked_user_id: params[1], reason: params[2] });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('DELETE FROM blocked_users WHERE blocker_user_id = ?')) {
      tables.blocked_users = tables.blocked_users.filter(
        (b) => !(b.blocker_user_id === params[0] && b.blocked_user_id === params[1])
      );
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM messages WHERE id = ?')) {
      return [tables.messages.filter((m) => m.id === params[0])];
    }
    if (q.startsWith('INSERT INTO message_reports')) {
      const r = {
        id: nextIds.reports++,
        message_id: params[0],
        reported_by_user_id: params[1],
        reported_user_id: params[2],
        reason: params[3],
        status: 'open',
        admin_notes: null,
        resolved_by: null,
        created_at: new Date(),
        resolved_at: null,
      };
      tables.message_reports.push(r);
      return [{ insertId: r.id }];
    }
    if (q.startsWith('SELECT COUNT(*) AS count FROM conversations')) return [[{ count: tables.conversations.length }]];
    if (q.startsWith('SELECT COUNT(*) AS count FROM messages')) return [[{ count: tables.messages.length }]];
    if (q.startsWith('SELECT COUNT(*) AS count FROM message_attachments')) return [[{ count: tables.message_attachments.length }]];
    if (q.startsWith('SELECT COUNT(*) AS count FROM blocked_users')) return [[{ count: tables.blocked_users.length }]];
    if (q.startsWith('SELECT COUNT(*) AS totalReports')) {
      const openReports = tables.message_reports.filter((r) => r.status === 'open').length;
      return [[{ totalReports: tables.message_reports.length, openReports }]];
    }
    if (q.startsWith('SELECT mr.*, m.body AS message_body')) {
      let rows = tables.message_reports.map((r) => {
        const m = tables.messages.find((x) => x.id === r.message_id) || {};
        const ru = tables.users.find((x) => x.id === r.reported_user_id) || {};
        const rbu = tables.users.find((x) => x.id === r.reported_by_user_id) || {};
        return {
          ...r,
          message_body: m.body,
          is_deleted: m.is_deleted,
          conversation_id: m.conversation_id,
          reported_email: ru.email,
          reported_role: ru.role,
          reported_user_status: ru.status,
          reporter_email: rbu.email,
        };
      });
      if (q.includes('WHERE mr.status = ?')) rows = rows.filter((r) => r.status === params[0]);
      return [rows.sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM message_reports WHERE id = ?')) {
      return [tables.message_reports.filter((r) => r.id === params[0])];
    }
    if (q.startsWith('UPDATE messages SET is_deleted = 1 WHERE id = ?')) {
      const m = tables.messages.find((x) => x.id === params[0]);
      if (m) m.is_deleted = 1;
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE users SET status = 'suspended' WHERE id = ?")) {
      const u = tables.users.find((x) => x.id === params[0]);
      if (u) u.status = 'suspended';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE message_reports SET status = ?')) {
      const r = tables.message_reports.find((x) => x.id === params[3]);
      if (r) {
        r.status = params[0];
        r.admin_notes = params[1];
        r.resolved_by = params[2];
        r.resolved_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }

    // Phase 9 Payment & Escrow queries
    if (q.startsWith('SELECT setting_value FROM admin_settings')) {
      return [tables.admin_settings.filter((s) => s.setting_key === 'commission_rate_percent')];
    }
    if (q.startsWith('SELECT SUM(CASE WHEN status = \'paid\' THEN net_amount')) {
      const paid = tables.worker_payouts.filter((p) => p.worker_id === params[0] && p.status === 'paid');
      const totalEarnings = paid.reduce((acc, p) => acc + Number(p.net_amount), 0);
      return [[{ totalEarnings, completedPayouts: paid.length }]];
    }
    if (q.startsWith('SELECT COALESCE(SUM(gross_amount), 0) AS escrowHeld FROM payments')) {
      const held = tables.payments
        .filter((p) => p.employer_id === params[0] && ['locked', 'release_pending'].includes(p.status))
        .reduce((acc, p) => acc + Number(p.gross_amount), 0);
      return [[{ escrowHeld: held }]];
    }
    if (q.startsWith('SELECT * FROM gig_agreements WHERE id = ? AND employer_id = ?')) {
      return [tables.gig_agreements.filter((a) => a.id === params[0] && a.employer_id === params[1])];
    }
    if (q.startsWith('SELECT id, base_wage, title FROM gigs WHERE id = ? AND employer_id = ?')) {
      return [tables.gigs.filter((g) => g.id === params[0] && g.employer_id === params[1])];
    }
    if (q.startsWith('SELECT id, final_wage FROM gig_agreements WHERE gig_id = ? AND worker_id = ?')) {
      return [tables.gig_agreements.filter((a) => a.gig_id === params[0] && a.worker_id === params[1])];
    }
    if (q.startsWith('SELECT id, user_id, full_name FROM workers WHERE id = ?')) {
      return [tables.workers.filter((w) => w.id === params[0])];
    }
    if (q.startsWith('INSERT INTO payments')) {
      const pay = {
        id: nextIds.payments++,
        agreement_id: params[0],
        gig_id: params[1],
        employer_id: params[2],
        worker_id: params[3],
        gross_amount: params[4],
        commission_rate: params[5],
        commission_amount: params[6],
        net_worker_amount: params[7],
        currency: 'INR',
        payment_reference: params[8],
        shift_verified: 0,
        status: 'initiated',
        initiated_at: new Date(),
      };
      tables.payments.push(pay);
      return [{ insertId: pay.id }];
    }
    if (q.startsWith('INSERT INTO commissions')) {
      const c = { id: nextIds.commissions++, payment_id: params[0], rate_percent: params[1], commission_amount: params[2], net_worker_amount: params[3] };
      tables.commissions.push(c);
      return [{ insertId: c.id }];
    }
    if (q.startsWith('INSERT INTO worker_payouts')) {
      const wp = {
        id: nextIds.payouts++,
        worker_id: params[0],
        payment_id: params[1],
        gross_amount: params[2],
        commission_amount: params[3],
        net_amount: params[4],
        status: 'pending',
        released_at: null,
        created_at: new Date(),
      };
      tables.worker_payouts.push(wp);
      return [{ insertId: wp.id }];
    }
    if (q.startsWith('INSERT INTO escrow_transactions')) {
      const action = q.includes("'initiate'") ? 'initiate' : q.includes("'lock'") ? 'lock' : q.includes("'verify_shift'") ? 'verify_shift' : 'release';
      const status = action === 'initiate' ? 'initiated' : action === 'lock' ? 'locked' : action === 'verify_shift' ? 'release_pending' : 'released';
      const et = { id: nextIds.escrowTx++, payment_id: params[0], action, amount: params[1], status, provider_ref: params[2], notes: params[3] || null, created_at: new Date() };
      tables.escrow_transactions.push(et);
      return [{ insertId: et.id }];
    }
    if (q.startsWith('INSERT INTO transaction_history')) {
      const entryType = q.includes("'escrow_initiate'")
        ? 'escrow_initiate'
        : q.includes("'escrow_lock'")
          ? 'escrow_lock'
          : q.includes("'escrow_release'")
            ? 'escrow_release'
            : q.includes("'worker_payout'")
              ? 'worker_payout'
              : 'commission_deduction';
      const direction = q.includes("'credit'") ? 'credit' : 'debit';
      const th = { id: nextIds.txHistory++, user_id: params[0], payment_id: params[1], entry_type: entryType, direction, amount: params[2], description: params[3], created_at: new Date() };
      tables.transaction_history.push(th);
      return [{ insertId: th.id }];
    }
    if (q.startsWith('SELECT * FROM payments WHERE id = ? AND employer_id = ?')) {
      return [tables.payments.filter((p) => p.id === params[0] && p.employer_id === params[1])];
    }
    if (q.startsWith('SELECT * FROM payments WHERE id = ?')) {
      return [tables.payments.filter((p) => p.id === params[0])];
    }
    if (q.startsWith("UPDATE payments SET status = 'locked'")) {
      const p = tables.payments.find((x) => x.id === params[0]);
      if (p) p.status = 'locked';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE payments SET shift_verified = 1, status = 'release_pending'")) {
      const p = tables.payments.find((x) => x.id === params[0]);
      if (p) {
        p.shift_verified = 1;
        p.status = 'release_pending';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE worker_payouts SET status = 'eligible'")) {
      const wp = tables.worker_payouts.find((x) => x.payment_id === params[0]);
      if (wp) wp.status = 'eligible';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE payments SET status = 'released'")) {
      const p = tables.payments.find((x) => x.id === params[0]);
      if (p) p.status = 'released';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE worker_payouts SET status = 'paid'")) {
      const wp = tables.worker_payouts.find((x) => x.payment_id === params[0]);
      if (wp) {
        wp.status = 'paid';
        wp.released_at = new Date();
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE gig_agreements SET status = 'completed'")) {
      const ag = tables.gig_agreements.find((x) => x.id === params[0]);
      if (ag) ag.status = 'completed';
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT p.*, g.title AS gig_title, w.full_name AS worker_name FROM payments p')) {
      const rows = tables.payments
        .filter((p) => p.employer_id === params[0])
        .map((p) => {
          const g = tables.gigs.find((x) => x.id === p.gig_id) || {};
          const w = tables.workers.find((x) => x.id === p.worker_id) || {};
          return { ...p, gig_title: g.title, worker_name: w.full_name };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT * FROM transaction_history WHERE user_id = ?')) {
      return [tables.transaction_history.filter((t) => t.user_id === params[0]).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT et.*, p.payment_reference FROM escrow_transactions et')) {
      const rows = tables.escrow_transactions
        .filter((et) => {
          const p = tables.payments.find((x) => x.id === et.payment_id);
          return p && p.employer_id === params[0];
        })
        .map((et) => {
          const p = tables.payments.find((x) => x.id === et.payment_id) || {};
          return { ...et, payment_reference: p.payment_reference };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT wp.*, p.payment_reference')) {
      const rows = tables.worker_payouts
        .filter((wp) => wp.worker_id === params[0])
        .map((wp) => {
          const p = tables.payments.find((x) => x.id === wp.payment_id) || {};
          const g = tables.gigs.find((x) => x.id === p.gig_id) || {};
          const e = tables.employers.find((x) => x.id === p.employer_id) || {};
          return {
            ...wp,
            payment_reference: p.payment_reference,
            payment_status: p.status,
            shift_verified: p.shift_verified,
            gig_title: g.title,
            company_name: e.company_name,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT * FROM escrow_transactions WHERE payment_id = ?')) {
      return [tables.escrow_transactions.filter((e) => e.payment_id === params[0]).sort((a, b) => a.id - b.id)];
    }
    if (q.startsWith('SELECT * FROM commissions WHERE payment_id = ?')) {
      return [tables.commissions.filter((c) => c.payment_id === params[0])];
    }
    if (q.startsWith('SELECT * FROM worker_payouts WHERE payment_id = ?')) {
      return [tables.worker_payouts.filter((w) => w.payment_id === params[0])];
    }

    // Phase 10: Dynamic QR Attendance System
    if (q.startsWith("SELECT id AS app_id, status FROM gig_applications WHERE gig_id = ? AND worker_id = ? AND status = 'accepted'")) {
      return [
        tables.gig_applications
          .filter((a) => a.gig_id === Number(params[0]) && a.worker_id === Number(params[1]) && a.status === 'accepted')
          .slice(0, 1)
          .map((a) => ({ app_id: a.id, status: a.status })),
      ];
    }
    if (q.startsWith("SELECT id AS agreement_id, status FROM gig_agreements WHERE gig_id = ? AND worker_id = ? AND status = 'active'")) {
      return [
        tables.gig_agreements
          .filter((a) => a.gig_id === Number(params[0]) && a.worker_id === Number(params[1]) && a.status === 'active')
          .slice(0, 1)
          .map((a) => ({ agreement_id: a.id, status: a.status })),
      ];
    }
    if (q.startsWith('SELECT id, employer_id, title, status, shift_date, start_time, end_time FROM gigs WHERE id = ? AND employer_id = ?')) {
      return [tables.gigs.filter((g) => g.id === Number(params[0]) && g.employer_id === Number(params[1])).slice(0, 1)];
    }
    if (q.startsWith('SELECT * FROM gigs WHERE id = ? LIMIT 1')) {
      return [tables.gigs.filter((g) => g.id === Number(params[0])).slice(0, 1)];
    }
    if (q.startsWith('INSERT INTO qr_tokens')) {
      const row = {
        id: nextIds.qrTokens++,
        gig_id: Number(params[0]),
        employer_id: Number(params[1]),
        action_type: params[2],
        token_hash: params[3],
        token_code: params[4],
        expires_at: params[5],
        used_at: null,
        used_by_worker_id: null,
        is_revoked: 0,
        created_at: new Date().toISOString(),
      };
      tables.qr_tokens.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('SELECT * FROM qr_tokens WHERE token_hash = ?')) {
      return [tables.qr_tokens.filter((t) => t.token_hash === params[0]).slice(0, 1)];
    }
    if (q.startsWith('SELECT * FROM qr_tokens WHERE id = ? AND employer_id = ?')) {
      return [tables.qr_tokens.filter((t) => t.id === Number(params[0]) && t.employer_id === Number(params[1])).slice(0, 1)];
    }
    if (q.startsWith('UPDATE qr_tokens SET is_revoked = 1 WHERE id = ? AND employer_id = ? AND used_at IS NULL')) {
      const t = tables.qr_tokens.find((x) => x.id === Number(params[0]) && x.employer_id === Number(params[1]) && !x.used_at);
      if (!t) return [{ affectedRows: 0 }];
      t.is_revoked = 1;
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE qr_tokens SET used_at = NOW(), used_by_worker_id = ? WHERE id = ? AND used_at IS NULL AND is_revoked = 0')) {
      const t = tables.qr_tokens.find((x) => x.id === Number(params[1]) && !x.used_at && Number(x.is_revoked) === 0);
      if (!t) return [{ affectedRows: 0 }];
      t.used_at = new Date().toISOString();
      t.used_by_worker_id = Number(params[0]);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("SELECT * FROM attendance WHERE gig_id = ? AND worker_id = ? AND status = 'checked_in'")) {
      return [
        tables.attendance
          .filter((a) => a.gig_id === Number(params[0]) && a.worker_id === Number(params[1]) && a.status === 'checked_in')
          .slice(0, 1),
      ];
    }
    if (q.startsWith('INSERT INTO attendance (')) {
      const row = {
        id: nextIds.attendance++,
        gig_id: Number(params[0]),
        employer_id: Number(params[1]),
        worker_id: Number(params[2]),
        punch_in_token_id: Number(params[3]),
        punch_out_token_id: null,
        punch_in_at: new Date().toISOString(),
        punch_out_at: null,
        status: 'checked_in',
        shift_notes: params[4],
        created_at: new Date().toISOString(),
      };
      tables.attendance.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('UPDATE attendance SET punch_out_token_id = ?')) {
      const a = tables.attendance.find((x) => x.id === Number(params[2]));
      if (a) {
        a.punch_out_token_id = Number(params[0]);
        a.punch_out_at = new Date().toISOString();
        a.status = 'checked_out';
        if (params[1] !== null && params[1] !== undefined) a.shift_notes = params[1];
      }
      return [{ affectedRows: a ? 1 : 0 }];
    }
    if (q.startsWith('INSERT INTO shift_records')) {
      const row = {
        id: nextIds.shiftRecords++,
        attendance_id: Number(params[0]),
        gig_id: Number(params[1]),
        employer_id: Number(params[2]),
        worker_id: Number(params[3]),
        scheduled_date: params[4],
        scheduled_start: params[5],
        scheduled_end: params[6],
        actual_minutes: 0,
        shift_status: 'in_progress',
        created_at: new Date().toISOString(),
      };
      tables.shift_records.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith("UPDATE shift_records SET actual_minutes = ?, shift_status = 'completed'")) {
      const sr = tables.shift_records.find((x) => x.attendance_id === Number(params[1]));
      if (sr) {
        sr.actual_minutes = Number(params[0]);
        sr.shift_status = 'completed';
      }
      return [{ affectedRows: sr ? 1 : 0 }];
    }
    if (q.startsWith('INSERT INTO attendance_logs')) {
      const isLiteralIn = q.includes("'punch_in'");
      const isLiteralOut = q.includes("'punch_out'");
      const eventType = isLiteralIn ? 'punch_in' : isLiteralOut ? 'punch_out' : params[4];
      const details = isLiteralIn || isLiteralOut ? params[4] : params[5];
      const row = {
        id: nextIds.attendanceLogs++,
        attendance_id: params[0] ?? null,
        qr_token_id: params[1] ?? null,
        gig_id: params[2] ?? null,
        worker_id: params[3] ?? null,
        event_type: eventType,
        details,
        created_at: new Date().toISOString(),
      };
      tables.attendance_logs.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('SELECT a.*, g.title AS gig_title, g.location_city, g.shift_date')) {
      const rows = tables.attendance
        .filter((a) => a.worker_id === Number(params[0]))
        .map((a) => {
          const g = tables.gigs.find((x) => x.id === a.gig_id) || {};
          const e = tables.employers.find((x) => x.id === a.employer_id) || {};
          const sr = tables.shift_records.find((x) => x.attendance_id === a.id) || {};
          return {
            ...a,
            gig_title: g.title,
            location_city: g.location_city,
            shift_date: g.shift_date,
            start_time: g.start_time,
            end_time: g.end_time,
            company_name: e.company_name,
            actual_minutes: sr.actual_minutes ?? 0,
            shift_status: sr.shift_status || 'in_progress',
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT al.*, g.title AS gig_title FROM attendance_logs al LEFT JOIN gigs g')) {
      const rows = tables.attendance_logs
        .filter((al) => al.worker_id === Number(params[0]))
        .map((al) => {
          const g = tables.gigs.find((x) => x.id === al.gig_id) || {};
          return { ...al, gig_title: g.title || null };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT g.id AS gig_id, g.title, g.location_city, g.shift_date') && q.includes('FROM gig_applications ga')) {
      const rows = tables.gig_applications
        .filter((ga) => ga.worker_id === Number(params[0]) && ga.status === 'accepted')
        .map((ga) => {
          const g = tables.gigs.find((x) => x.id === ga.gig_id) || {};
          const e = tables.employers.find((x) => x.id === g.employer_id) || {};
          return {
            gig_id: g.id,
            title: g.title,
            location_city: g.location_city,
            shift_date: g.shift_date,
            start_time: g.start_time,
            end_time: g.end_time,
            gig_status: g.status,
            company_name: e.company_name,
          };
        })
        .sort((a, b) => b.gig_id - a.gig_id);
      return [rows];
    }
    if (q.startsWith('SELECT g.id AS gig_id, g.title, g.location_city, g.shift_date') && q.includes('FROM gig_agreements ag')) {
      const rows = tables.gig_agreements
        .filter((ag) => ag.worker_id === Number(params[0]) && ag.status === 'active')
        .map((ag) => {
          const g = tables.gigs.find((x) => x.id === ag.gig_id) || {};
          const e = tables.employers.find((x) => x.id === ag.employer_id) || {};
          return {
            gig_id: g.id,
            title: g.title,
            location_city: g.location_city,
            shift_date: g.shift_date,
            start_time: g.start_time,
            end_time: g.end_time,
            gig_status: g.status,
            company_name: e.company_name,
          };
        })
        .sort((a, b) => b.gig_id - a.gig_id);
      return [rows];
    }
    if (q.startsWith('SELECT qt.*, g.title AS gig_title FROM qr_tokens qt')) {
      const rows = tables.qr_tokens
        .filter((qt) => qt.employer_id === Number(params[0]))
        .map((qt) => {
          const g = tables.gigs.find((x) => x.id === qt.gig_id) || {};
          return { ...qt, gig_title: g.title };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT a.*, g.title AS gig_title, w.full_name AS worker_name')) {
      const rows = tables.attendance
        .filter((a) => a.employer_id === Number(params[0]))
        .map((a) => {
          const g = tables.gigs.find((x) => x.id === a.gig_id) || {};
          const w = tables.workers.find((x) => x.id === a.worker_id) || {};
          const sr = tables.shift_records.find((x) => x.attendance_id === a.id) || {};
          return {
            ...a,
            gig_title: g.title,
            worker_name: w.full_name,
            primary_skill: w.primary_skill,
            actual_minutes: sr.actual_minutes ?? 0,
            shift_status: sr.shift_status || 'in_progress',
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT al.*, g.title AS gig_title, w.full_name AS worker_name FROM attendance_logs al JOIN gigs g')) {
      const rows = tables.attendance_logs
        .filter((al) => {
          const g = tables.gigs.find((x) => x.id === al.gig_id);
          return g && g.employer_id === Number(params[0]);
        })
        .map((al) => {
          const g = tables.gigs.find((x) => x.id === al.gig_id) || {};
          const w = tables.workers.find((x) => x.id === al.worker_id) || {};
          return { ...al, gig_title: g.title, worker_name: w.full_name || null };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }

    // Phase 11: Shift Monitoring and Worker Payout
    if (q.startsWith('SELECT id AS ag_id, final_wage, wage_type, status FROM gig_agreements WHERE gig_id = ? AND worker_id = ?')) {
      return [
        tables.gig_agreements
          .filter((a) => a.gig_id === Number(params[0]) && a.worker_id === Number(params[1]))
          .sort((a, b) => b.id - a.id)
          .slice(0, 1)
          .map((a) => ({ ag_id: a.id, final_wage: a.final_wage, wage_type: a.wage_type, status: a.status })),
      ];
    }
    if (q.startsWith('SELECT id AS pay_id, status FROM payments WHERE gig_id = ? AND worker_id = ?')) {
      return [
        tables.payments
          .filter((p) => p.gig_id === Number(params[0]) && p.worker_id === Number(params[1]))
          .sort((a, b) => b.id - a.id)
          .slice(0, 1)
          .map((p) => ({ pay_id: p.id, status: p.status })),
      ];
    }
    if (q.startsWith('INSERT INTO shifts')) {
      const row = {
        id: nextIds.shifts++,
        gig_id: Number(params[0]),
        employer_id: Number(params[1]),
        worker_id: Number(params[2]),
        attendance_id: Number(params[3]),
        scheduled_hours: Number(params[4]),
        standard_hours: Number(params[5]),
        overtime_multiplier: Number(params[6]),
        punch_in_at: params[7] ? new Date(params[7]).toISOString() : new Date().toISOString(),
        punch_out_at: null,
        total_minutes: 0,
        total_hours: 0,
        overtime_hours: 0,
        status: 'active',
        employer_confirmed: 0,
        confirmed_at: null,
        confirmation_notes: null,
        created_at: new Date().toISOString(),
      };
      tables.shifts.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('INSERT INTO shift_attendance')) {
      const row = {
        id: nextIds.shiftAttendance++,
        shift_id: Number(params[0]),
        attendance_id: Number(params[1]),
        punch_in_time: params[2] ? new Date(params[2]).toISOString() : new Date().toISOString(),
        punch_out_time: null,
        worked_minutes: 0,
        regular_hours: 0,
        overtime_hours: 0,
        attendance_state: 'on_shift',
      };
      tables.shift_attendance.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('INSERT INTO shift_payments')) {
      const row = {
        id: nextIds.shiftPayments++,
        shift_id: Number(params[0]),
        payment_id: params[1] ?? null,
        gig_id: Number(params[2]),
        employer_id: Number(params[3]),
        worker_id: Number(params[4]),
        agreed_base_wage: Number(params[5]),
        wage_type: params[6],
        regular_pay: 0,
        overtime_hours: 0,
        overtime_pay: 0,
        gross_wage: 0,
        commission_rate: Number(params[7]),
        commission_amount: 0,
        net_payout: 0,
        release_eligible: 0,
        status: 'pending_shift',
      };
      tables.shift_payments.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('SELECT * FROM shifts WHERE attendance_id = ?')) {
      return [tables.shifts.filter((s) => s.attendance_id === Number(params[0])).slice(0, 1)];
    }
    if (q.startsWith('SELECT * FROM shifts WHERE id = ? AND employer_id = ?')) {
      return [tables.shifts.filter((s) => s.id === Number(params[0]) && s.employer_id === Number(params[1])).slice(0, 1)];
    }
    if (q.startsWith('SELECT * FROM shifts WHERE id = ? LIMIT 1')) {
      return [tables.shifts.filter((s) => s.id === Number(params[0])).slice(0, 1)];
    }
    if (q.startsWith('SELECT * FROM shift_payments WHERE shift_id = ?')) {
      return [tables.shift_payments.filter((sp) => sp.shift_id === Number(params[0])).slice(0, 1)];
    }
    if (q.startsWith("UPDATE shifts SET punch_out_at = ?, total_minutes = ?, total_hours = ?, overtime_hours = ?, status = 'completed'")) {
      const s = tables.shifts.find((x) => x.id === Number(params[4]));
      if (s) {
        s.punch_out_at = params[0] ? new Date(params[0]).toISOString() : new Date().toISOString();
        s.total_minutes = Number(params[1]);
        s.total_hours = Number(params[2]);
        s.overtime_hours = Number(params[3]);
        s.status = 'completed';
      }
      return [{ affectedRows: s ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE shifts SET total_minutes = ?, total_hours = ?, overtime_hours = ?, status = 'confirmed'")) {
      const s = tables.shifts.find((x) => x.id === Number(params[4]));
      if (s) {
        s.total_minutes = Number(params[0]);
        s.total_hours = Number(params[1]);
        s.overtime_hours = Number(params[2]);
        s.status = 'confirmed';
        s.employer_confirmed = 1;
        s.confirmed_at = new Date().toISOString();
        s.confirmation_notes = params[3] ?? null;
      }
      return [{ affectedRows: s ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE shift_attendance SET punch_out_time = ?, worked_minutes = ?, regular_hours = ?, overtime_hours = ?, attendance_state = 'clocked_out'")) {
      const sa = tables.shift_attendance.find((x) => x.shift_id === Number(params[4]));
      if (sa) {
        sa.punch_out_time = params[0] ? new Date(params[0]).toISOString() : new Date().toISOString();
        sa.worked_minutes = Number(params[1]);
        sa.regular_hours = Number(params[2]);
        sa.overtime_hours = Number(params[3]);
        sa.attendance_state = 'clocked_out';
      }
      return [{ affectedRows: sa ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE shift_attendance SET worked_minutes = ?, regular_hours = ?, overtime_hours = ?, attendance_state = 'employer_verified'")) {
      const sa = tables.shift_attendance.find((x) => x.shift_id === Number(params[3]));
      if (sa) {
        sa.worked_minutes = Number(params[0]);
        sa.regular_hours = Number(params[1]);
        sa.overtime_hours = Number(params[2]);
        sa.attendance_state = 'employer_verified';
      }
      return [{ affectedRows: sa ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE shift_payments SET regular_pay = ?, overtime_hours = ?, overtime_pay = ?, gross_wage = ?, commission_amount = ?, net_payout = ?, status = 'pending_confirmation'")) {
      const sp = tables.shift_payments.find((x) => x.shift_id === Number(params[6]));
      if (sp) {
        sp.regular_pay = Number(params[0]);
        sp.overtime_hours = Number(params[1]);
        sp.overtime_pay = Number(params[2]);
        sp.gross_wage = Number(params[3]);
        sp.commission_amount = Number(params[4]);
        sp.net_payout = Number(params[5]);
        sp.status = 'pending_confirmation';
      }
      return [{ affectedRows: sp ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE shift_payments SET regular_pay = ?, overtime_hours = ?, overtime_pay = ?, gross_wage = ?, commission_amount = ?, net_payout = ?, release_eligible = 1')) {
      const sp = tables.shift_payments.find((x) => x.shift_id === Number(params[6]));
      if (sp) {
        sp.regular_pay = Number(params[0]);
        sp.overtime_hours = Number(params[1]);
        sp.overtime_pay = Number(params[2]);
        sp.gross_wage = Number(params[3]);
        sp.commission_amount = Number(params[4]);
        sp.net_payout = Number(params[5]);
        sp.release_eligible = 1;
        sp.status = 'eligible';
      }
      return [{ affectedRows: sp ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE shift_payments SET status = 'released' WHERE id = ?")) {
      const sp = tables.shift_payments.find((x) => x.id === Number(params[0]));
      if (sp) sp.status = 'released';
      return [{ affectedRows: sp ? 1 : 0 }];
    }
    if (q.startsWith('INSERT INTO payout_records')) {
      const row = {
        id: nextIds.payoutRecords++,
        shift_payment_id: Number(params[0]),
        shift_id: Number(params[1]),
        worker_id: Number(params[2]),
        employer_id: Number(params[3]),
        payout_reference: params[4],
        gross_amount: Number(params[5]),
        overtime_amount: Number(params[6]),
        commission_amount: Number(params[7]),
        net_amount: Number(params[8]),
        status: 'paid',
        paid_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      };
      tables.payout_records.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('SELECT s.*, g.title AS gig_title, g.location_city, w.full_name AS worker_name')) {
      const rows = tables.shifts
        .filter((s) => s.employer_id === Number(params[0]))
        .map((s) => {
          const g = tables.gigs.find((x) => x.id === s.gig_id) || {};
          const w = tables.workers.find((x) => x.id === s.worker_id) || {};
          const sa = tables.shift_attendance.find((x) => x.shift_id === s.id) || {};
          const sp = tables.shift_payments.find((x) => x.shift_id === s.id) || {};
          return {
            ...s,
            gig_title: g.title,
            location_city: g.location_city,
            worker_name: w.full_name,
            primary_skill: w.primary_skill,
            attendance_state: sa.attendance_state,
            shift_payment_id: sp.id,
            agreed_base_wage: sp.agreed_base_wage,
            wage_type: sp.wage_type,
            regular_pay: sp.regular_pay,
            overtime_pay: sp.overtime_pay,
            gross_wage: sp.gross_wage,
            commission_rate: sp.commission_rate,
            commission_amount: sp.commission_amount,
            net_payout: sp.net_payout,
            release_eligible: sp.release_eligible,
            payment_status: sp.status,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT pr.*, g.title AS gig_title, w.full_name AS worker_name FROM payout_records pr')) {
      const rows = tables.payout_records
        .filter((pr) => pr.employer_id === Number(params[0]))
        .map((pr) => {
          const s = tables.shifts.find((x) => x.id === pr.shift_id) || {};
          const g = tables.gigs.find((x) => x.id === s.gig_id) || {};
          const w = tables.workers.find((x) => x.id === pr.worker_id) || {};
          return { ...pr, gig_title: g.title, worker_name: w.full_name };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT s.*, g.title AS gig_title, g.location_city, e.company_name')) {
      const rows = tables.shifts
        .filter((s) => s.worker_id === Number(params[0]))
        .map((s) => {
          const g = tables.gigs.find((x) => x.id === s.gig_id) || {};
          const e = tables.employers.find((x) => x.id === s.employer_id) || {};
          const sa = tables.shift_attendance.find((x) => x.shift_id === s.id) || {};
          const sp = tables.shift_payments.find((x) => x.shift_id === s.id) || {};
          return {
            ...s,
            gig_title: g.title,
            location_city: g.location_city,
            company_name: e.company_name,
            attendance_state: sa.attendance_state,
            shift_payment_id: sp.id,
            agreed_base_wage: sp.agreed_base_wage,
            wage_type: sp.wage_type,
            regular_pay: sp.regular_pay,
            overtime_pay: sp.overtime_pay,
            gross_wage: sp.gross_wage,
            commission_rate: sp.commission_rate,
            commission_amount: sp.commission_amount,
            net_payout: sp.net_payout,
            release_eligible: sp.release_eligible,
            payment_status: sp.status,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT pr.*, g.title AS gig_title, e.company_name FROM payout_records pr')) {
      const rows = tables.payout_records
        .filter((pr) => pr.worker_id === Number(params[0]))
        .map((pr) => {
          const s = tables.shifts.find((x) => x.id === pr.shift_id) || {};
          const g = tables.gigs.find((x) => x.id === s.gig_id) || {};
          const e = tables.employers.find((x) => x.id === pr.employer_id) || {};
          return { ...pr, gig_title: g.title, company_name: e.company_name };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }

    // Phase 12: Operations Admin Dashboard
    if (q.startsWith('INSERT INTO audit_logs')) {
      const row = {
        id: nextIds.auditLogs++,
        admin_user_id: params[0] ?? null,
        actor_role: params[1] || 'admin',
        action_type: params[2],
        target_type: params[3],
        target_id: params[4] ?? null,
        details: params[5],
        created_at: new Date().toISOString(),
      };
      tables.audit_logs.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith("SELECT COUNT(*) AS activeWorkerCount FROM users WHERE role = 'worker' AND status = 'active'")) {
      return [[{ activeWorkerCount: tables.users.filter((u) => u.role === 'worker' && u.status === 'active').length }]];
    }
    if (q.startsWith("SELECT COALESCE(SUM(gross_amount), 0) AS totalEscrowHeld FROM payments WHERE status IN ('locked', 'release_pending')")) {
      const sum = tables.payments
        .filter((p) => ['locked', 'release_pending'].includes(p.status))
        .reduce((a, p) => a + Number(p.gross_amount || 0), 0);
      return [[{ totalEscrowHeld: sum }]];
    }
    if (q.startsWith('SELECT COALESCE(SUM(commission_amount), 0) AS paymentCommissions FROM commissions')) {
      const sum = tables.commissions.reduce((a, c) => a + Number(c.commission_amount || 0), 0);
      return [[{ paymentCommissions: sum }]];
    }
    if (q.startsWith("SELECT COALESCE(SUM(commission_amount), 0) AS shiftCommissions FROM shift_payments WHERE status = 'released'")) {
      const sum = tables.shift_payments
        .filter((sp) => sp.status === 'released')
        .reduce((a, sp) => a + Number(sp.commission_amount || 0), 0);
      return [[{ shiftCommissions: sum }]];
    }
    if (q.startsWith("SELECT SUM(CASE WHEN status IN ('open', 'in_progress') THEN 1 ELSE 0 END) AS activeGigs")) {
      const activeGigs = tables.gigs.filter((g) => ['open', 'in_progress'].includes(g.status)).length;
      const completedGigs = tables.gigs.filter((g) => g.status === 'completed').length;
      return [[{ activeGigs, completedGigs, totalGigs: tables.gigs.length }]];
    }
    if (q.startsWith("SELECT COUNT(*) AS openDisputes FROM disputes WHERE status IN ('open', 'investigating')")) {
      return [[{ openDisputes: tables.disputes.filter((d) => ['open', 'investigating'].includes(d.status)).length }]];
    }
    if (q.startsWith("SELECT COUNT(*) AS openChatReports FROM message_reports WHERE status = 'open'")) {
      return [[{ openChatReports: tables.message_reports.filter((r) => r.status === 'open').length }]];
    }
    if (q.startsWith('SELECT w.*, u.email, u.phone, u.status AS account_status')) {
      const rows = tables.workers
        .map((w) => {
          const u = tables.users.find((x) => x.id === w.user_id) || {};
          const wp = tables.worker_profiles.find((x) => x.worker_id === w.id) || {};
          return {
            ...w,
            email: u.email,
            phone: u.phone,
            account_status: u.status,
            is_verified: u.is_verified,
            profile_city: wp.city,
            bio: wp.bio,
            resume_path: wp.resume_path,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT id AS adm_worker_id, user_id, full_name FROM workers WHERE id = ?')) {
      return [
        tables.workers
          .filter((w) => w.id === Number(params[0]))
          .slice(0, 1)
          .map((w) => ({ adm_worker_id: w.id, user_id: w.user_id, full_name: w.full_name })),
      ];
    }
    if (q.startsWith('UPDATE workers SET city = COALESCE(?, city), primary_skill = COALESCE(?, primary_skill)')) {
      const w = tables.workers.find((x) => x.id === Number(params[4]));
      if (w) {
        if (params[0]) w.city = params[0];
        if (params[1]) w.primary_skill = params[1];
        if (params[2]) w.full_name = params[2];
        if (params[3]) w.availability_status = params[3];
      }
      return [{ affectedRows: w ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE workers SET city = city, kyc_status = 'approved' WHERE id = ?")) {
      const w = tables.workers.find((x) => x.id === Number(params[0]));
      if (w) w.kyc_status = 'approved';
      return [{ affectedRows: w ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE worker_documents SET status = 'approved' WHERE worker_id = ?")) {
      tables.worker_documents.forEach((d) => {
        if (d.worker_id === Number(params[0])) d.status = 'approved';
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE kyc_submissions SET reviewed_by_admin_id = ?, reviewed_at = NOW(), status = 'approved'")) {
      tables.kyc_submissions.forEach((s) => {
        if (s.user_id === Number(params[1]) && s.subject_type === 'worker') {
          s.status = 'approved';
          s.reviewed_by_admin_id = params[0];
          s.reviewed_at = new Date().toISOString();
        }
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE users SET status = ? WHERE id = ?')) {
      const u = tables.users.find((x) => x.id === Number(params[1]));
      if (u) u.status = params[0];
      return [{ affectedRows: u ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE user_sessions SET revoked_at = NOW() WHERE revoked_at IS NULL AND user_id = ?')) {
      tables.user_sessions.forEach((s) => {
        if (s.user_id === Number(params[0]) && s.revoked_at === null) s.revoked_at = new Date();
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT e.*, u.email, u.phone, u.status AS account_status')) {
      const rows = tables.employers
        .map((e) => {
          const u = tables.users.find((x) => x.id === e.user_id) || {};
          const ep = tables.employer_profiles.find((x) => x.employer_id === e.id) || {};
          const ev = tables.employer_verification.find((x) => x.employer_id === e.id) || {};
          return {
            ...e,
            email: u.email,
            phone: u.phone,
            account_status: u.status,
            business_type: ep.business_type,
            registration_number: ep.registration_number,
            tax_id: ep.tax_id,
            profile_city: ep.city,
            ev_status: ev.status,
            verification_notes: ev.notes,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT id AS adm_emp_id, user_id, company_name FROM employers WHERE id = ?')) {
      return [
        tables.employers
          .filter((e) => e.id === Number(params[0]))
          .slice(0, 1)
          .map((e) => ({ adm_emp_id: e.id, user_id: e.user_id, company_name: e.company_name })),
      ];
    }
    if (q.startsWith('UPDATE employers SET city = city, verification_status = ? WHERE id = ?')) {
      const e = tables.employers.find((x) => x.id === Number(params[1]));
      if (e) e.verification_status = params[0];
      return [{ affectedRows: e ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE employer_verification SET notes = COALESCE(?, notes), status = ?, verified_by = ?')) {
      const ev = tables.employer_verification.find((x) => x.employer_id === Number(params[3]));
      if (ev) {
        if (params[0]) ev.notes = params[0];
        ev.status = params[1];
        ev.verified_by = params[2];
        ev.verified_at = new Date().toISOString();
      }
      return [{ affectedRows: ev ? 1 : 0 }];
    }
    if (q.startsWith('SELECT g.*, e.company_name, c.name AS category_name FROM gigs g JOIN employers e')) {
      const rows = tables.gigs
        .map((g) => {
          const e = tables.employers.find((x) => x.id === g.employer_id) || {};
          const c = tables.gig_categories.find((x) => x.id === g.category_id) || {};
          return { ...g, company_name: e.company_name, category_name: c.name };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith("UPDATE gigs SET status = 'open' WHERE id = ?")) {
      const g = tables.gigs.find((x) => x.id === Number(params[0]));
      if (g) g.status = 'open';
      return [{ affectedRows: g ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE gigs SET status = 'rejected' WHERE id = ?")) {
      const g = tables.gigs.find((x) => x.id === Number(params[0]));
      if (g) g.status = 'rejected';
      return [{ affectedRows: g ? 1 : 0 }];
    }
    if (q.startsWith('DELETE FROM gigs WHERE id = ?')) {
      const idx = tables.gigs.findIndex((x) => x.id === Number(params[0]));
      if (idx === -1) return [{ affectedRows: 0 }];
      tables.gigs.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT p.*, g.title AS gig_title, e.company_name, w.full_name AS worker_name FROM payments p')) {
      const rows = tables.payments
        .map((p) => {
          const g = tables.gigs.find((x) => x.id === p.gig_id) || {};
          const e = tables.employers.find((x) => x.id === p.employer_id) || {};
          const w = tables.workers.find((x) => x.id === p.worker_id) || {};
          return { ...p, gig_title: g.title, company_name: e.company_name, worker_name: w.full_name };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT et.id, et.payment_id, et.action, et.amount, et.status, et.provider_ref')) {
      const rows = tables.escrow_transactions
        .map((et) => {
          const p = tables.payments.find((x) => x.id === et.payment_id) || {};
          return { ...et, payment_reference: p.payment_reference };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT cm.*, p.payment_reference, g.title AS gig_title FROM commissions cm')) {
      const rows = tables.commissions
        .map((cm) => {
          const p = tables.payments.find((x) => x.id === cm.payment_id) || {};
          const g = tables.gigs.find((x) => x.id === p.gig_id) || {};
          return { ...cm, payment_reference: p.payment_reference, gig_title: g.title };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT wp.*, p.payment_reference, g.title AS gig_title, w.full_name AS worker_name FROM worker_payouts wp')) {
      const rows = tables.worker_payouts
        .map((wp) => {
          const p = tables.payments.find((x) => x.id === wp.payment_id) || {};
          const g = tables.gigs.find((x) => x.id === p.gig_id) || {};
          const w = tables.workers.find((x) => x.id === wp.worker_id) || {};
          return { ...wp, payment_reference: p.payment_reference, gig_title: g.title, worker_name: w.full_name };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT pr.*, g.title AS gig_title, w.full_name AS worker_name, e.company_name FROM payout_records pr')) {
      const rows = tables.payout_records
        .map((pr) => {
          const s = tables.shifts.find((x) => x.id === pr.shift_id) || {};
          const g = tables.gigs.find((x) => x.id === s.gig_id) || {};
          const w = tables.workers.find((x) => x.id === pr.worker_id) || {};
          const e = tables.employers.find((x) => x.id === pr.employer_id) || {};
          return { ...pr, gig_title: g.title, worker_name: w.full_name, company_name: e.company_name };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('INSERT INTO disputes')) {
      const row = {
        id: nextIds.disputes++,
        raised_by_user_id: Number(params[0]),
        against_user_id: params[1] ?? null,
        gig_id: params[2] ?? null,
        shift_id: params[3] ?? null,
        payment_id: params[4] ?? null,
        category: params[5],
        subject: params[6],
        description: params[7],
        status: 'open',
        resolution_notes: null,
        resolved_by_admin_id: null,
        resolved_at: null,
        created_at: new Date().toISOString(),
      };
      tables.disputes.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('SELECT d.*, u1.email AS raised_by_email')) {
      const rows = tables.disputes
        .filter((d) => (!params.length ? true : d.status === params[0]))
        .map((d) => {
          const u1 = tables.users.find((x) => x.id === d.raised_by_user_id) || {};
          const u2 = tables.users.find((x) => x.id === d.against_user_id) || {};
          const g = tables.gigs.find((x) => x.id === d.gig_id) || {};
          return {
            ...d,
            raised_by_email: u1.email,
            raised_by_role: u1.role,
            against_email: u2.email || null,
            gig_title: g.title || null,
          };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith('SELECT * FROM disputes WHERE id = ?')) {
      return [tables.disputes.filter((d) => d.id === Number(params[0])).slice(0, 1)];
    }
    if (q.startsWith('UPDATE disputes SET status = ?, resolution_notes = COALESCE(?, resolution_notes)')) {
      const d = tables.disputes.find((x) => x.id === Number(params[3]));
      if (d) {
        d.status = params[0];
        if (params[1]) d.resolution_notes = params[1];
        d.resolved_by_admin_id = params[2];
        d.resolved_at = new Date().toISOString();
      }
      return [{ affectedRows: d ? 1 : 0 }];
    }
    if (q.startsWith("SELECT COUNT(*) AS totalApps, SUM(CASE WHEN status = 'accepted' THEN 1 ELSE 0 END) AS acceptedApps FROM gig_applications")) {
      return [[{ totalApps: tables.gig_applications.length, acceptedApps: tables.gig_applications.filter((a) => a.status === 'accepted').length }]];
    }
    if (q.startsWith('SELECT COUNT(*) AS totalNegs FROM negotiations')) {
      return [[{ totalNegs: tables.negotiations.length }]];
    }
    if (q.startsWith("SELECT COUNT(*) AS totalShifts, SUM(CASE WHEN status IN ('completed', 'confirmed') THEN 1 ELSE 0 END) AS finishedShifts")) {
      return [[{
        totalShifts: tables.shifts.length,
        finishedShifts: tables.shifts.filter((s) => ['completed', 'confirmed'].includes(s.status)).length,
        totalOvertimeHours: tables.shifts.reduce((acc, s) => acc + Number(s.overtime_hours || 0), 0),
      }]];
    }
    if (q.startsWith("SELECT COUNT(*) AS totalDisputes, SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) AS resolvedDisputes FROM disputes")) {
      return [[{ totalDisputes: tables.disputes.length, resolvedDisputes: tables.disputes.filter((d) => d.status === 'resolved').length }]];
    }
    if (q.startsWith('SELECT COALESCE(SUM(gross_amount), 0) AS totalVolume FROM payments')) {
      return [[{ totalVolume: tables.payments.reduce((a, p) => a + Number(p.gross_amount || 0), 0) }]];
    }
    if (q.startsWith('SELECT * FROM admin_settings ORDER BY id ASC')) {
      return [tables.admin_settings.slice().sort((a, b) => a.id - b.id)];
    }
    if (q.startsWith('UPDATE admin_settings SET setting_value = ?, updated_by_admin_id = ? WHERE setting_key = ?')) {
      const s = tables.admin_settings.find((x) => x.setting_key === params[2]);
      if (s) {
        s.setting_value = params[0];
        s.updated_by_admin_id = params[1];
      }
      return [{ affectedRows: s ? 1 : 0 }];
    }
    if (q.startsWith('SELECT al.*, u.email AS admin_email FROM audit_logs al')) {
      const rows = tables.audit_logs
        .map((al) => {
          const u = tables.users.find((x) => x.id === al.admin_user_id) || {};
          return { ...al, admin_email: u.email || null };
        })
        .sort((a, b) => b.id - a.id);
      return [rows];
    }

    // Phase 14-18 In-Memory Handlers (Employer Overview QR/Attendance, Skill Videos, Vlogs, Razorpay Escrow, Wallet)
    if (q.startsWith('SELECT COUNT(*) AS activeQrCount FROM qr_tokens')) {
      const now = Date.now();
      const cnt = tables.qr_tokens.filter(
        (t) => t.employer_id === Number(params[0]) && !t.used_at && Number(t.is_revoked) === 0 && new Date(t.expires_at).getTime() > now
      ).length;
      return [[{ activeQrCount: cnt }]];
    }
    if (q.startsWith('SELECT a.id AS attendance_id, a.gig_id, a.worker_id, a.punch_in_at, g.title AS gig_title')) {
      const rows = tables.attendance
        .filter((a) => a.employer_id === Number(params[0]) && a.status === 'checked_in')
        .map((a) => {
          const g = tables.gigs.find((x) => x.id === a.gig_id) || {};
          const w = tables.workers.find((x) => x.id === a.worker_id) || {};
          return { ...a, attendance_id: a.id, gig_title: g.title, worker_name: w.full_name, primary_skill: w.primary_skill };
        });
      return [rows];
    }
    if (q.startsWith('SELECT qt.*, g.title AS gig_title FROM qr_tokens qt JOIN gigs g ON g.id = qt.gig_id ORDER BY qt.id DESC')) {
      const rows = tables.qr_tokens
        .map((qt) => ({ ...qt, gig_title: tables.gigs.find((g) => g.id === qt.gig_id)?.title || null }))
        .sort((a, b) => b.id - a.id);
      return [rows];
    }
    if (q.startsWith("SELECT id, employer_id, gig_id, worker_id, status, punch_in_at FROM attendance WHERE status = 'checked_in'")) {
      return [tables.attendance.filter((a) => a.status === 'checked_in')];
    }
    if (q.startsWith('SELECT * FROM employer_documents WHERE employer_id = ?')) {
      return [tables.employer_documents.filter((d) => d.employer_id === Number(params[0])).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT g.*, c.name AS category_name FROM gigs g LEFT JOIN gig_categories c ON c.id = g.category_id WHERE g.employer_id = ?')) {
      return [
        tables.gigs
          .filter((g) => g.employer_id === Number(params[0]))
          .map((g) => ({ ...g, category_name: tables.gig_categories.find((c) => c.id === g.category_id)?.name || null }))
          .sort((a, b) => b.id - a.id),
      ];
    }
    if (q.startsWith('SELECT qt.*, g.title AS gig_title FROM qr_tokens qt JOIN gigs g ON g.id = qt.gig_id WHERE qt.employer_id = ?')) {
      return [
        tables.qr_tokens
          .filter((qt) => qt.employer_id === Number(params[0]))
          .map((qt) => ({ ...qt, gig_title: tables.gigs.find((g) => g.id === qt.gig_id)?.title || null }))
          .sort((a, b) => b.id - a.id),
      ];
    }
    if (q.startsWith('SELECT a.*, g.title AS gig_title, w.full_name AS worker_name, w.primary_skill FROM attendance a JOIN gigs g ON g.id = a.gig_id')) {
      return [
        tables.attendance
          .filter((a) => a.employer_id === Number(params[0]))
          .map((a) => ({
            ...a,
            gig_title: tables.gigs.find((g) => g.id === a.gig_id)?.title || null,
            worker_name: tables.workers.find((w) => w.id === a.worker_id)?.full_name || null,
            primary_skill: tables.workers.find((w) => w.id === a.worker_id)?.primary_skill || null,
          }))
          .sort((a, b) => b.id - a.id),
      ];
    }
    if (q.startsWith('SELECT p.*, g.title AS gig_title, w.full_name AS worker_name FROM payments p JOIN gigs g ON g.id = p.gig_id JOIN workers w ON w.id = p.worker_id WHERE p.employer_id = ?')) {
      return [
        tables.payments
          .filter((p) => p.employer_id === Number(params[0]))
          .map((p) => ({
            ...p,
            gig_title: tables.gigs.find((g) => g.id === p.gig_id)?.title || null,
            worker_name: tables.workers.find((w) => w.id === p.worker_id)?.full_name || null,
          }))
          .sort((a, b) => b.id - a.id),
      ];
    }
    if (q.startsWith('SELECT extracted_keywords_json FROM worker_skill_videos WHERE worker_id = ?')) {
      return [tables.worker_skill_videos.filter((v) => v.worker_id === Number(params[0]))];
    }
    if (q.startsWith('UPDATE worker_profiles SET user_mode = COALESCE')) {
      const wp = tables.worker_profiles.find((p) => p.worker_id === Number(params[2]));
      if (wp) {
        if (params[0]) wp.user_mode = params[0];
        if (params[1]) wp.preferred_work_mode = params[1];
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE workers SET primary_skill = ? WHERE id = ?')) {
      const w = tables.workers.find((x) => x.id === Number(params[1]));
      if (w) w.primary_skill = params[0];
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO worker_skill_videos')) {
      const v = {
        id: nextIds.skillVideos++,
        worker_id: Number(params[0]),
        title: params[1],
        description: params[2],
        spoken_transcript: params[3],
        video_path: params[4],
        mime_type: params[5],
        file_size: params[6],
        duration_seconds: Number(params[7]),
        core_category: params[8],
        extracted_keywords_json: params[9],
        assigned_skills_json: params[10],
        created_at: new Date().toISOString(),
      };
      tables.worker_skill_videos.push(v);
      return [{ insertId: v.id }];
    }
    if (q.startsWith('DELETE FROM worker_skill_videos WHERE id = ?')) {
      const idx = tables.worker_skill_videos.findIndex((v) => v.id === Number(params[0]) && v.worker_id === Number(params[1]));
      if (idx === -1) return [{ affectedRows: 0 }];
      tables.worker_skill_videos.splice(idx, 1);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT id, city, primary_skill FROM workers WHERE user_id = ?')) {
      return [tables.workers.filter((w) => w.user_id === Number(params[0]))];
    }
    if (q.startsWith('SELECT id, city FROM employers WHERE user_id = ?')) {
      return [tables.employers.filter((e) => e.user_id === Number(params[0]))];
    }
    if (q.startsWith('INSERT INTO work_vlogs')) {
      const v = {
        id: nextIds.workVlogs++,
        user_id: Number(params[0]),
        author_role: params[1],
        worker_id: params[2],
        employer_id: params[3],
        gig_id: params[4],
        post_type: params[5],
        title: params[6],
        content: params[7],
        media_path: params[8],
        media_type: params[9],
        skill_tag: params[10],
        city: params[11],
        likes_count: 0,
        created_at: new Date().toISOString(),
      };
      tables.work_vlogs.push(v);
      return [{ insertId: v.id }];
    }
    if (q.startsWith('SELECT v.*, w.full_name AS worker_name')) {
      const uid = Number(params[0]);
      let rows = tables.work_vlogs.map((v) => {
        const w = tables.workers.find((x) => x.id === v.worker_id) || {};
        const wp = tables.worker_profiles.find((x) => x.worker_id === v.worker_id) || {};
        const e = tables.employers.find((x) => x.id === v.employer_id) || {};
        const g = tables.gigs.find((x) => x.id === v.gig_id) || {};
        const liked = tables.work_vlog_likes.some((l) => l.vlog_id === v.id && l.user_id === uid);
        return {
          ...v,
          worker_name: w.full_name || null,
          worker_skill: w.primary_skill || null,
          profile_photo_path: wp.profile_photo_path || null,
          employer_company: e.company_name || null,
          employer_contact: e.contact_name || null,
          gig_title: g.title || null,
          liked_by_me: liked ? 1 : 0,
        };
      });
      if (q.includes('v.post_type = ?')) rows = rows.filter((r) => r.post_type === params[1]);
      return [rows.sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT id, likes_count FROM work_vlogs WHERE id = ?')) {
      return [tables.work_vlogs.filter((v) => v.id === Number(params[0]))];
    }
    if (q.startsWith('SELECT likes_count FROM work_vlogs WHERE id = ?')) {
      return [tables.work_vlogs.filter((v) => v.id === Number(params[0])).map((v) => ({ likes_count: v.likes_count }))];
    }
    if (q.startsWith('SELECT id FROM work_vlog_likes WHERE vlog_id = ? AND user_id = ?')) {
      return [tables.work_vlog_likes.filter((l) => l.vlog_id === Number(params[0]) && l.user_id === Number(params[1]))];
    }
    if (q.startsWith('INSERT INTO work_vlog_likes')) {
      const l = { id: nextIds.workVlogLikes++, vlog_id: Number(params[0]), user_id: Number(params[1]) };
      tables.work_vlog_likes.push(l);
      return [{ insertId: l.id }];
    }
    if (q.startsWith('DELETE FROM work_vlog_likes WHERE id = ?')) {
      tables.work_vlog_likes = tables.work_vlog_likes.filter((l) => l.id !== Number(params[0]));
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE work_vlogs SET likes_count = likes_count + 1')) {
      const v = tables.work_vlogs.find((x) => x.id === Number(params[0]));
      if (v) v.likes_count += 1;
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE work_vlogs SET likes_count = GREATEST(0, likes_count - 1)')) {
      const v = tables.work_vlogs.find((x) => x.id === Number(params[0]));
      if (v) v.likes_count = Math.max(0, v.likes_count - 1);
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT id, user_id FROM work_vlogs WHERE id = ?')) {
      return [tables.work_vlogs.filter((v) => v.id === Number(params[0]))];
    }
    if (q.startsWith('DELETE FROM work_vlogs WHERE id = ?')) {
      tables.work_vlogs = tables.work_vlogs.filter((v) => v.id !== Number(params[0]));
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("SELECT id, full_name, primary_skill, city, availability_status, kyc_status FROM workers WHERE availability_status = 'available'")) {
      return [tables.workers.filter((w) => w.availability_status === 'available')];
    }
    if (q.startsWith("SELECT id, status, gross_amount FROM payments WHERE gig_id = ? AND employer_id = ? AND status IN ('locked', 'release_pending')")) {
      return [tables.payments.filter((p) => p.gig_id === Number(params[0]) && p.employer_id === Number(params[1]) && ['locked', 'release_pending'].includes(p.status)).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('UPDATE qr_tokens SET payment_id = ?, escrow_verified = 1 WHERE id = ?')) {
      const qt = tables.qr_tokens.find((x) => x.id === Number(params[1]));
      if (qt) {
        qt.payment_id = Number(params[0]);
        qt.escrow_verified = 1;
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("SELECT worker_id FROM gig_applications WHERE gig_id = ? AND status IN ('accepted', 'shortlisted', 'applied')")) {
      return [tables.gig_applications.filter((a) => a.gig_id === Number(params[0]) && ['accepted', 'shortlisted', 'applied'].includes(a.status))];
    }
    if (q.startsWith("UPDATE payments SET gateway = 'razorpay', razorpay_order_id = ?, auto_release_on_punchout = 1")) {
      const p = tables.payments.find((x) => x.id === Number(params[1]));
      if (p) {
        p.gateway = 'razorpay';
        p.razorpay_order_id = params[0];
        p.auto_release_on_punchout = 1;
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith("UPDATE payments SET gateway = 'razorpay', razorpay_order_id = ?, razorpay_payment_id = ?")) {
      const p = tables.payments.find((x) => x.id === Number(params[3]));
      if (p) {
        p.gateway = 'razorpay';
        p.razorpay_order_id = params[0];
        p.razorpay_payment_id = params[1];
        p.razorpay_signature = params[2];
        p.escrow_qr_ready = 1;
        p.auto_release_on_punchout = 1;
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM payments WHERE gig_id = ? AND worker_id = ?')) {
      return [
        tables.payments
          .filter((p) => p.gig_id === Number(params[0]) && p.worker_id === Number(params[1]) && ['locked', 'release_pending'].includes(p.status) && Number(p.auto_release_on_punchout) === 1)
          .sort((a, b) => b.id - a.id)
          .slice(0, 1),
      ];
    }
    if (q.startsWith('SELECT * FROM payments WHERE gig_id = ? ORDER BY id DESC')) {
      return [tables.payments.filter((p) => p.gig_id === Number(params[0])).sort((a, b) => b.id - a.id).slice(0, 1)];
    }
    if (q.startsWith('SELECT * FROM qr_tokens WHERE gig_id = ? ORDER BY id DESC')) {
      return [tables.qr_tokens.filter((t) => t.gig_id === Number(params[0])).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT * FROM attendance WHERE gig_id = ? ORDER BY id DESC')) {
      return [tables.attendance.filter((a) => a.gig_id === Number(params[0])).sort((a, b) => b.id - a.id).slice(0, 1)];
    }
    if (q.startsWith("UPDATE payments SET shift_verified = 1, status = 'released'")) {
      const p = tables.payments.find((x) => x.id === Number(params[0]));
      if (p) {
        p.shift_verified = 1;
        p.status = 'released';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE worker_wallets SET available_balance = available_balance + ?')) {
      const w = tables.worker_wallets.find((x) => x.worker_id === Number(params[2]));
      if (w) {
        w.available_balance = Math.round((Number(w.available_balance) + Number(params[0])) * 100) / 100;
        w.total_earned = Math.round((Number(w.total_earned) + Number(params[1])) * 100) / 100;
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE worker_wallets SET available_balance = available_balance - ?')) {
      const w = tables.worker_wallets.find((x) => x.worker_id === Number(params[2]));
      if (w && Number(w.available_balance) >= Number(params[0])) {
        w.available_balance = Math.round((Number(w.available_balance) - Number(params[0])) * 100) / 100;
        w.total_withdrawn = Math.round((Number(w.total_withdrawn) + Number(params[1])) * 100) / 100;
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT available_balance FROM worker_wallets WHERE worker_id = ?')) {
      return [tables.worker_wallets.filter((w) => w.worker_id === Number(params[0]))];
    }
    if (q.startsWith('UPDATE shift_payments SET release_eligible = 1, status = \'released\'')) {
      const sp = tables.shift_payments.find((x) => x.id === Number(params[0]));
      if (sp) {
        sp.release_eligible = 1;
        sp.status = 'released';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE worker_payout_methods SET method_type = ?')) {
      const m = tables.worker_payout_methods.find((x) => x.worker_id === Number(params[6]));
      if (m) {
        m.method_type = params[0];
        m.upi_id = params[1];
        m.account_holder_name = params[2];
        m.bank_name = params[3];
        m.account_number_masked = params[4];
        m.ifsc_code = params[5];
        m.payout_status = 'ready';
      }
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT status, net_amount FROM worker_payouts WHERE worker_id = ?')) {
      return [tables.worker_payouts.filter((p) => p.worker_id === Number(params[0]))];
    }
    if (q.startsWith('SELECT * FROM wallet_withdrawals WHERE worker_id = ?')) {
      return [tables.wallet_withdrawals.filter((w) => w.worker_id === Number(params[0])).sort((a, b) => b.id - a.id)];
    }
    if (q.startsWith('SELECT id FROM workers WHERE user_id = ?')) {
      return [tables.workers.filter((w) => w.user_id === Number(params[0])).map((w) => ({ id: w.id }))];
    }
    if (q.startsWith('INSERT INTO wallet_withdrawals')) {
      const row = {
        id: nextIds.withdrawals++,
        worker_id: Number(params[0]),
        amount: Number(params[1]),
        method_type: params[2],
        destination_masked: params[3],
        reference_code: params[4],
        status: 'completed',
        created_at: new Date().toISOString(),
      };
      tables.wallet_withdrawals.push(row);
      return [{ insertId: row.id }];
    }

    if (q.startsWith('SELECT id, full_name FROM workers WHERE user_id = ?')) {
      return [tables.workers.filter((w) => w.user_id === Number(params[0])).map((w) => ({ id: w.id, full_name: w.full_name }))];
    }
    if (q.startsWith('SELECT id, user_id, full_name FROM workers WHERE user_id = ?')) {
      return [tables.workers.filter((w) => w.user_id === Number(params[0])).map((w) => ({ id: w.id, user_id: w.user_id, full_name: w.full_name }))];
    }
    if (q.startsWith('SELECT employer_id AS profile_id, star_rating, return_rating, would_return FROM work_ratings') || q.startsWith('SELECT worker_id AS profile_id, star_rating, return_rating, would_return FROM work_ratings')) {
      const targetRole = params[0];
      const isEmp = q.startsWith('SELECT employer_id');
      const ids = new Set(params.slice(1).map(Number));
      return [
        tables.work_ratings
          .filter((r) => r.target_role === targetRole && ids.has(Number(isEmp ? r.employer_id : r.worker_id)))
          .map((r) => ({
            profile_id: isEmp ? r.employer_id : r.worker_id,
            star_rating: r.star_rating,
            return_rating: r.return_rating,
            would_return: r.would_return,
          })),
      ];
    }
    if (q.startsWith('SELECT g.id, g.title, g.employer_id, e.user_id AS employer_user_id, e.company_name FROM gigs g')) {
      const g = tables.gigs.find((x) => x.id === Number(params[0]));
      if (!g) return [[]];
      const e = tables.employers.find((x) => x.id === g.employer_id) || {};
      return [[{ id: g.id, title: g.title, employer_id: g.employer_id, employer_user_id: e.user_id, company_name: e.company_name }]];
    }
    if (q.startsWith('SELECT id, user_id FROM workers WHERE id = ?')) {
      return [tables.workers.filter((w) => w.id === Number(params[0])).map((w) => ({ id: w.id, user_id: w.user_id }))];
    }
    if (q.startsWith("SELECT id FROM attendance WHERE gig_id = ? AND worker_id = ? AND status IN ('checked_in', 'checked_out', 'verified')") || q.startsWith("SELECT id FROM attendance WHERE gig_id = ? AND worker_id = ? AND status IN ('checked_out', 'verified')")) {
      return [tables.attendance.filter((a) => a.gig_id === Number(params[0]) && a.worker_id === Number(params[1]) && ['checked_in', 'checked_out', 'verified'].includes(a.status)).slice(0, 1)];
    }
    if (q.startsWith("SELECT id FROM gig_applications WHERE gig_id = ? AND worker_id = ? AND status = 'accepted'")) {
      return [tables.gig_applications.filter((a) => a.gig_id === Number(params[0]) && a.worker_id === Number(params[1]) && a.status === 'accepted').map((a) => ({ id: a.id }))];
    }
    if (q.startsWith("SELECT id FROM gig_agreements WHERE gig_id = ? AND worker_id = ? AND status IN ('active', 'completed')")) {
      return [tables.gig_agreements.filter((a) => a.gig_id === Number(params[0]) && a.worker_id === Number(params[1]) && ['active', 'completed'].includes(a.status)).map((a) => ({ id: a.id }))];
    }
    if (q.startsWith('SELECT wp.id FROM worker_payouts wp JOIN payments p ON p.id = wp.payment_id WHERE p.gig_id = ? AND wp.worker_id = ?')) {
      return [[]];
    }
    if (q.startsWith('SELECT id FROM work_ratings WHERE gig_id = ? AND rater_user_id = ? AND target_user_id = ?')) {
      return [tables.work_ratings.filter((r) => r.gig_id === Number(params[0]) && r.rater_user_id === Number(params[1]) && r.target_user_id === Number(params[2])).map((r) => ({ id: r.id }))];
    }
    if (q.startsWith('INSERT INTO work_ratings')) {
      const row = {
        id: nextIds.workRatings++,
        gig_id: Number(params[0]),
        attendance_id: params[1],
        rater_user_id: Number(params[2]),
        rater_role: params[3],
        target_user_id: Number(params[4]),
        target_role: params[5],
        worker_id: Number(params[6]),
        employer_id: Number(params[7]),
        star_rating: Number(params[8]),
        return_rating: Number(params[9]),
        would_return: Number(params[10]),
        review_text: params[11],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      tables.work_ratings.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('UPDATE work_ratings SET star_rating = ?')) {
      const row = tables.work_ratings.find((r) => r.id === Number(params[5]));
      if (row) {
        row.star_rating = Number(params[0]);
        row.return_rating = Number(params[1]);
        row.would_return = Number(params[2]);
        row.review_text = params[3];
        if (params[4]) row.attendance_id = params[4];
        row.updated_at = new Date().toISOString();
      }
      return [{ affectedRows: row ? 1 : 0 }];
    }
    if (q.startsWith('SELECT wr.*, g.title AS gig_title, w.full_name AS worker_name, e.company_name AS employer_company FROM work_ratings wr')) {
      const isReceived = q.includes('WHERE wr.target_user_id = ?');
      const isGiven = q.includes('WHERE wr.rater_user_id = ?');
      const list = tables.work_ratings
        .filter((r) => (isReceived ? r.target_user_id === Number(params[0]) : isGiven ? r.rater_user_id === Number(params[0]) : r.target_role === params[0]))
        .map((r) => ({
          ...r,
          gig_title: tables.gigs.find((g) => g.id === r.gig_id)?.title || null,
          worker_name: tables.workers.find((w) => w.id === r.worker_id)?.full_name || null,
          employer_company: tables.employers.find((e) => e.id === r.employer_id)?.company_name || null,
        }))
        .sort((a, b) => b.id - a.id);
      return [list];
    }
    if (q.startsWith('SELECT a.id AS attendance_id, a.gig_id, a.punch_out_at, g.title AS gig_title')) {
      const isWorker = q.includes('WHERE a.worker_id = ?');
      return [
        tables.attendance
          .filter((a) => (isWorker ? a.worker_id === Number(params[0]) : a.employer_id === Number(params[0])) && ['checked_in', 'checked_out', 'verified'].includes(a.status))
          .map((a) => {
            const g = tables.gigs.find((x) => x.id === a.gig_id) || {};
            const e = tables.employers.find((x) => x.id === a.employer_id) || {};
            const w = tables.workers.find((x) => x.id === a.worker_id) || {};
            return {
              attendance_id: a.id,
              gig_id: a.gig_id,
              punch_out_at: a.punch_out_at,
              gig_title: g.title,
              employer_id: a.employer_id,
              employer_user_id: e.user_id,
              company_name: e.company_name,
              contact_name: e.contact_name,
              worker_id: a.worker_id,
              worker_user_id: w.user_id,
              worker_name: w.full_name,
            };
          }),
      ];
    }
    if (q.startsWith('SELECT a.worker_id, w.user_id, a.id AS att_id FROM attendance a')) {
      return [
        tables.attendance
          .filter((a) => a.gig_id === Number(params[0]) && ['checked_out', 'verified'].includes(a.status))
          .sort((a, b) => b.id - a.id)
          .slice(0, 1)
          .map((a) => {
            const w = tables.workers.find((x) => x.id === a.worker_id) || {};
            return { worker_id: a.worker_id, user_id: w.user_id, att_id: a.id };
          }),
      ];
    }

    // Phase 19-22 In-Memory Handlers (Duplicate Fraud Guard, Aadhaar AI KYC, Hiring Gate, Unique Per-Worker QR, Notifications, Shift Countdown)
    if (q.startsWith('SELECT id, phone, role FROM users WHERE phone IS NOT NULL AND id != ?')) {
      return [
        tables.users
          .filter((u) => u.phone !== null && u.phone !== undefined && u.id !== Number(params[0]))
          .map((u) => ({ id: u.id, phone: u.phone, role: u.role })),
      ];
    }
    if (q.startsWith('SELECT id, user_id, full_name FROM workers WHERE aadhaar_hash = ? AND id != ?')) {
      return [
        tables.workers
          .filter((w) => w.aadhaar_hash === params[0] && w.id !== Number(params[1]))
          .map((w) => ({ id: w.id, user_id: w.user_id, full_name: w.full_name })),
      ];
    }
    if (q.startsWith('UPDATE workers SET aadhaar_hash = ?, aadhaar_last4 = ?, kyc_status = ?')) {
      const w = tables.workers.find((x) => x.id === Number(params[6]));
      if (w) {
        w.aadhaar_hash = params[0];
        w.aadhaar_last4 = params[1];
        w.kyc_status = params[2];
        w.ai_kyc_confidence = Number(params[3]);
        w.ai_kyc_notes = params[4];
        w.ocr_matched_fields = params[5];
      }
      return [{ affectedRows: w ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE users SET is_verified = 1, phone = COALESCE(phone, ?) WHERE id = ?')) {
      const u = tables.users.find((x) => x.id === Number(params[1]));
      if (u) {
        u.is_verified = 1;
        if (!u.phone && params[0]) u.phone = params[0];
      }
      return [{ affectedRows: u ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE users SET phone = ? WHERE id = ?')) {
      const u = tables.users.find((x) => x.id === Number(params[1]));
      if (u) u.phone = params[0];
      return [{ affectedRows: u ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE kyc_submissions SET status = ?, ai_confidence = ?, ocr_summary = ?')) {
      const s = tables.kyc_submissions.find((x) => x.id === Number(params[4]));
      if (s) {
        s.status = params[0];
        s.ai_confidence = params[1];
        s.ocr_summary = params[2];
        s.fraud_flag = 0;
        s.reviewed_at = params[3];
      }
      return [{ affectedRows: s ? 1 : 0 }];
    }
    if (q.startsWith("UPDATE kyc_documents SET status = 'approved' WHERE submission_id = ?")) {
      tables.kyc_documents.forEach((d) => {
        if (d.submission_id === Number(params[0])) d.status = 'approved';
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE kyc_submissions SET fraud_flag = 1, fraud_reason = ? WHERE user_id = ?')) {
      tables.kyc_submissions.forEach((s) => {
        if (s.user_id === Number(params[1])) {
          s.fraud_flag = 1;
          s.fraud_reason = params[0];
        }
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('INSERT INTO notifications')) {
      const row = {
        id: nextIds.notifications++,
        user_id: Number(params[0]),
        role: params[1],
        gig_id: params[2],
        shift_id: params[3],
        notif_type: params[4],
        title: params[5],
        message: params[6],
        action_tab: params[7],
        is_read: 0,
        created_at: new Date().toISOString(),
      };
      tables.notifications.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('SELECT id FROM notifications WHERE user_id = ? AND shift_id = ? AND notif_type = ?')) {
      return [
        tables.notifications
          .filter((n) => n.user_id === Number(params[0]) && n.shift_id === Number(params[1]) && n.notif_type === params[2])
          .map((n) => ({ id: n.id })),
      ];
    }
    if (q.startsWith('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC')) {
      const limit = Number(params[1] || 25);
      return [tables.notifications.filter((n) => n.user_id === Number(params[0])).sort((a, b) => b.id - a.id).slice(0, limit)];
    }
    if (q.startsWith('UPDATE notifications SET is_read = 1 WHERE user_id = ?')) {
      tables.notifications.forEach((n) => {
        if (n.user_id === Number(params[0])) n.is_read = 1;
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')) {
      tables.notifications.forEach((n) => {
        if (n.id === Number(params[0]) && n.user_id === Number(params[1])) n.is_read = 1;
      });
      return [{ affectedRows: 1 }];
    }
    if (q.startsWith('SELECT * FROM shifts WHERE worker_id = ? AND status = ?') || q.startsWith('SELECT * FROM shifts WHERE employer_id = ? AND status = ?')) {
      const byWorker = q.includes('WHERE worker_id = ?');
      return [
        tables.shifts
          .filter((s) => (byWorker ? s.worker_id === Number(params[0]) : s.employer_id === Number(params[0])) && s.status === params[1])
          .sort((a, b) => b.id - a.id),
      ];
    }
    if (q.startsWith('SELECT * FROM shifts WHERE id = ?')) {
      return [tables.shifts.filter((s) => s.id === Number(params[0])).slice(0, 1)];
    }
    if (q.startsWith('SELECT scheduled_hours, planned_end_at FROM shifts WHERE id = ?')) {
      return [
        tables.shifts
          .filter((s) => s.id === Number(params[0]))
          .map((s) => ({ scheduled_hours: s.scheduled_hours, planned_end_at: s.planned_end_at })),
      ];
    }
    if (q.startsWith('UPDATE shifts SET planned_end_at = ? WHERE id = ?')) {
      const s = tables.shifts.find((x) => x.id === Number(params[1]));
      if (s) s.planned_end_at = params[0] instanceof Date ? params[0].toISOString() : params[0];
      return [{ affectedRows: s ? 1 : 0 }];
    }
    if (q.startsWith('UPDATE shifts SET planned_end_at = NOW() WHERE id = ?')) {
      const s = tables.shifts.find((x) => x.id === Number(params[0]));
      if (s) s.planned_end_at = new Date(Date.now() - 1000).toISOString();
      return [{ affectedRows: s ? 1 : 0 }];
    }
    if (q.startsWith('SELECT id, title FROM gigs WHERE id = ?')) {
      return [tables.gigs.filter((g) => g.id === Number(params[0])).map((g) => ({ id: g.id, title: g.title }))];
    }
    if (q.startsWith('SELECT id, user_id, full_name FROM workers WHERE id = ?') || q.startsWith('SELECT id, user_id, full_name, kyc_status FROM workers WHERE id = ?')) {
      return [tables.workers.filter((w) => w.id === Number(params[0]))];
    }
    if (q.startsWith('SELECT id, user_id, company_name FROM employers WHERE id = ?') || q.startsWith('SELECT user_id, company_name FROM employers WHERE id = ?')) {
      return [tables.employers.filter((e) => e.id === Number(params[0]))];
    }
    if (q.startsWith('SELECT user_id FROM workers WHERE id = ?')) {
      return [tables.workers.filter((w) => w.id === Number(params[0])).map((w) => ({ user_id: w.user_id }))];
    }
    if (q.startsWith('SELECT id, full_name FROM workers') && !q.includes('WHERE')) {
      return [tables.workers.map((w) => ({ id: w.id, full_name: w.full_name }))];
    }
    if (q.startsWith('SELECT ga.worker_id, w.full_name, w.user_id FROM gig_applications ga JOIN workers w')) {
      return [
        tables.gig_applications
          .filter((a) => a.gig_id === Number(params[0]) && a.status === 'accepted')
          .map((a) => {
            const w = tables.workers.find((x) => x.id === a.worker_id) || {};
            return { worker_id: a.worker_id, full_name: w.full_name, user_id: w.user_id };
          }),
      ];
    }
    if (q.startsWith('SELECT ag.worker_id, w.full_name, w.user_id FROM gig_agreements ag JOIN workers w')) {
      return [
        tables.gig_agreements
          .filter((a) => a.gig_id === Number(params[0]) && a.status === 'active')
          .map((a) => {
            const w = tables.workers.find((x) => x.id === a.worker_id) || {};
            return { worker_id: a.worker_id, full_name: w.full_name, user_id: w.user_id };
          }),
      ];
    }
    if (q.startsWith('UPDATE qr_tokens SET target_worker_id = ?, app_scanner_required = 1 WHERE id = ?')) {
      const qt = tables.qr_tokens.find((x) => x.id === Number(params[1]));
      if (qt) {
        qt.target_worker_id = params[0] ? Number(params[0]) : null;
        qt.app_scanner_required = 1;
      }
      return [{ affectedRows: qt ? 1 : 0 }];
    }
    if (q.startsWith('SELECT id, employer_id, title, location_city, status FROM gigs WHERE id = ? AND employer_id = ?')) {
      return [tables.gigs.filter((g) => g.id === Number(params[0]) && g.employer_id === Number(params[1]))];
    }
    if (q.startsWith('SELECT id, status FROM gig_applications WHERE gig_id = ? AND worker_id = ?')) {
      return [tables.gig_applications.filter((a) => a.gig_id === Number(params[0]) && a.worker_id === Number(params[1]))];
    }
    if (q.startsWith("UPDATE gig_applications SET status = 'accepted', decision_note = ? WHERE id = ?")) {
      const a = tables.gig_applications.find((x) => x.id === Number(params[1]));
      if (a) {
        a.status = 'accepted';
        a.decision_note = params[0];
      }
      return [{ affectedRows: a ? 1 : 0 }];
    }
    if (q.startsWith("INSERT INTO gig_applications (gig_id, worker_id, cover_note, status, decision_note)")) {
      const row = {
        id: nextIds.apps++,
        gig_id: Number(params[0]),
        worker_id: Number(params[1]),
        cover_note: 'Direct employer hire offer',
        expected_wage: null,
        status: 'accepted',
        decision_note: params[2],
        applied_at: new Date().toISOString(),
      };
      tables.gig_applications.push(row);
      return [{ insertId: row.id }];
    }
    if (q.startsWith('SELECT g.title, e.company_name FROM gigs g JOIN employers e')) {
      const g = tables.gigs.find((x) => x.id === Number(params[0])) || {};
      const e = tables.employers.find((x) => x.id === g.employer_id) || {};
      return [[{ title: g.title, company_name: e.company_name }]];
    }
    if (q.startsWith('SELECT w.id, w.full_name, w.primary_skill, w.city, w.kyc_status, w.aadhaar_last4')) {
      if (q.includes('WHERE w.id = ?')) {
        return [tables.workers.filter((w) => w.id === Number(params[0]))];
      }
      return [
        tables.workers
          .map((w) => {
            const wp = tables.worker_profiles.find((p) => p.worker_id === w.id) || {};
            return { ...w, bio: wp.bio, hourly_rate_min: wp.hourly_rate_min, daily_rate_min: wp.daily_rate_min, profile_photo_path: wp.profile_photo_path, resume_path: wp.resume_path };
          })
          .sort((a, b) => b.id - a.id),
      ];
    }
    if (q.startsWith('SELECT wr.star_rating, wr.return_rating, wr.would_return, wr.review_text')) {
      return [
        tables.work_ratings
          .filter((r) => r.target_role === 'worker' && r.worker_id === Number(params[0]))
          .map((r) => ({ ...r, rater_name: tables.employers.find((e) => e.id === r.employer_id)?.company_name || 'Employer' })),
      ];
    }
    if (q.startsWith('SELECT ga.*, g.title AS gig_title, g.base_wage AS gig_wage')) {
      const empId = Number(params[0]);
      const rows = tables.gig_applications
        .map((ga) => {
          const g = tables.gigs.find((x) => x.id === ga.gig_id);
          if (!g || g.employer_id !== empId) return null;
          const w = tables.workers.find((x) => x.id === ga.worker_id) || {};
          const wp = tables.worker_profiles.find((x) => x.worker_id === ga.worker_id) || {};
          return { ...ga, gig_title: g.title, gig_wage: g.base_wage, gig_wage_type: g.wage_type, worker_user_id: w.user_id, full_name: w.full_name, primary_skill: w.primary_skill, worker_city: w.city, kyc_status: w.kyc_status, aadhaar_last4: w.aadhaar_last4, ai_kyc_confidence: w.ai_kyc_confidence, resume_path: wp.resume_path };
        })
        .filter(Boolean)
        .sort((a, b) => b.id - a.id);
      return [rows];
    }

    if (q.startsWith('SELECT ga.gig_id, g.title AS gig_title, e.id AS employer_id')) {
      return [
        tables.gig_applications
          .filter((ga) => ga.worker_id === Number(params[0]) && ga.status === 'accepted')
          .map((ga) => {
            const g = tables.gigs.find((x) => x.id === ga.gig_id) || {};
            const e = tables.employers.find((x) => x.id === g.employer_id) || {};
            return { gig_id: ga.gig_id, gig_title: g.title, employer_id: e.id, employer_user_id: e.user_id, company_name: e.company_name, contact_name: e.contact_name };
          }),
      ];
    }
    if (q.startsWith('SELECT ga.gig_id, g.title AS gig_title, w.id AS worker_id')) {
      return [
        tables.gig_applications
          .filter((ga) => {
            const g = tables.gigs.find((x) => x.id === ga.gig_id);
            return g && g.employer_id === Number(params[0]) && ga.status === 'accepted';
          })
          .map((ga) => {
            const g = tables.gigs.find((x) => x.id === ga.gig_id) || {};
            const w = tables.workers.find((x) => x.id === ga.worker_id) || {};
            return { gig_id: ga.gig_id, gig_title: g.title, worker_id: w.id, worker_user_id: w.user_id, worker_name: w.full_name };
          }),
      ];
    }

    throw new Error('Unhandled SQL in test double: ' + q);
  }

  return {
    tables,
    query,
    async getConnection() {
      return {
        query,
        async beginTransaction() {},
        async commit() {},
        async rollback() {},
        release() {},
      };
    },
  };
}

function extractCookie(res) {
  const raw = res.headers.get('set-cookie');
  if (!raw) return '';
  return raw.split(';')[0];
}

test('schema.sql includes all Phase 2–12 MySQL tables and seeds', () => {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  for (const table of [
    'users',
    'workers',
    'employers',
    'admins',
    'otp_verifications',
    'user_sessions',
    'worker_profiles',
    'worker_documents',
    'worker_skills',
    'worker_education',
    'worker_availability',
    'worker_experience',
    'employer_profiles',
    'employer_documents',
    'employer_verification',
    'gig_categories',
    'gigs',
    'gig_requirements',
    'kyc_submissions',
    'kyc_documents',
    'kyc_verification_logs',
    'gig_applications',
    'worker_matches',
    'gig_shortlists',
    'negotiations',
    'wage_offers',
    'negotiation_messages',
    'gig_agreements',
    'conversations',
    'conversation_members',
    'messages',
    'message_attachments',
    'message_status',
    'blocked_users',
    'message_reports',
    'payments',
    'escrow_transactions',
    'commissions',
    'worker_payouts',
    'transaction_history',
    'qr_tokens',
    'attendance',
    'attendance_logs',
    'shift_records',
    'shifts',
    'shift_attendance',
    'shift_payments',
    'payout_records',
    'admin_settings',
    'audit_logs',
    'disputes',
  ]) {
    assert.ok(sql.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `Missing table ${table} in schema.sql`);
  }
  assert.ok(sql.includes('admin@workbridge.local'), 'Missing default admin seed');
  assert.ok(sql.includes('Delivery & Logistics'), 'Missing gig category seed');
  assert.ok(sql.includes('commission_rate_percent'), 'Missing default admin settings seed');
});

test('Phase 2 Auth, OTP, RBAC, Profile, Password Reset, and Logout flows (in-memory DB test double)', async () => {
  const fakeDb = createInMemoryDb();
  db.pool.query = fakeDb.query;
  db.pool.getConnection = fakeDb.getConnection;

  const app = require('./server');
  const srv = app.listen(0);
  await new Promise((resolve) => srv.once('listening', resolve));
  const base = `http://127.0.0.1:${srv.address().port}`;

  try {
    // 1. All public, auth, and dashboard HTML pages + scripts load with 200
    for (const p of [
      '/index.html',
      '/about.html',
      '/contact.html',
      '/forgot-password.html',
      '/worker-login.html',
      '/worker-register.html',
      '/worker-dashboard.html',
      '/employer-login.html',
      '/employer-register.html',
      '/employer-dashboard.html',
      '/admin-login.html',
      '/admin-dashboard.html',
      '/style.css',
      '/app.js',
      '/worker.js',
      '/employer.js',
      '/admin.js',
    ]) {
      const pageRes = await fetch(base + p);
      assert.strictEqual(pageRes.status, 200, `Expected 200 for ${p}`);
    }

    // 2. Worker registration stores hashed password and returns devOtp
    const regWorkerRes = await fetch(`${base}/api/auth/register/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Ravi Kumar',
        email: 'ravi@example.com',
        phone: '9876543210',
        primarySkill: 'Electrician',
        city: 'Pune',
        password: 'password123',
      }),
    });
    const regWorker = await regWorkerRes.json();
    assert.strictEqual(regWorkerRes.status, 201);
    assert.strictEqual(regWorker.requiresOtp, true);
    assert.match(regWorker.devOtp, /^\d{6}$/);
    const storedWorkerUser = fakeDb.tables.users.find((u) => u.email === 'ravi@example.com');
    assert.notStrictEqual(storedWorkerUser.password_hash, 'password123');

    // 3. Unverified worker login is rejected until OTP is verified
    const unverifiedLogin = await fetch(`${base}/api/auth/login/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'ravi@example.com', password: 'password123' }),
    });
    assert.strictEqual(unverifiedLogin.status, 403);
    const unverifiedJson = await unverifiedLogin.json();
    assert.strictEqual(unverifiedJson.requiresOtp, true);

    // 4. Wrong OTP fails, valid OTP activates account and issues session cookie
    const badOtp = await fetch(`${base}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@example.com', otp: '000000' }),
    });
    assert.strictEqual(badOtp.status, 400);

    const okOtp = await fetch(`${base}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@example.com', otp: unverifiedJson.devOtp }),
    });
    assert.strictEqual(okOtp.status, 200);
    const workerCookie = extractCookie(okOtp);
    assert.ok(workerCookie.startsWith('wb_session='));

    // 5. RBAC: Worker can access worker overview, denied on employer & admin
    const workerMe = await fetch(`${base}/api/auth/me`, { headers: { Cookie: workerCookie } });
    assert.strictEqual(workerMe.status, 200);
    const workerOverview = await fetch(`${base}/api/worker/overview`, { headers: { Cookie: workerCookie } });
    assert.strictEqual(workerOverview.status, 200);
    const deniedEmployer = await fetch(`${base}/api/employer/overview`, { headers: { Cookie: workerCookie } });
    assert.strictEqual(deniedEmployer.status, 403);
    const deniedAdmin = await fetch(`${base}/api/admin/overview`, { headers: { Cookie: workerCookie } });
    assert.strictEqual(deniedAdmin.status, 403);

    // Cross-portal login blocked (worker cannot login on employer endpoint)
    const wrongPortal = await fetch(`${base}/api/auth/login/employer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@example.com', password: 'password123' }),
    });
    assert.strictEqual(wrongPortal.status, 403);

    // 6. Employer registration + OTP + RBAC check
    const regEmpRes = await fetch(`${base}/api/auth/register/employer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        companyName: 'Metro Logistics',
        contactName: 'Anita Sharma',
        email: 'anita@metro.com',
        phone: '9123456780',
        city: 'Mumbai',
        password: 'employer123',
      }),
    });
    const regEmp = await regEmpRes.json();
    assert.strictEqual(regEmpRes.status, 201);
    const empVerify = await fetch(`${base}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'anita@metro.com', otp: regEmp.devOtp }),
    });
    const empCookie = extractCookie(empVerify);
    assert.strictEqual((await fetch(`${base}/api/employer/overview`, { headers: { Cookie: empCookie } })).status, 200);
    assert.strictEqual((await fetch(`${base}/api/worker/overview`, { headers: { Cookie: empCookie } })).status, 403);

    // 7. Seeded Admin login + RBAC check
    const adminLogin = await fetch(`${base}/api/auth/login/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@workbridge.local', password: 'Admin@123' }),
    });
    assert.strictEqual(adminLogin.status, 200);
    const adminCookie = extractCookie(adminLogin);
    assert.strictEqual((await fetch(`${base}/api/admin/overview`, { headers: { Cookie: adminCookie } })).status, 200);
    assert.strictEqual((await fetch(`${base}/api/employer/overview`, { headers: { Cookie: adminCookie } })).status, 403);

    // 8. Profile management (update fields + password change)
    const updateProf = await fetch(`${base}/api/auth/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: workerCookie },
      body: JSON.stringify({
        fullName: 'Ravi K. Verma',
        city: 'Bengaluru',
        currentPassword: 'password123',
        newPassword: 'newpass456',
      }),
    });
    const updatedJson = await updateProf.json();
    assert.strictEqual(updateProf.status, 200);
    assert.strictEqual(updatedJson.user.profile.full_name, 'Ravi K. Verma');
    assert.strictEqual(updatedJson.user.profile.city, 'Bengaluru');

    // 9. Forgot password & Reset password revokes existing sessions
    const forgotRes = await fetch(`${base}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@example.com' }),
    });
    const forgotJson = await forgotRes.json();
    assert.strictEqual(forgotRes.status, 200);
    assert.match(forgotJson.devOtp, /^\d{6}$/);

    const resetRes = await fetch(`${base}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@example.com', otp: forgotJson.devOtp, newPassword: 'resetpass789' }),
    });
    assert.strictEqual(resetRes.status, 200);

    // Old workerCookie is now revoked
    const revokedMe = await fetch(`${base}/api/auth/me`, { headers: { Cookie: workerCookie } });
    assert.strictEqual(revokedMe.status, 401);

    // Login with reset password succeeds, then logout revokes the new session
    const relogin = await fetch(`${base}/api/auth/login/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'ravi@example.com', password: 'resetpass789' }),
    });
    assert.strictEqual(relogin.status, 200);
    const freshCookie = extractCookie(relogin);

    // 10. Phase 3 Worker Application: profile, photo, skills, education, experience, gov ID, resume, availability, history & earnings
    const empBlocked = await fetch(`${base}/api/worker/profile`, { headers: { Cookie: empCookie } });
    assert.strictEqual(empBlocked.status, 403);

    const wpUpdate = await fetch(`${base}/api/worker/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({
        fullName: 'Ravi K. Verma',
        phone: '9876543211',
        primarySkill: 'Industrial Electrician',
        bio: 'Certified wiring and panel technician.',
        gender: 'male',
        address: 'MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
        hourlyRateMin: 150,
        dailyRateMin: 900,
      }),
    });
    assert.strictEqual(wpUpdate.status, 200);

    const uploadedFiles = [];
    const photoFd = new FormData();
    photoFd.append('photo', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'avatar.png');
    const photoRes = await fetch(`${base}/api/worker/upload/photo`, {
      method: 'POST',
      headers: { Cookie: freshCookie },
      body: photoFd,
    });
    const photoJson = await photoRes.json();
    assert.strictEqual(photoRes.status, 201);
    assert.ok(photoJson.profilePhotoPath.startsWith('/uploads/'));
    uploadedFiles.push(photoJson.profilePhotoPath);

    const idFd = new FormData();
    idFd.append('documentName', 'Aadhaar Card');
    idFd.append('documentNumber', '123456789012');
    idFd.append('document', new Blob(['%PDF-1.4 fake'], { type: 'application/pdf' }), 'aadhaar.pdf');
    const idRes = await fetch(`${base}/api/worker/upload/gov-id`, {
      method: 'POST',
      headers: { Cookie: freshCookie },
      body: idFd,
    });
    const idJson = await idRes.json();
    assert.strictEqual(idRes.status, 201);
    assert.strictEqual(idJson.document.document_number_masked, '********9012');
    uploadedFiles.push(idJson.document.file_path);

    const resumeFd = new FormData();
    resumeFd.append('resume', new Blob(['%PDF-1.4 resume'], { type: 'application/pdf' }), 'ravi-cv.pdf');
    const resumeRes = await fetch(`${base}/api/worker/upload/resume`, {
      method: 'POST',
      headers: { Cookie: freshCookie },
      body: resumeFd,
    });
    const resumeJson = await resumeRes.json();
    assert.strictEqual(resumeRes.status, 201);
    uploadedFiles.push(resumeJson.resumePath);

    const skillRes = await fetch(`${base}/api/worker/skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ skillName: 'Three-Phase Wiring', proficiencyLevel: 'expert', yearsExperience: 4 }),
    });
    const skillJson = await skillRes.json();
    assert.strictEqual(skillRes.status, 201);

    const eduRes = await fetch(`${base}/api/worker/education`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ institution: 'Govt ITI', qualification: 'ITI Electrician', startYear: 2018, endYear: 2020 }),
    });
    assert.strictEqual(eduRes.status, 201);

    const expRes = await fetch(`${base}/api/worker/experience`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ jobTitle: 'Maintenance Tech', companyName: 'Metro Infra', isCurrent: true }),
    });
    assert.strictEqual(expRes.status, 201);

    const availRes = await fetch(`${base}/api/worker/availability`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ isAvailable: false, preferredShift: 'morning', daysAvailable: 'Mon-Fri' }),
    });
    const availJson = await availRes.json();
    assert.strictEqual(availRes.status, 200);
    assert.strictEqual(availJson.availability.availability_status, 'offline');

    const fullOverview = await fetch(`${base}/api/worker/overview`, { headers: { Cookie: freshCookie } });
    const fullOverviewJson = await fullOverview.json();
    assert.strictEqual(fullOverview.status, 200);
    assert.strictEqual(fullOverviewJson.summary.profileCompletion, 100);
    assert.strictEqual(fullOverviewJson.summary.kycStatus, 'pending');
    assert.strictEqual(fullOverviewJson.summary.availabilityStatus, 'offline');
    assert.strictEqual(fullOverviewJson.summary.skillsCount, 1);
    assert.strictEqual(fullOverviewJson.summary.documentsCount, 2);

    const delSkill = await fetch(`${base}/api/worker/skills/${skillJson.skill.id}`, {
      method: 'DELETE',
      headers: { Cookie: freshCookie },
    });
    assert.strictEqual(delSkill.status, 200);

    const histRes = await fetch(`${base}/api/worker/jobs/history`, { headers: { Cookie: freshCookie } });
    assert.strictEqual(histRes.status, 200);
    const earnRes = await fetch(`${base}/api/worker/earnings`, { headers: { Cookie: freshCookie } });
    assert.strictEqual(earnRes.status, 200);

    for (const rel of uploadedFiles) {
      const full = path.join(__dirname, rel.replace(/^\//, ''));
      if (fs.existsSync(full)) fs.unlinkSync(full);
    }

    // 11. Phase 4 Employer Application: company profile, logo, business doc, verification status, gig CRUD, view worker profiles & activities
    const workerBlocked = await fetch(`${base}/api/employer/gigs`, { headers: { Cookie: freshCookie } });
    assert.strictEqual(workerBlocked.status, 403);

    const empProfRes = await fetch(`${base}/api/employer/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        companyName: 'Metro Logistics Pvt Ltd',
        contactName: 'Anita Sharma',
        phone: '9123456789',
        businessType: 'Logistics & Warehousing',
        registrationNumber: 'UDYAM-MH-01-009911',
        taxId: '27ABCDE1234F1Z5',
        website: 'https://metrologistics.example.com',
        addressLine: 'Plot 14, MIDC Andheri East',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400093',
        description: 'Same-day regional warehouse and fleet operations.',
      }),
    });
    assert.strictEqual(empProfRes.status, 200);

    const empUploaded = [];
    const logoFd = new FormData();
    logoFd.append('logo', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'logo.png');
    const logoRes = await fetch(`${base}/api/employer/upload/logo`, {
      method: 'POST',
      headers: { Cookie: empCookie },
      body: logoFd,
    });
    const logoJson = await logoRes.json();
    assert.strictEqual(logoRes.status, 201);
    empUploaded.push(logoJson.logoPath);

    const bizDocFd = new FormData();
    bizDocFd.append('documentType', 'tax_certificate');
    bizDocFd.append('documentName', 'GST Certificate');
    bizDocFd.append('documentNumber', '27ABCDE1234F1Z5');
    bizDocFd.append('document', new Blob(['%PDF-1.4 gst'], { type: 'application/pdf' }), 'gst.pdf');
    const bizDocRes = await fetch(`${base}/api/employer/upload/document`, {
      method: 'POST',
      headers: { Cookie: empCookie },
      body: bizDocFd,
    });
    const bizDocJson = await bizDocRes.json();
    assert.strictEqual(bizDocRes.status, 201);
    assert.strictEqual(bizDocJson.document.document_number_masked, '***********F1Z5');
    empUploaded.push(bizDocJson.document.file_path);

    const createGigRes = await fetch(`${base}/api/employer/gigs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        categoryId: 2,
        title: 'Warehouse Shift Loader',
        description: 'Load and sort incoming parcels safely.',
        locationCity: 'Mumbai',
        locationArea: 'Andheri East',
        address: 'Gate 4, MIDC',
        baseWage: 700,
        wageType: 'daily',
        workersNeeded: 3,
        requirements: 'Heavy Lifting, Barcode Scanning',
      }),
    });
    const createdGigJson = await createGigRes.json();
    assert.strictEqual(createGigRes.status, 201);
    assert.strictEqual(createdGigJson.gig.title, 'Warehouse Shift Loader');
    assert.strictEqual(createdGigJson.gig.requirements.length, 2);

    const editGigRes = await fetch(`${base}/api/employer/gigs/${createdGigJson.gig.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        categoryId: 2,
        title: 'Senior Warehouse Loader',
        description: 'Lead afternoon parcel loading team.',
        locationCity: 'Mumbai',
        baseWage: 800,
        wageType: 'daily',
        workersNeeded: 4,
        status: 'open',
        requirements: 'Pallet Jack, Safety Compliance',
      }),
    });
    const editedGigJson = await editGigRes.json();
    assert.strictEqual(editGigRes.status, 200);
    assert.strictEqual(editedGigJson.gig.title, 'Senior Warehouse Loader');
    assert.strictEqual(editedGigJson.gig.base_wage, 800);

    const empOverviewRes = await fetch(`${base}/api/employer/overview`, { headers: { Cookie: empCookie } });
    const empOverviewJson = await empOverviewRes.json();
    assert.strictEqual(empOverviewRes.status, 200);
    assert.strictEqual(empOverviewJson.summary.openGigs, 1);
    assert.strictEqual(empOverviewJson.summary.verificationStatus, 'pending');
    assert.strictEqual(empOverviewJson.summary.profileCompletion, 100);

    const workersDirRes = await fetch(`${base}/api/employer/workers`, { headers: { Cookie: empCookie } });
    const workersDirJson = await workersDirRes.json();
    assert.strictEqual(workersDirRes.status, 200);
    assert.strictEqual(workersDirJson.workers.length, 1);

    const viewWorkerRes = await fetch(`${base}/api/employer/workers/${workersDirJson.workers[0].id}`, {
      headers: { Cookie: empCookie },
    });
    const viewWorkerJson = await viewWorkerRes.json();
    assert.strictEqual(viewWorkerRes.status, 200);
    assert.strictEqual(viewWorkerJson.worker.full_name, 'Ravi K. Verma');
    assert.strictEqual(viewWorkerJson.documents, undefined);

    const actRes = await fetch(`${base}/api/employer/activities`, { headers: { Cookie: empCookie } });
    const actJson = await actRes.json();
    assert.strictEqual(actRes.status, 200);
    assert.ok(actJson.activities.length >= 2);

    const delGigRes = await fetch(`${base}/api/employer/gigs/${createdGigJson.gig.id}`, {
      method: 'DELETE',
      headers: { Cookie: empCookie },
    });
    assert.strictEqual(delGigRes.status, 200);

    for (const rel of empUploaded) {
      const full = path.join(__dirname, rel.replace(/^\//, ''));
      if (fs.existsSync(full)) fs.unlinkSync(full);
    }

    // 12. Phase 5 KYC Verification System: requests, admin reject with reason, resubmission, doc/request approval & history
    const nonAdminBlocked = await fetch(`${base}/api/kyc/admin/requests`, { headers: { Cookie: freshCookie } });
    assert.strictEqual(nonAdminBlocked.status, 403);

    const adminOverview5 = await fetch(`${base}/api/admin/overview`, { headers: { Cookie: adminCookie } });
    const adminOverview5Json = await adminOverview5.json();
    assert.strictEqual(adminOverview5.status, 200);
    assert.strictEqual(adminOverview5Json.summary.totalWorkers, 1);
    assert.strictEqual(adminOverview5Json.summary.totalEmployers, 1);
    assert.strictEqual(adminOverview5Json.summary.pendingKycRequests, 2);

    const workerReqListRes = await fetch(`${base}/api/kyc/admin/requests?subjectType=worker`, {
      headers: { Cookie: adminCookie },
    });
    const workerReqList = await workerReqListRes.json();
    assert.strictEqual(workerReqListRes.status, 200);
    assert.strictEqual(workerReqList.requests.length, 1);
    const workerSubId = workerReqList.requests[0].id;

    // Reject without reason fails with 400
    const rejectMissingReason = await fetch(`${base}/api/kyc/admin/requests/${workerSubId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: '' }),
    });
    assert.strictEqual(rejectMissingReason.status, 400);

    // Reject with reason updates submission + worker status
    const rejectOk = await fetch(`${base}/api/kyc/admin/requests/${workerSubId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ reason: 'ID corner cropped' }),
    });
    assert.strictEqual(rejectOk.status, 200);

    const workerKycStatus = await fetch(`${base}/api/kyc/status`, { headers: { Cookie: freshCookie } });
    const workerKycStatusJson = await workerKycStatus.json();
    assert.strictEqual(workerKycStatusJson.submission.status, 'rejected');
    assert.strictEqual(workerKycStatusJson.submission.rejection_reason, 'ID corner cropped');

    // Worker resubmits KYC document
    const resubFd = new FormData();
    resubFd.append('documentName', 'Aadhaar Card Clear');
    resubFd.append('documentNumber', '123456789012');
    resubFd.append('document', new Blob(['%PDF-1.4 clear'], { type: 'application/pdf' }), 'aadhaar-clear.pdf');
    const resubRes = await fetch(`${base}/api/kyc/resubmit`, {
      method: 'POST',
      headers: { Cookie: freshCookie },
      body: resubFd,
    });
    const resubJson = await resubRes.json();
    assert.strictEqual(resubRes.status, 201);
    assert.strictEqual(resubJson.kyc.action, 'resubmitted');

    const kycUploaded = [resubJson.filePath];

    const afterResubStatus = await (await fetch(`${base}/api/kyc/status`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(afterResubStatus.submission.status, 'pending');
    assert.strictEqual(afterResubStatus.submission.resubmission_count, 1);

    // Admin approves worker KYC request
    const approveWorkerReq = await fetch(`${base}/api/kyc/admin/requests/${workerSubId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ notes: 'Verified Aadhaar' }),
    });
    assert.strictEqual(approveWorkerReq.status, 200);

    // Admin approves employer document directly (auto-approves submission & sets employer verified)
    const empReqList = await (
      await fetch(`${base}/api/kyc/admin/requests?subjectType=employer`, { headers: { Cookie: adminCookie } })
    ).json();
    const empDocId = empReqList.requests[0].documents[0].id;
    const approveEmpDoc = await fetch(`${base}/api/kyc/admin/documents/${empDocId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ action: 'approve' }),
    });
    const approveEmpDocJson = await approveEmpDoc.json();
    assert.strictEqual(approveEmpDoc.status, 200);
    assert.strictEqual(approveEmpDocJson.submissionStatus, 'approved');

    const kycHistoryRes = await fetch(`${base}/api/kyc/admin/history`, { headers: { Cookie: adminCookie } });
    const kycHistoryJson = await kycHistoryRes.json();
    assert.strictEqual(kycHistoryRes.status, 200);
    assert.ok(kycHistoryJson.logs.length >= 5);

    const adminOverviewAfter = await (await fetch(`${base}/api/admin/overview`, { headers: { Cookie: adminCookie } })).json();
    assert.strictEqual(adminOverviewAfter.summary.pendingKycRequests, 0);
    assert.strictEqual(adminOverviewAfter.summary.approvedKycRequests, 2);

    for (const rel of kycUploaded) {
      const full = path.join(__dirname, rel.replace(/^\//, ''));
      if (fs.existsSync(full)) fs.unlinkSync(full);
    }

    // 13. Phase 6 Gig Search & Job Matching: search/filters, skill+availability match, apply/withdraw/reapply, shortlist & accept
    await fetch(`${base}/api/worker/skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ skillName: 'Industrial Wiring', proficiencyLevel: 'expert', yearsExperience: 5 }),
    });
    await fetch(`${base}/api/worker/availability`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ isAvailable: true, preferredShift: 'flexible', daysAvailable: 'Mon-Sat' }),
    });

    const gigARes = await fetch(`${base}/api/employer/gigs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        categoryId: 2,
        title: 'Bengaluru Electrical Panel Maintenance',
        description: 'Maintain industrial distribution panels.',
        locationCity: 'Bengaluru',
        locationArea: 'Whitefield',
        baseWage: 950,
        wageType: 'daily',
        workersNeeded: 2,
        requirements: 'Industrial Wiring',
      }),
    });
    const gigA = (await gigARes.json()).gig;

    const gigBRes = await fetch(`${base}/api/employer/gigs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        categoryId: 1,
        title: 'Pune Parcel Runner',
        description: 'Local parcel dispatch.',
        locationCity: 'Pune',
        baseWage: 500,
        wageType: 'daily',
        workersNeeded: 1,
        requirements: 'Two-Wheeler',
      }),
    });
    const gigB = (await gigBRes.json()).gig;

    const searchRes = await fetch(`${base}/api/gigs?q=Panel&categoryId=2&minWage=800&location=Bengaluru`);
    const searchJson = await searchRes.json();
    assert.strictEqual(searchRes.status, 200);
    assert.strictEqual(searchJson.gigs.length, 1);
    assert.strictEqual(searchJson.gigs[0].id, gigA.id);

    const gigDetailRes = await fetch(`${base}/api/gigs/${gigA.id}`);
    assert.strictEqual(gigDetailRes.status, 200);

    const matchesRes = await fetch(`${base}/api/gigs/matches`, { headers: { Cookie: freshCookie } });
    const matchesJson = await matchesRes.json();
    assert.strictEqual(matchesRes.status, 200);
    assert.strictEqual(matchesJson.matches[0].id, gigA.id);
    assert.strictEqual(matchesJson.matches[0].match_score, 100);
    assert.ok(matchesJson.matches[0].match_score > matchesJson.matches[1].match_score);

    const applyRes = await fetch(`${base}/api/gigs/${gigA.id}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ coverNote: '5 years industrial wiring', expectedWage: 1000 }),
    });
    const applyJson = await applyRes.json();
    assert.strictEqual(applyRes.status, 201);
    const appId = applyJson.application.id;

    // Duplicate active application rejected
    const dupApply = await fetch(`${base}/api/gigs/${gigA.id}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ coverNote: 'Retry' }),
    });
    assert.strictEqual(dupApply.status, 409);

    // Withdraw and re-apply
    const withdrawRes = await fetch(`${base}/api/gigs/applications/${appId}/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(withdrawRes.status, 200);

    const reapplyRes = await fetch(`${base}/api/gigs/${gigA.id}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ coverNote: 'Re-applying for shift', expectedWage: 950 }),
    });
    assert.strictEqual(reapplyRes.status, 201);

    const workerOverview6 = await (await fetch(`${base}/api/worker/overview`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(workerOverview6.summary.activeApplications, 1);

    // Employer matches, shortlists, views applicants & accepts application
    const empMatchedRes = await fetch(`${base}/api/gigs/employer/${gigA.id}/matched-workers`, {
      headers: { Cookie: empCookie },
    });
    const empMatchedJson = await empMatchedRes.json();
    assert.strictEqual(empMatchedRes.status, 200);
    assert.strictEqual(empMatchedJson.matchedWorkers[0].match_score, 100);

    const shortlistRes = await fetch(`${base}/api/gigs/employer/${gigA.id}/shortlist`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ workerId: empMatchedJson.matchedWorkers[0].id, notes: 'Top match' }),
    });
    assert.strictEqual(shortlistRes.status, 201);

    const empAppsRes = await fetch(`${base}/api/gigs/employer/applicants?gigId=${gigA.id}`, {
      headers: { Cookie: empCookie },
    });
    const empAppsJson = await empAppsRes.json();
    assert.strictEqual(empAppsRes.status, 200);
    assert.strictEqual(empAppsJson.applicants.length, 1);
    assert.strictEqual(empAppsJson.applicants[0].status, 'shortlisted');
    assert.strictEqual(empAppsJson.applicants[0].is_shortlisted, true);

    const acceptRes = await fetch(`${base}/api/gigs/employer/applications/${appId}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ decision: 'accept', note: 'Welcome to the shift' }),
    });
    const acceptJson = await acceptRes.json();
    assert.strictEqual(acceptRes.status, 200);
    assert.strictEqual(acceptJson.status, 'accepted');

    assert.ok(gigB.id > 0);

    // 14. Phase 7 Wage Negotiation System (Base 700 -> Worker request 850 -> Counteroffer 780 -> Worker rejects -> Employer revised offer 800 -> Worker accepts 800)
    const gigCRes = await fetch(`${base}/api/employer/gigs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        categoryId: 2,
        title: 'Night Shift Packaging Lead',
        description: 'Manage evening sorting shift.',
        locationCity: 'Mumbai',
        baseWage: 700,
        wageType: 'daily',
        workersNeeded: 1,
      }),
    });
    const gigC = (await gigCRes.json()).gig;

    const startNegRes = await fetch(`${base}/api/negotiations/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ gigId: gigC.id, requestedAmount: 850, message: 'Night shift transport included' }),
    });
    const startNegJson = await startNegRes.json();
    assert.strictEqual(startNegRes.status, 201);
    assert.strictEqual(startNegJson.negotiation.base_wage, 700);
    assert.strictEqual(startNegJson.negotiation.current_offer, 850);
    assert.strictEqual(startNegJson.offers.length, 2);
    const negId = startNegJson.negotiation.id;

    // Admin cannot access negotiation
    const adminNegBlocked = await fetch(`${base}/api/negotiations/${negId}`, { headers: { Cookie: adminCookie } });
    assert.strictEqual(adminNegBlocked.status, 403);

    // Worker cannot self-accept their own request
    const selfAcceptBlocked = await fetch(`${base}/api/negotiations/${negId}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(selfAcceptBlocked.status, 400);

    // Employer sends counteroffer 780
    const counter1Res = await fetch(`${base}/api/negotiations/${negId}/offer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ amount: 780, offerType: 'counteroffer', message: 'Can offer 780' }),
    });
    const counter1Json = await counter1Res.json();
    assert.strictEqual(counter1Res.status, 201);
    assert.strictEqual(counter1Json.negotiation.current_offer, 780);
    assert.strictEqual(counter1Json.negotiation.status, 'countered');

    // Worker rejects 780
    const rejectNegRes = await fetch(`${base}/api/negotiations/${negId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ reason: 'Need at least 800' }),
    });
    const rejectNegJson = await rejectNegRes.json();
    assert.strictEqual(rejectNegRes.status, 200);
    assert.strictEqual(rejectNegJson.negotiation.status, 'rejected');

    // Employer makes revised offer 800
    const revisedRes = await fetch(`${base}/api/negotiations/${negId}/offer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ amount: 800, offerType: 'revised', message: 'Revised final offer 800' }),
    });
    const revisedJson = await revisedRes.json();
    assert.strictEqual(revisedRes.status, 201);
    assert.strictEqual(revisedJson.negotiation.current_offer, 800);
    assert.strictEqual(revisedJson.negotiation.status, 'countered');

    // Worker accepts 800 -> locks gig_agreements at 800
    const acceptNegRes = await fetch(`${base}/api/negotiations/${negId}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({}),
    });
    const acceptNegJson = await acceptNegRes.json();
    assert.strictEqual(acceptNegRes.status, 200);
    assert.strictEqual(acceptNegJson.negotiation.status, 'accepted');
    assert.strictEqual(acceptNegJson.negotiation.agreed_wage, 800);
    assert.strictEqual(acceptNegJson.agreement.final_wage, 800);

    const listNegsJson = await (await fetch(`${base}/api/negotiations`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(listNegsJson.agreements.length, 1);
    assert.strictEqual(listNegsJson.agreements[0].final_wage, 800);

    // 15. Phase 8 Real-Time Chatting System: contacts, conversations, text/attachments, polling, read receipts, block/unblock, report & admin moderation
    const contactsRes = await fetch(`${base}/api/chat/contacts`, { headers: { Cookie: freshCookie } });
    const contactsJson = await contactsRes.json();
    assert.strictEqual(contactsRes.status, 200);
    assert.strictEqual(contactsJson.contacts.length, 1);
    assert.strictEqual(contactsJson.contacts[0].is_online, true);

    const openConvRes = await fetch(`${base}/api/chat/conversations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ workerId: empMatchedJson.matchedWorkers[0].id, gigId: gigC.id }),
    });
    const openConvJson = await openConvRes.json();
    assert.strictEqual(openConvRes.status, 201);
    const convId = openConvJson.conversationId;

    const empSendRes = await fetch(`${base}/api/chat/conversations/${convId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ body: 'Please arrive at Gate 4 by 8 PM.' }),
    });
    const empSendJson = await empSendRes.json();
    assert.strictEqual(empSendRes.status, 201);
    const firstMsgId = empSendJson.message.id;

    // Worker sees unread count = 1, fetches messages via polling, and marks read
    const workerConvsJson = await (await fetch(`${base}/api/chat/conversations`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(workerConvsJson.totalUnread, 1);
    assert.strictEqual(workerConvsJson.conversations[0].unread_count, 1);

    const pollMsgsJson = await (
      await fetch(`${base}/api/chat/conversations/${convId}/messages?afterId=0`, { headers: { Cookie: freshCookie } })
    ).json();
    assert.strictEqual(pollMsgsJson.messages.length, 1);

    const markReadRes = await fetch(`${base}/api/chat/conversations/${convId}/read`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(markReadRes.status, 200);

    const empChecksRead = await (
      await fetch(`${base}/api/chat/conversations/${convId}/messages?afterId=0`, { headers: { Cookie: empCookie } })
    ).json();
    assert.strictEqual(empChecksRead.messages[0].receipt_status, 'read');

    // Worker sends attachment message
    const chatUploaded = [];
    const chatFd = new FormData();
    chatFd.append('body', 'Here is my shift checklist.');
    chatFd.append('attachment', new Blob(['Checklist text'], { type: 'text/plain' }), 'checklist.txt');
    const attMsgRes = await fetch(`${base}/api/chat/conversations/${convId}/messages`, {
      method: 'POST',
      headers: { Cookie: freshCookie },
      body: chatFd,
    });
    const attMsgJson = await attMsgRes.json();
    assert.strictEqual(attMsgRes.status, 201);
    assert.strictEqual(attMsgJson.message.attachments.length, 1);
    chatUploaded.push(attMsgJson.message.attachments[0].file_path);

    // Block & unblock user
    const workerUserId = fakeDb.tables.workers[0].user_id;
    const blockRes = await fetch(`${base}/api/chat/users/${workerUserId}/block`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ reason: 'Spam test' }),
    });
    assert.strictEqual(blockRes.status, 201);

    const blockedSendRes = await fetch(`${base}/api/chat/conversations/${convId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ body: 'Blocked attempt' }),
    });
    assert.strictEqual(blockedSendRes.status, 403);

    const unblockRes = await fetch(`${base}/api/chat/users/${workerUserId}/block`, {
      method: 'DELETE',
      headers: { Cookie: empCookie },
    });
    assert.strictEqual(unblockRes.status, 200);

    // Report message & Admin moderation + chat stats
    const reportRes = await fetch(`${base}/api/chat/messages/${attMsgJson.message.id}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ reason: 'Off-topic content' }),
    });
    const reportJson = await reportRes.json();
    assert.strictEqual(reportRes.status, 201);

    const chatStatsRes = await (await fetch(`${base}/api/chat/admin/stats`, { headers: { Cookie: adminCookie } })).json();
    assert.strictEqual(chatStatsRes.stats.totalConversations, 1);
    assert.strictEqual(chatStatsRes.stats.totalMessages, 2);
    assert.strictEqual(chatStatsRes.stats.openReports, 1);

    const resolveRepRes = await fetch(`${base}/api/chat/admin/reports/${reportJson.reportId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'action_taken', deleteMessage: true, adminNotes: 'Removed' }),
    });
    assert.strictEqual(resolveRepRes.status, 200);

    const afterModMsgs = await (
      await fetch(`${base}/api/chat/conversations/${convId}/messages?afterId=${firstMsgId}`, {
        headers: { Cookie: empCookie },
      })
    ).json();
    assert.strictEqual(afterModMsgs.messages[0].body, '[Message removed by moderation]');

    for (const rel of chatUploaded) {
      const full = path.join(__dirname, rel.replace(/^\//, ''));
      if (fs.existsSync(full)) fs.unlinkSync(full);
    }

    // 16. Phase 9 Payment & Escrow Management: initiate from agreement (800), commission split (80 / 720), lock, verify shift, release & ledgers
    const workerPayInitDenied = await fetch(`${base}/api/payments/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ agreementId: acceptNegJson.agreement.id }),
    });
    assert.strictEqual(workerPayInitDenied.status, 403);

    const initPayRes = await fetch(`${base}/api/payments/initiate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ agreementId: acceptNegJson.agreement.id }),
    });
    const initPayJson = await initPayRes.json();
    assert.strictEqual(initPayRes.status, 201);
    assert.strictEqual(initPayJson.payment.gross_amount, 800);
    assert.strictEqual(initPayJson.payment.commission_amount, 80);
    assert.strictEqual(initPayJson.payment.net_worker_amount, 720);
    assert.strictEqual(initPayJson.payment.status, 'initiated');
    const paymentId = initPayJson.payment.id;

    // Cannot release before lock & shift verification
    const earlyRelease = await fetch(`${base}/api/payments/${paymentId}/release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(earlyRelease.status, 400);

    // Lock in escrow
    const lockPayRes = await fetch(`${base}/api/payments/${paymentId}/lock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(lockPayRes.status, 200);
    assert.strictEqual((await lockPayRes.json()).status, 'locked');

    const empOverview9 = await (await fetch(`${base}/api/employer/overview`, { headers: { Cookie: empCookie } })).json();
    assert.strictEqual(empOverview9.summary.escrowHeld, 800);

    const workerEarnPending = await (await fetch(`${base}/api/worker/earnings`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(workerEarnPending.summary.pendingPayouts, 720);

    // Verify shift completion
    const verifyShiftRes = await fetch(`${base}/api/payments/${paymentId}/verify-completion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(verifyShiftRes.status, 200);
    assert.strictEqual((await verifyShiftRes.json()).status, 'release_pending');

    // Release payout
    const releaseRes = await fetch(`${base}/api/payments/${paymentId}/release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    const releaseJson = await releaseRes.json();
    assert.strictEqual(releaseRes.status, 200);
    assert.strictEqual(releaseJson.status, 'released');
    assert.strictEqual(releaseJson.netWorkerAmount, 720);
    assert.strictEqual(releaseJson.commissionAmount, 80);

    // Duplicate release rejected
    const dupRelease = await fetch(`${base}/api/payments/${paymentId}/release`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(dupRelease.status, 400);

    const workerPayHist = await (await fetch(`${base}/api/payments/worker/history`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(workerPayHist.summary.totalEarnings, 720);
    assert.strictEqual(workerPayHist.summary.pendingPayouts, 0);
    assert.strictEqual(workerPayHist.summary.completedPayouts, 1);
    assert.strictEqual(workerPayHist.transactions.length, 2);

    const empPayHist = await (await fetch(`${base}/api/payments/employer/history`, { headers: { Cookie: empCookie } })).json();
    assert.strictEqual(empPayHist.summary.totalReleased, 800);
    assert.strictEqual(empPayHist.summary.escrowLocked, 0);
    assert.strictEqual(empPayHist.escrowTransactions.length, 4);

    const workerOverview9 = await (await fetch(`${base}/api/worker/overview`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(workerOverview9.summary.totalEarnings, 720);
    assert.strictEqual(workerOverview9.summary.completedGigs, 1);

    // 17. Phase 10 Dynamic QR Attendance System: generate QR, shift eligibility, punch-in, prevent reuse, expiry, revoke, punch-out & history
    const workerQrDenied = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ gigId: gigA.id, actionType: 'punch_in' }),
    });
    assert.strictEqual(workerQrDenied.status, 403);

    // Hiring Gate: unhired gig B cannot generate QR until at least one worker is hired
    const qrGigBRes = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: gigB.id, actionType: 'punch_in' }),
    });
    const qrGigBJson = await qrGigBRes.json();
    assert.strictEqual(qrGigBRes.status, 400);
    assert.ok(qrGigBJson.error.toLowerCase().includes('hire a worker'));

    // Employer generates dynamic punch-in QR for hired gig A
    const genPinRes = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: gigA.id, actionType: 'punch_in', ttlMinutes: 15 }),
    });
    const genPinJson = await genPinRes.json();
    assert.strictEqual(genPinRes.status, 201);
    assert.strictEqual(genPinJson.qrToken.action_type, 'punch_in');
    assert.ok(genPinJson.qrToken.token_code.startsWith(`WBQR-${gigA.id}-`));
    assert.ok(genPinJson.qrToken.qr_payload.includes('token='));

    // External phone camera / non-app scanner source is rejected with 403
    const extScanDenied = await fetch(`${base}/api/attendance/punch-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({
        token: genPinJson.qrToken.qr_payload,
        gigId: gigA.id,
        scanSource: 'external_phone_camera',
      }),
    });
    assert.strictEqual(extScanDenied.status, 403);

    // Worker scans QR URI payload to punch in
    const punchInRes = await fetch(`${base}/api/attendance/punch-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ token: genPinJson.qrToken.qr_payload, gigId: gigA.id, notes: 'On site Gate 1' }),
    });
    const punchInJson = await punchInRes.json();
    assert.strictEqual(punchInRes.status, 201);
    assert.strictEqual(punchInJson.attendance.status, 'checked_in');

    // Single-use enforcement: reusing the same punch-in token must fail with 409
    const reusePinRes = await fetch(`${base}/api/attendance/punch-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ token: genPinJson.qrToken.token_code }),
    });
    assert.strictEqual(reusePinRes.status, 409);

    // Duplicate punch-in blocked even with a fresh token while already checked in
    const genPinDupRes = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: gigA.id, actionType: 'punch_in', ttlMinutes: 10 }),
    });
    const genPinDupJson = await genPinDupRes.json();
    const dupCheckInRes = await fetch(`${base}/api/attendance/punch-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ token: genPinDupJson.qrToken.token_code }),
    });
    assert.strictEqual(dupCheckInRes.status, 409);

    // Expiry enforcement: 1-second TTL token expires before scan
    const genExpOutRes = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: gigA.id, actionType: 'punch_out', ttlSeconds: 1 }),
    });
    const genExpOutJson = await genExpOutRes.json();
    assert.strictEqual(genExpOutRes.status, 201);
    await new Promise((r) => setTimeout(r, 1150));

    const expiredOutRes = await fetch(`${base}/api/attendance/punch-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ token: genExpOutJson.qrToken.token_code }),
    });
    assert.strictEqual(expiredOutRes.status, 400);

    // Revocation enforcement
    const genRevOutRes = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: gigA.id, actionType: 'punch_out', ttlMinutes: 10 }),
    });
    const genRevOutJson = await genRevOutRes.json();
    const revokeRes = await fetch(`${base}/api/attendance/qr/${genRevOutJson.qrToken.id}/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(revokeRes.status, 200);

    const revokedScanRes = await fetch(`${base}/api/attendance/punch-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ token: genRevOutJson.qrToken.token_code }),
    });
    assert.strictEqual(revokedScanRes.status, 400);

    // Valid punch-out QR completes shift and computes duration
    const genValidOutRes = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: gigA.id, actionType: 'punch_out', ttlMinutes: 15 }),
    });
    const genValidOutJson = await genValidOutRes.json();
    assert.strictEqual(genValidOutRes.status, 201);

    const punchOutRes = await fetch(`${base}/api/attendance/punch-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ token: genValidOutJson.qrToken.token_code, notes: 'Shift completed cleanly' }),
    });
    const punchOutJson = await punchOutRes.json();
    assert.strictEqual(punchOutRes.status, 200);
    assert.strictEqual(punchOutJson.attendance.status, 'checked_out');
    assert.ok(punchOutJson.attendance.actual_minutes >= 1);

    // Verify attendance & shift history for Worker and Employer
    const workerAttHist = await (
      await fetch(`${base}/api/attendance/worker/history`, { headers: { Cookie: freshCookie } })
    ).json();
    assert.strictEqual(workerAttHist.summary.completedShifts, 1);
    assert.strictEqual(workerAttHist.summary.activeShifts, 0);
    assert.ok(workerAttHist.summary.totalMinutesWorked >= 1);
    assert.strictEqual(workerAttHist.history.length, 1);
    assert.strictEqual(workerAttHist.history[0].shift_status, 'completed');
    assert.ok(workerAttHist.logs.some((l) => l.event_type === 'invalid_attempt'));
    assert.ok(workerAttHist.logs.some((l) => l.event_type === 'punch_out'));

    const empAttRecs = await (
      await fetch(`${base}/api/attendance/employer/records`, { headers: { Cookie: empCookie } })
    ).json();
    assert.strictEqual(empAttRecs.summary.completedShifts, 1);
    assert.strictEqual(empAttRecs.summary.checkedInNow, 0);
    assert.strictEqual(empAttRecs.records[0].status, 'checked_out');
    assert.ok(empAttRecs.tokens.some((t) => t.token_status === 'used'));
    assert.ok(empAttRecs.tokens.some((t) => t.token_status === 'revoked'));
    assert.ok(empAttRecs.tokens.some((t) => t.token_status === 'expired'));

    // 18. Phase 11 Shift Monitoring and Worker Payout: active shift timer/tracking, completion confirmation, overtime calc, eligibility & payout records
    const genShift2In = await (
      await fetch(`${base}/api/attendance/qr/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: empCookie },
        body: JSON.stringify({ gigId: gigA.id, actionType: 'punch_in', ttlMinutes: 15 }),
      })
    ).json();
    const punchIn2Json = await (
      await fetch(`${base}/api/attendance/punch-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
        body: JSON.stringify({ token: genShift2In.qrToken.token_code, notes: 'Overtime shift start' }),
      })
    ).json();
    assert.ok(punchIn2Json.shiftId > 0);
    const activeShiftId = punchIn2Json.shiftId;

    const workerShiftsActive = await (await fetch(`${base}/api/shifts/worker`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(workerShiftsActive.summary.activeShifts, 1);
    const activeShiftRow = workerShiftsActive.shifts.find((s) => s.id === activeShiftId);
    assert.strictEqual(activeShiftRow.status, 'active');
    assert.strictEqual(activeShiftRow.attendance_state, 'on_shift');
    assert.ok(activeShiftRow.punch_in_at);

    // Cannot confirm or release payout while shift is still active
    const earlyConfirm = await fetch(`${base}/api/shifts/${activeShiftId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(earlyConfirm.status, 400);

    const earlyShiftRelease = await fetch(`${base}/api/shifts/${activeShiftId}/release-payout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(earlyShiftRelease.status, 400);

    // Punch out Shift #2 -> auto-completes shift & awaits employer confirmation
    const genShift2Out = await (
      await fetch(`${base}/api/attendance/qr/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: empCookie },
        body: JSON.stringify({ gigId: gigA.id, actionType: 'punch_out', ttlMinutes: 15 }),
      })
    ).json();
    const punchOut2Res = await fetch(`${base}/api/attendance/punch-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ token: genShift2Out.qrToken.token_code }),
    });
    assert.strictEqual(punchOut2Res.status, 200);

    // RBAC guard: worker cannot confirm their own shift
    const workerConfirmDenied = await fetch(`${base}/api/shifts/${activeShiftId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({ workedHours: 10 }),
    });
    assert.strictEqual(workerConfirmDenied.status, 403);

    // Employer confirms completed shift with 10h worked (8h std + 2h overtime on ₹950 daily wage -> 118.75/h * 1.5 * 2 = ₹356.25 OT -> ₹1306.25 gross, ₹130.63 comm, ₹1175.62 net)
    const confirmRes = await fetch(`${base}/api/shifts/${activeShiftId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ workedHours: 10, notes: 'Verified 2 hours overtime unloading' }),
    });
    const confirmJson = await confirmRes.json();
    assert.strictEqual(confirmRes.status, 200);
    assert.strictEqual(confirmJson.shift.status, 'confirmed');
    assert.strictEqual(confirmJson.shift.overtime_hours, 2);
    assert.strictEqual(confirmJson.shiftPayment.regular_pay, 950);
    assert.strictEqual(confirmJson.shiftPayment.overtime_pay, 356.25);
    assert.strictEqual(confirmJson.shiftPayment.gross_wage, 1306.25);
    assert.strictEqual(confirmJson.shiftPayment.commission_amount, 130.63);
    assert.strictEqual(confirmJson.shiftPayment.net_payout, 1175.62);
    assert.strictEqual(confirmJson.shiftPayment.release_eligible, 1);

    // Release shift payout -> creates immutable payout record
    const shiftReleaseRes = await fetch(`${base}/api/shifts/${activeShiftId}/release-payout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    const shiftReleaseJson = await shiftReleaseRes.json();
    assert.strictEqual(shiftReleaseRes.status, 200);
    assert.strictEqual(shiftReleaseJson.payoutRecord.net_amount, 1175.62);
    assert.strictEqual(shiftReleaseJson.payoutRecord.overtime_amount, 356.25);
    assert.strictEqual(shiftReleaseJson.payoutRecord.status, 'paid');

    // Duplicate payout release rejected
    const dupShiftRelease = await fetch(`${base}/api/shifts/${activeShiftId}/release-payout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(dupShiftRelease.status, 400);

    const workerShiftsFinal = await (await fetch(`${base}/api/shifts/worker`, { headers: { Cookie: freshCookie } })).json();
    assert.strictEqual(workerShiftsFinal.summary.activeShifts, 0);
    assert.strictEqual(workerShiftsFinal.summary.totalPaidAmount, 1175.62);
    assert.strictEqual(workerShiftsFinal.summary.totalOvertimeHours, 2);
    assert.strictEqual(workerShiftsFinal.payoutRecords.length, 1);

    const empShiftsFinal = await (await fetch(`${base}/api/shifts/employer`, { headers: { Cookie: empCookie } })).json();
    assert.strictEqual(empShiftsFinal.summary.totalPaidAmount, 1175.62);
    assert.strictEqual(empShiftsFinal.payoutRecords.length, 1);

    // 19. Phase 12 Operations Admin Dashboard: overview metrics, worker/employer management, gig moderation, financials, disputes, analytics, settings & audit logs
    const workerAdminDenied = await fetch(`${base}/api/admin/financials`, { headers: { Cookie: freshCookie } });
    assert.strictEqual(workerAdminDenied.status, 403);

    const adminOverview12 = await (await fetch(`${base}/api/admin/overview`, { headers: { Cookie: adminCookie } })).json();
    assert.strictEqual(adminOverview12.ok, true);
    assert.ok(adminOverview12.summary.totalWorkers >= 1);
    assert.ok(adminOverview12.summary.activeWorkers >= 1);
    assert.ok(adminOverview12.summary.totalEmployers >= 1);
    assert.ok(adminOverview12.summary.commissionFees > 0);
    assert.ok(adminOverview12.summary.activeGigs >= 1);

    // Worker management: list, edit, verify documents
    const admWorkersJson = await (await fetch(`${base}/api/admin/workers`, { headers: { Cookie: adminCookie } })).json();
    assert.ok(admWorkersJson.workers.length >= 1);
    const managedWorkerId = admWorkersJson.workers[0].id;

    const editWorkerRes = await fetch(`${base}/api/admin/workers/${managedWorkerId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ fullName: 'Ravi K. Verma (Admin Checked)', city: 'Mysuru', primarySkill: 'Industrial Wiring' }),
    });
    assert.strictEqual(editWorkerRes.status, 200);

    const verifyDocsAdminRes = await fetch(`${base}/api/admin/workers/${managedWorkerId}/verify-documents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ notes: 'Verified in person' }),
    });
    assert.strictEqual(verifyDocsAdminRes.status, 200);

    // Employer management: list & verify business
    const admEmpsJson = await (await fetch(`${base}/api/admin/employers`, { headers: { Cookie: adminCookie } })).json();
    assert.ok(admEmpsJson.employers.length >= 1);
    const managedEmpId = admEmpsJson.employers[0].id;

    const verifyEmpAdminRes = await fetch(`${base}/api/admin/employers/${managedEmpId}/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'verified', notes: 'Business verified by Ops Admin' }),
    });
    assert.strictEqual(verifyEmpAdminRes.status, 200);

    // Gig management: list, reject, approve, remove inappropriate listing
    const admGigsJson = await (await fetch(`${base}/api/admin/gigs`, { headers: { Cookie: adminCookie } })).json();
    assert.ok(admGigsJson.gigs.some((g) => g.id === gigB.id));

    const rejectGigRes = await fetch(`${base}/api/admin/gigs/${gigB.id}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ action: 'reject', reason: 'Unclear shift pay' }),
    });
    assert.strictEqual((await rejectGigRes.json()).status, 'rejected');

    const approveGigRes = await fetch(`${base}/api/admin/gigs/${gigB.id}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ action: 'approve' }),
    });
    assert.strictEqual((await approveGigRes.json()).status, 'open');

    const removeGigRes = await fetch(`${base}/api/admin/gigs/${gigB.id}/moderate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ action: 'remove', reason: 'Duplicate listing' }),
    });
    assert.strictEqual((await removeGigRes.json()).status, 'removed');
    assert.strictEqual((await fetch(`${base}/api/gigs/${gigB.id}`)).status, 404);

    // Financial management
    const admFinJson = await (await fetch(`${base}/api/admin/financials`, { headers: { Cookie: adminCookie } })).json();
    assert.strictEqual(admFinJson.ok, true);
    assert.strictEqual(admFinJson.summary.totalCommissions, 80);
    assert.strictEqual(admFinJson.summary.totalShiftPayouts, 1175.62);
    assert.ok(admFinJson.payments.length >= 1);
    assert.ok(admFinJson.escrowTransactions.length >= 1);
    assert.ok(admFinJson.payoutRecords.length >= 1);

    // Dispute resolution: worker files dispute -> admin resolves
    const openDispRes = await fetch(`${base}/api/admin/disputes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: freshCookie },
      body: JSON.stringify({
        category: 'wage_dispute',
        subject: 'Parking reimbursement missing',
        description: 'Need ₹50 toll/parking reimbursement verified for shift.',
        gigId: gigA.id,
      }),
    });
    const openDispJson = await openDispRes.json();
    assert.strictEqual(openDispRes.status, 201);
    const disputeId = openDispJson.dispute.id;

    const listDispJson = await (await fetch(`${base}/api/admin/disputes?status=open`, { headers: { Cookie: adminCookie } })).json();
    assert.strictEqual(listDispJson.disputes.length, 1);

    const resolveDispRes = await fetch(`${base}/api/admin/disputes/${disputeId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'resolved', resolutionNotes: 'Credited adjustment offline & closed ticket' }),
    });
    assert.strictEqual(resolveDispRes.status, 200);

    // Analytics & Admin Settings
    const anaJson = await (await fetch(`${base}/api/admin/analytics`, { headers: { Cookie: adminCookie } })).json();
    assert.ok(anaJson.analytics.totalApplications >= 1);
    assert.ok(anaJson.analytics.totalShifts >= 2);
    assert.strictEqual(anaJson.analytics.resolvedDisputes, 1);

    const getSettingsJson = await (await fetch(`${base}/api/admin/settings`, { headers: { Cookie: adminCookie } })).json();
    assert.strictEqual(getSettingsJson.settings.length, 4);

    const badSettingsRes = await fetch(`${base}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ commissionRatePercent: 75 }),
    });
    assert.strictEqual(badSettingsRes.status, 400);

    const saveSettingsRes = await fetch(`${base}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ commissionRatePercent: 12, overtimeMultiplier: 1.75 }),
    });
    assert.strictEqual(saveSettingsRes.status, 200);

    // Suspend worker -> blocks session & login, then reactivate
    const suspendWorkerRes = await fetch(`${base}/api/admin/workers/${managedWorkerId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'suspended' }),
    });
    assert.strictEqual(suspendWorkerRes.status, 200);
    assert.strictEqual((await fetch(`${base}/api/auth/me`, { headers: { Cookie: freshCookie } })).status, 401);

    const reactivateWorkerRes = await fetch(`${base}/api/admin/workers/${managedWorkerId}/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'active' }),
    });
    assert.strictEqual(reactivateWorkerRes.status, 200);

    // Audit logs recorded all admin operations
    const auditLogsJson = await (await fetch(`${base}/api/admin/audit-logs`, { headers: { Cookie: adminCookie } })).json();
    assert.ok(auditLogsJson.logs.some((l) => l.action_type === 'worker_updated'));
    assert.ok(auditLogsJson.logs.some((l) => l.action_type === 'employer_verified'));
    assert.ok(auditLogsJson.logs.some((l) => l.action_type === 'gig_remove'));
    assert.ok(auditLogsJson.logs.some((l) => l.action_type === 'dispute_resolved'));
    assert.ok(auditLogsJson.logs.some((l) => l.action_type === 'admin_settings_updated'));

    // Re-login after reactivation and verify clean logout
    const reLoginRes = await fetch(`${base}/api/auth/login/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@example.com', password: 'resetpass789' }),
    });
    assert.strictEqual(reLoginRes.status, 200);
    const activeWorkerCookie = extractCookie(reLoginRes);

    const logoutRes = await fetch(`${base}/api/auth/logout`, {
      method: 'POST',
      headers: { Cookie: activeWorkerCookie },
    });
    assert.strictEqual(logoutRes.status, 200);
    assert.strictEqual((await fetch(`${base}/api/auth/me`, { headers: { Cookie: activeWorkerCookie } })).status, 401);

    // 20. Phase 13 Security Hardening & Health Check
    const healthRes13 = await fetch(`${base}/api/health`);
    const healthJson13 = await healthRes13.json();
    assert.strictEqual(healthRes13.status, 200);
    assert.strictEqual(healthJson13.ok, true);
    assert.strictEqual(healthJson13.phase, 13);
    assert.strictEqual(healthRes13.headers.get('x-content-type-options'), 'nosniff');
    assert.strictEqual(healthRes13.headers.get('x-frame-options'), 'DENY');
    assert.strictEqual(healthRes13.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.strictEqual(healthRes13.headers.get('x-powered-by'), null);

    // Login security: wrong password & invalid Bearer token
    const badPwLogin = await fetch(`${base}/api/auth/login/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@example.com', password: 'wrongpassword' }),
    });
    assert.strictEqual(badPwLogin.status, 401);

    const tamperedBearer = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: 'Bearer invalid_token_12345' },
    });
    assert.strictEqual(tamperedBearer.status, 401);

    // 21. Phases 14-18 Integration: Max-3-Skills Cap, 30-60s Skill Video + Keyword Extraction, Work Vlogs,
    //     4 Core Categories / Work Modes / Instant Hyperlocal Requests, Employer Management Visibility, and Razorpay Escrow + QR Auto-Release
    const loginW18 = await fetch(`${base}/api/auth/login/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ravi@example.com', password: 'resetpass789' }),
    });
    const w18Cookie = extractCookie(loginW18);

    // Ensure clean skill count (1 skill already added in Phase 6 -> add 2 more to hit max 3, 4th blocked)
    const sk2 = await fetch(`${base}/api/worker/skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ skillName: 'Bridal Makeup', proficiencyLevel: 'expert', yearsExperience: 2 }),
    });
    assert.strictEqual(sk2.status, 201);

    const sk3 = await fetch(`${base}/api/worker/skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ skillName: 'Bike Delivery', proficiencyLevel: 'intermediate', yearsExperience: 1 }),
    });
    assert.strictEqual(sk3.status, 201);

    const sk4Blocked = await fetch(`${base}/api/worker/skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ skillName: 'Fourth Skill Blocked', proficiencyLevel: 'beginner', yearsExperience: 1 }),
    });
    assert.strictEqual(sk4Blocked.status, 400);

    // 30s-60s Skill Video validation (<30s rejected, 35s accepted & keywords extracted)
    const shortVidFd = new FormData();
    shortVidFd.append('title', 'Makeup Demo');
    shortVidFd.append('durationSeconds', '20');
    shortVidFd.append('video', new Blob([Buffer.from('fake-mp4-data')], { type: 'video/mp4' }), 'short.mp4');
    const shortVidRes = await fetch(`${base}/api/worker/skill-video`, {
      method: 'POST',
      headers: { Cookie: w18Cookie },
      body: shortVidFd,
    });
    assert.strictEqual(shortVidRes.status, 400);

    const okVidFd = new FormData();
    okVidFd.append('title', 'Bridal Makeup & Hair Styling Demo');
    okVidFd.append('description', 'Showcasing clean salon brushes and quick bridal makeup look');
    okVidFd.append('durationSeconds', '35');
    okVidFd.append('coreCategory', 'semi_skilled');
    okVidFd.append('video', new Blob([Buffer.from('fake-mp4-data-35s')], { type: 'video/mp4' }), 'makeup-demo.mp4');
    const okVidRes = await fetch(`${base}/api/worker/skill-video`, {
      method: 'POST',
      headers: { Cookie: w18Cookie },
      body: okVidFd,
    });
    const okVidJson = await okVidRes.json();
    assert.strictEqual(okVidRes.status, 201);
    assert.ok(okVidJson.extractedKeywords.includes('makeup'));
    assert.strictEqual(okVidJson.skillsCount, 3);
    assert.strictEqual(okVidJson.skillsLimit, 3);
    if (okVidJson.video?.video_path) {
      const f = path.join(__dirname, okVidJson.video.video_path.replace(/^\//, ''));
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }

    // Work Vlog / Experience Post / Status Feed
    const vlogRes = await fetch(`${base}/api/vlogs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({
        postType: 'experience',
        title: 'Completed Evening Cafe Shift',
        content: 'Helped at counter and kitchen prep, smooth QR payout!',
        skillTag: 'Barista',
        city: 'Bengaluru',
      }),
    });
    const vlogJson = await vlogRes.json();
    assert.strictEqual(vlogRes.status, 201);

    const likeVlogRes = await fetch(`${base}/api/vlogs/${vlogJson.vlog.id}/like`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({}),
    });
    const likeVlogJson = await likeVlogRes.json();
    assert.strictEqual(likeVlogRes.status, 200);
    assert.strictEqual(likeVlogJson.likesCount, 1);

    // Phase 16: Core Categories, Online/Physical, Duration Tags & Instant Hyperlocal Request
    const onlineGigRes = await fetch(`${base}/api/employer/gigs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        coreCategory: 'online_freelancing',
        workMode: 'online',
        durationTag: 'weekly',
        engagementType: 'part_time',
        title: 'Remote Canva Social Media Posts',
        description: 'Design 10 social posts from home.',
        baseWage: 2000,
        wageType: 'weekly',
        requirements: 'Canva Design',
      }),
    });
    const onlineGigJson = await onlineGigRes.json();
    assert.strictEqual(onlineGigRes.status, 201);
    assert.strictEqual(onlineGigJson.gig.work_mode, 'online');
    assert.strictEqual(onlineGigJson.gig.core_category, 'online_freelancing');

    const instantGigRes = await fetch(`${base}/api/employer/gigs/instant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        title: 'Urgent Cafe Bike Delivery Rider',
        locationCity: 'Bengaluru',
        baseWage: 180,
        wageType: 'hourly',
        urgencyMinutes: 25,
        isReplacement: true,
      }),
    });
    const instantGigJson = await instantGigRes.json();
    assert.strictEqual(instantGigRes.status, 201);
    assert.strictEqual(instantGigJson.gig.is_instant, 1);

    const filterInstantRes = await fetch(`${base}/api/gigs?isInstant=1&workMode=physical`);
    const filterInstantJson = await filterInstantRes.json();
    assert.strictEqual(filterInstantRes.status, 200);
    assert.ok(filterInstantJson.gigs.some((g) => g.id === instantGigJson.gig.id));

    const filterOnlineRes = await fetch(`${base}/api/gigs?workMode=online&coreCategory=online_freelancing`);
    const filterOnlineJson = await filterOnlineRes.json();
    assert.strictEqual(filterOnlineRes.status, 200);
    assert.ok(filterOnlineJson.gigs.some((g) => g.id === onlineGigJson.gig.id));

    // Phase 17: Employer Management Detailed Visibility (Name, Business, QR & Escrow History)
    const admEmpList = await (await fetch(`${base}/api/admin/employers`, { headers: { Cookie: adminCookie } })).json();
    assert.ok(admEmpList.employers[0].employer_full_name);
    assert.ok(admEmpList.employers[0].business_name);
    assert.ok(admEmpList.employers[0].active_gigs_count >= 1);

    const admEmpDetail = await (
      await fetch(`${base}/api/admin/employers/${admEmpList.employers[0].id}/details`, {
        headers: { Cookie: adminCookie },
      })
    ).json();
    assert.strictEqual(admEmpDetail.ok, true);
    assert.ok(Array.isArray(admEmpDetail.gigs));
    assert.ok(Array.isArray(admEmpDetail.payments));

    // Phase 18: Worker Payout Method Setup + Razorpay Pre-Pay Escrow -> QR Punch-In -> QR Punch-Out Auto-Release to Worker Wallet -> Withdraw
    const saveUpiRes = await fetch(`${base}/api/worker/payout-method`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ methodType: 'upi', upiId: 'ravi@okaxis' }),
    });
    const saveUpiJson = await saveUpiRes.json();
    assert.strictEqual(saveUpiRes.status, 200);
    assert.strictEqual(saveUpiJson.payoutMethod.payout_status, 'ready');

    // Accept worker on instant gig so they are eligible for QR scan
    const applyInstantRes = await fetch(`${base}/api/gigs/${instantGigJson.gig.id}/apply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ expectedWage: 200 }),
    });
    const applyInstantJson = await applyInstantRes.json();
    assert.strictEqual(applyInstantRes.status, 201);

    await fetch(`${base}/api/gigs/employer/applications/${applyInstantJson.application.id}/decision`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ decision: 'accept' }),
    });

    const createOrderRes = await fetch(`${base}/api/payments/razorpay/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: instantGigJson.gig.id, grossAmount: 200 }),
    });
    const createOrderJson = await createOrderRes.json();
    assert.strictEqual(createOrderRes.status, 201);
    assert.ok(createOrderJson.order.id.startsWith('order_wb_'));

    const verifyEscrowRes = await fetch(`${base}/api/payments/razorpay/verify-escrow`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        paymentId: createOrderJson.payment.id,
        razorpayOrderId: createOrderJson.order.id,
        simulateSandboxCheckout: true,
        autoGenerateQr: true,
      }),
    });
    const verifyEscrowJson = await verifyEscrowRes.json();
    assert.strictEqual(verifyEscrowRes.status, 200);
    assert.strictEqual(verifyEscrowJson.status, 'locked');
    assert.ok(verifyEscrowJson.qrToken.token_code);

    // Worker scans Pre-Paid Punch-In QR
    const rzpPinRes = await fetch(`${base}/api/attendance/punch-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ token: verifyEscrowJson.qrToken.token_code, gigId: instantGigJson.gig.id }),
    });
    assert.strictEqual(rzpPinRes.status, 201);

    // Employer generates Punch-Out QR, worker scans -> Escrow automatically releases payout to Worker Wallet
    const genRzpOutRes = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: instantGigJson.gig.id, actionType: 'punch_out', ttlMinutes: 15, requireEscrow: true }),
    });
    const genRzpOutJson = await genRzpOutRes.json();
    assert.strictEqual(genRzpOutRes.status, 201);

    const rzpPoutRes = await fetch(`${base}/api/attendance/punch-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ token: genRzpOutJson.qrToken.token_code, gigId: instantGigJson.gig.id }),
    });
    const rzpPoutJson = await rzpPoutRes.json();
    assert.strictEqual(rzpPoutRes.status, 200);
    assert.strictEqual(rzpPoutJson.escrowReleased.released, true);
    assert.ok(rzpPoutJson.escrowReleased.netWorkerAmount > 0);
    assert.ok(rzpPoutJson.escrowReleased.walletBalance >= rzpPoutJson.escrowReleased.netWorkerAmount);

    // Worker withdraws released wallet balance to UPI
    const walletBeforeWithdraw = await (await fetch(`${base}/api/payments/worker/wallet`, { headers: { Cookie: w18Cookie } })).json();
    const withdrawAmt = Math.min(100, Number(walletBeforeWithdraw.wallet.available_balance));
    const walletWithdrawRes = await fetch(`${base}/api/payments/worker/withdraw`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ amount: withdrawAmt }),
    });
    const walletWithdrawJson = await walletWithdrawRes.json();
    assert.strictEqual(walletWithdrawRes.status, 201);
    assert.strictEqual(walletWithdrawJson.withdrawal.status, 'completed');

    // Two-Way After-Work Star Rating + Return Rating (Worker <-> Employer)
    const rateEmpRes = await fetch(`${base}/api/ratings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({
        gigId: instantGigJson.gig.id,
        starRating: 5,
        returnRating: 5,
        wouldReturn: true,
        reviewText: 'Smooth escrow and fast QR verification!',
      }),
    });
    const rateEmpJson = await rateEmpRes.json();
    assert.strictEqual(rateEmpRes.status, 201);
    assert.strictEqual(rateEmpJson.targetSummary.avgStarRating, 5);
    assert.strictEqual(rateEmpJson.targetSummary.returnPercent, 100);

    const rateWorkerRes = await fetch(`${base}/api/ratings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        gigId: instantGigJson.gig.id,
        starRating: 4,
        returnRating: 5,
        wouldReturn: true,
        reviewText: 'Punctual delivery rider!',
      }),
    });
    assert.strictEqual(rateWorkerRes.status, 201);

    const workerRatingsMy = await (await fetch(`${base}/api/ratings/my`, { headers: { Cookie: w18Cookie } })).json();
    assert.strictEqual(workerRatingsMy.receivedSummary.avgStarRating, 4);
    assert.strictEqual(workerRatingsMy.receivedSummary.returnPercent, 100);

    // Worker Name + Phone OTP Login & Strict Max 3 OTP Attempts per Phone Number
    const otpUserReg = await fetch(`${base}/api/auth/register/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Meera Devi',
        email: 'meera@example.com',
        phone: '+91 9111222333',
        primarySkill: 'Bridal Makeup',
        city: 'Pune',
        password: 'password123',
        termsAccepted: true,
      }),
    });
    const otpUserRegJson = await otpUserReg.json();
    assert.strictEqual(otpUserReg.status, 201);

    // Verify with valid OTP to activate Meera
    await fetch(`${base}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9111222333', otp: otpUserRegJson.devOtp, purpose: 'register' }),
    });

    // Missing terms blocks Name+Phone OTP login
    const noTermsOtpLogin = await fetch(`${base}/api/auth/login/worker-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Meera Devi', phone: '9111222333', termsAccepted: false }),
    });
    assert.strictEqual(noTermsOtpLogin.status, 400);

    // Valid Name+Phone OTP login issues OTP
    const phoneOtpSend = await fetch(`${base}/api/auth/login/worker-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Meera Devi', phone: '9111222333', termsAccepted: true }),
    });
    assert.strictEqual(phoneOtpSend.status, 200);

    // Try 3 wrong OTPs on phone 9111222333 -> 3rd attempt locks phone (429), resend/4th attempt also blocked (429)
    const try1 = await fetch(`${base}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9111222333', otp: '111111', purpose: 'login' }),
    });
    assert.strictEqual(try1.status, 400);
    const try2 = await fetch(`${base}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9111222333', otp: '222222', purpose: 'login' }),
    });
    assert.strictEqual(try2.status, 400);
    const try3 = await fetch(`${base}/api/auth/otp/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '9111222333', otp: '333333', purpose: 'login' }),
    });
    assert.strictEqual(try3.status, 429);

    const resendBlocked = await fetch(`${base}/api/auth/login/worker-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Meera Devi', phone: '+91 9111222333', termsAccepted: true }),
    });
    assert.strictEqual(resendBlocked.status, 429);

    // Phase 19-22 Integration Tests: Direct Hire, Unique Per-Worker QR Isolation, Aadhaar AI Auto-Verify + Anti-Fraud, Timer Alarm & Dual Notifications
    // 1. Meera logs in and verifies Aadhaar Card via AI endpoint (valid 12-digit Verhoeff number 234567890127 -> auto-approved)
    const meeraLoginRes = await fetch(`${base}/api/auth/login/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'meera@example.com', password: 'password123', termsAccepted: true }),
    });
    assert.strictEqual(meeraLoginRes.status, 200);
    const meeraCookie = extractCookie(meeraLoginRes);
    const pngSample = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(96, 1)]);
    const aadhFd = new FormData();
    aadhFd.set('fullName', 'Meera Devi');
    aadhFd.set('aadhaarNumber', '234567890127');
    aadhFd.set('phone', '9111222333');
    aadhFd.set('aadhaarCard', new Blob([pngSample], { type: 'image/png' }), 'aadhaar.png');
    const aadhAiRes = await fetch(`${base}/api/worker/aadhaar/ai-verify`, {
      method: 'POST',
      headers: { Cookie: meeraCookie },
      body: aadhFd,
    });
    const aadhAiJson = await aadhAiRes.json();
    assert.strictEqual(aadhAiRes.status, 201);
    assert.strictEqual(aadhAiJson.autoApproved, true);
    assert.strictEqual(aadhAiJson.kycStatus, 'approved');

    // Duplicate phone registration OR duplicate Aadhaar upload by another worker is blocked (409 Fraud Alert)
    const dupPhoneReg = await fetch(`${base}/api/auth/register/worker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Duplicate Account',
        email: 'dupphone@example.com',
        phone: '9111222333',
        password: 'password123',
        termsAccepted: true,
      }),
    });
    assert.strictEqual(dupPhoneReg.status, 409);

    const dupAadhFd = new FormData();
    dupAadhFd.set('fullName', 'Duplicate Aadhaar');
    dupAadhFd.set('aadhaarNumber', '234567890127');
    dupAadhFd.set('phone', '9888777666');
    dupAadhFd.set('aadhaarCard', new Blob([pngSample], { type: 'image/png' }), 'aadhaar.png');
    const dupAadhRes = await fetch(`${base}/api/worker/aadhaar/ai-verify`, {
      method: 'POST',
      headers: { Cookie: w18Cookie },
      body: dupAadhFd,
    });
    assert.strictEqual(dupAadhRes.status, 409);

    // 2. Employer posts a 4-hour gig, directly hires Meera & generates Unique QR ONLY for Meera -> w18Cookie gets 403 scanning Meera's QR
    const directHireGigRes = await fetch(`${base}/api/employer/gigs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        title: '4-Hour Makeup & Hair Assist Shift',
        description: 'Part-time Bridal Studio helper gig with 4-hour countdown timer.',
        locationCity: 'Pune',
        baseWage: 800,
        wageType: 'hourly',
        shiftDurationHours: 4,
        coreCategory: 'semi_skilled',
        workMode: 'physical',
      }),
    });
    assert.strictEqual(directHireGigRes.status, 201);
    const hireGigId = (await directHireGigRes.json()).gig.id;

    const empWorkersList = await (await fetch(`${base}/api/employer/workers`, { headers: { Cookie: empCookie } })).json();
    const meeraProfile = (empWorkersList.workers || []).find((w) => w.full_name === 'Meera Devi');
    assert.ok(meeraProfile, 'Meera should appear in Employer workers directory');

    const directHireRes = await fetch(`${base}/api/employer/hire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: hireGigId, workerId: meeraProfile.id }),
    });
    assert.strictEqual(directHireRes.status, 201);

    const uniqueQrRes = await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: hireGigId, workerId: meeraProfile.id, actionType: 'punch_in', ttlMinutes: 30 }),
    });
    const uniqueQrJson = await uniqueQrRes.json();
    assert.strictEqual(uniqueQrRes.status, 201, `qr/generate failed: ${JSON.stringify(uniqueQrJson)}`);
    assert.strictEqual(uniqueQrJson.qrToken.target_worker_id, meeraProfile.id);

    // Another worker (w18Cookie) trying to use Meera's unique QR is blocked with 403
    const wrongWorkerScan = await fetch(`${base}/api/attendance/punch-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: w18Cookie },
      body: JSON.stringify({ token: uniqueQrJson.qrToken.token_code, gigId: hireGigId, scanSource: 'in_app_scanner' }),
    });
    assert.strictEqual(wrongWorkerScan.status, 403);

    // Meera scans her own unique QR via In-App Scanner -> punch-in & live countdown started -> simulate time complete alarm -> Punch-Out -> Thank-you + Rating notifications for both
    const meeraPinRes = await fetch(`${base}/api/attendance/punch-in`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: meeraCookie },
      body: JSON.stringify({ token: uniqueQrJson.qrToken.qr_payload, gigId: hireGigId, scanSource: 'in_app_scanner' }),
    });
    const meeraPinJson = await meeraPinRes.json();
    assert.strictEqual(meeraPinRes.status, 201);
    assert.ok(meeraPinJson.plannedEndAt, 'Punch-in should set plannedEndAt countdown');

    const simTimerRes = await fetch(`${base}/api/attendance/shifts/${meeraPinJson.shiftId}/complete-timer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: meeraCookie },
      body: JSON.stringify({}),
    });
    assert.strictEqual(simTimerRes.status, 200);

    const meeraNotifsBeforeOut = await (await fetch(`${base}/api/notifications`, { headers: { Cookie: meeraCookie } })).json();
    assert.ok(meeraNotifsBeforeOut.notifications.some((n) => n.notif_type === 'shift_time_complete'), 'Worker should get shift_time_complete notification');

    const empNotifsBeforeOut = await (await fetch(`${base}/api/notifications`, { headers: { Cookie: empCookie } })).json();
    assert.ok(empNotifsBeforeOut.notifications.some((n) => n.notif_type === 'shift_time_complete'), 'Employer should get shift_time_complete notification');

    const uniquePoutQr = await (await fetch(`${base}/api/attendance/qr/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({ gigId: hireGigId, workerId: meeraProfile.id, actionType: 'punch_out', ttlMinutes: 30 }),
    })).json();
    const meeraPoutRes = await fetch(`${base}/api/attendance/punch-out`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: meeraCookie },
      body: JSON.stringify({ token: uniquePoutQr.qrToken.token_code, gigId: hireGigId, scanSource: 'in_app_scanner' }),
    });
    const meeraPoutJson = await meeraPoutRes.json();
    assert.strictEqual(meeraPoutRes.status, 200);
    assert.strictEqual(meeraPoutJson.promptRatings, true);

    const meeraNotifsAfterOut = await (await fetch(`${base}/api/notifications`, { headers: { Cookie: meeraCookie } })).json();
    assert.ok(meeraNotifsAfterOut.notifications.some((n) => n.notif_type === 'work_completed_rating'));
    const empNotifsAfterOut = await (await fetch(`${base}/api/notifications`, { headers: { Cookie: empCookie } })).json();
    assert.ok(empNotifsAfterOut.notifications.some((n) => n.notif_type === 'work_completed_rating'));

    // Multi-tab session isolation: Worker, Employer & Admin role-specific cookies coexist in one browser jar without overwriting each other
    const empTokVal = empCookie.split('=')[1];
    const admTokVal = adminCookie.split('=')[1];
    const wrkTokVal = meeraCookie.split('=')[1];
    const sharedBrowserJar = `wb_session=${admTokVal}; wb_admin_session=${admTokVal}; wb_employer_session=${empTokVal}; wb_worker_session=${wrkTokVal}`;

    const empTabCall = await fetch(`${base}/api/employer/overview`, {
      headers: { Cookie: sharedBrowserJar, 'X-WorkBridge-Role': 'employer' },
    });
    assert.strictEqual(empTabCall.status, 200);

    const admTabCall = await fetch(`${base}/api/admin/overview`, {
      headers: { Cookie: sharedBrowserJar, 'X-WorkBridge-Role': 'admin' },
    });
    assert.strictEqual(admTabCall.status, 200);

    const wrkTabCall = await fetch(`${base}/api/auth/me`, {
      headers: { Cookie: sharedBrowserJar, 'X-WorkBridge-Role': 'worker' },
    });
    assert.strictEqual((await wrkTabCall.json()).user.role, 'worker');

    // Quick-Hire without pre-existing gigId (auto-creates quick gig + hires worker in 1 request)
    const quickHireRes = await fetch(`${base}/api/employer/hire`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        gigId: 'quick_new',
        workerId: meeraProfile.id,
        quickTitle: '1-Click Quick Hire Gig',
        quickWage: 950,
        quickHours: 3,
      }),
    });
    const quickHireJson = await quickHireRes.json();
    assert.strictEqual(quickHireRes.status, 201);
    assert.strictEqual(quickHireJson.hiredWorker.gigTitle, '1-Click Quick Hire Gig');

    // Review dropdown & rating submission now include hired workers right away (no dead empty select)
    const empMyRatings = await (await fetch(`${base}/api/ratings/my`, { headers: { Cookie: empCookie } })).json();
    assert.ok(empMyRatings.pendingToRate.some((p) => Number(p.gig_id) === Number(quickHireJson.hiredWorker.gigId)));
    const rateHiredRes = await fetch(`${base}/api/ratings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: empCookie },
      body: JSON.stringify({
        gigId: quickHireJson.hiredWorker.gigId,
        workerId: meeraProfile.id,
        starRating: 5,
        returnRating: 5,
        wouldReturn: true,
        reviewText: 'good service',
      }),
    });
    assert.strictEqual(rateHiredRes.status, 201);
  } finally {
    srv.close();
  }
});

test('Phase 13 Frontend HTML, Script Assets, Dashboard Tabs, and Responsive CSS verification', () => {
  const frontendDir = path.join(__dirname, '..', 'frontend');
  const htmlFiles = fs.readdirSync(frontendDir).filter((f) => f.endsWith('.html'));
  assert.strictEqual(htmlFiles.length, 12);

  for (const file of htmlFiles) {
    const html = fs.readFileSync(path.join(frontendDir, file), 'utf8');
    assert.ok(html.includes('<!DOCTYPE html>'), `${file} missing DOCTYPE`);
    assert.ok(html.includes('name="viewport"'), `${file} missing responsive viewport meta tag`);

    const assetMatches = [...html.matchAll(/(?:src|href)="(\/[^"?#]+\.(?:js|css))"/g)];
    for (const match of assetMatches) {
      const assetPath = path.join(frontendDir, match[1].slice(1));
      assert.ok(fs.existsSync(assetPath), `Missing static asset ${match[1]} referenced by ${file}`);
    }

    if (file.endsWith('-dashboard.html')) {
      const tabTargets = [...html.matchAll(/data-tab-target="([^"]+)"/g)].map((m) => m[1]);
      const tabPanels = new Set([...html.matchAll(/data-tab-panel="([^"]+)"/g)].map((m) => m[1]));
      assert.ok(tabTargets.length >= 5, `${file} should have dashboard tabs`);
      for (const target of tabTargets) {
        assert.ok(tabPanels.has(target), `${file} tab target "${target}" is missing a matching data-tab-panel`);
      }
    }
  }

  const css = fs.readFileSync(path.join(frontendDir, 'style.css'), 'utf8');
  assert.ok(css.includes('@media (max-width: 900px)'), 'Missing tablet/mobile breakpoint in style.css');
  assert.ok(css.includes('@media (max-width: 600px)'), 'Missing phone breakpoint in style.css');
  assert.ok(css.includes('.dash-nav'), 'Missing responsive .dash-nav rules in style.css');
  assert.ok(css.includes('.table-wrap'), 'Missing responsive .table-wrap rules in style.css');
  assert.ok(css.includes('.chat-layout'), 'Missing responsive .chat-layout rules in style.css');
  assert.ok(css.includes('.quick-tiles-grid'), 'Missing Phase 14 quick-tiles-grid styles');
  assert.ok(css.includes('.escrow-stepper'), 'Missing Phase 18 escrow-stepper styles');

  const workerHtml = fs.readFileSync(path.join(frontendDir, 'worker-dashboard.html'), 'utf8');
  assert.ok(workerHtml.includes('data-skill-slot-meter'), 'Worker dashboard missing Max-3-Skills meter');
  assert.ok(workerHtml.includes('data-skill-video-form'), 'Worker dashboard missing 30s-60s skill video form');
  assert.ok(workerHtml.includes('data-vlog-root'), 'Worker dashboard missing Work Vlog feed');
  assert.ok(workerHtml.includes('data-payout-method-form'), 'Worker dashboard missing payout method form');
  assert.ok(workerHtml.includes('data-worker-chatbot-inline'), 'Worker dashboard missing featured chatbot');
  assert.ok(workerHtml.includes('data-submit-rating-form'), 'Worker dashboard missing Star/Return rating form');
  assert.ok(workerHtml.includes('data-user-bio-preview'), 'Worker dashboard missing visible bio & My Profile card');
  assert.ok(!workerHtml.includes('data-worker-qr-preview'), 'Worker should ONLY have Scanner + Barcode input, NOT QR display');
  assert.ok(workerHtml.includes('data-worker-punch-btn="punch_in"'), 'Worker missing Punch-In scanner button');

  const employerHtml = fs.readFileSync(path.join(frontendDir, 'employer-dashboard.html'), 'utf8');
  assert.ok(employerHtml.includes('data-razorpay-escrow-form'), 'Employer dashboard missing Razorpay escrow form');
  assert.ok(employerHtml.includes('data-rzp-modal'), 'Employer dashboard missing Razorpay checkout modal');
  assert.ok(employerHtml.includes('data-emp-chatbot-inline'), 'Employer dashboard missing Employer Saathi chatbot');
  assert.ok(employerHtml.includes('data-emp-submit-rating-form'), 'Employer dashboard missing Star/Return rating form');
  assert.ok(employerHtml.includes('data-emp-quick-qr="punch_in"'), 'Employer dashboard missing simple 2-button QR generator');

  const adminHtml = fs.readFileSync(path.join(frontendDir, 'admin-dashboard.html'), 'utf8');
  assert.ok(adminHtml.includes('data-admin-overview-employers'), 'Admin overview missing live employers card view');
  assert.ok(adminHtml.includes('data-admin-employers-cards'), 'Admin employer management missing rich cards view');
  assert.ok(adminHtml.includes('data-ux-mode-btn'), 'Admin dashboard missing Simple/Detailed UX mode pills');
});

test('Phase 13 Database Schema Integrity & Backup Configuration verification', () => {
  const backup = require('./backup');
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  const createdTables = new Set([...sql.matchAll(/CREATE TABLE IF NOT EXISTS\s+([a-z0-9_]+)/gi)].map((m) => m[1]));
  assert.strictEqual(createdTables.size, 59);
  for (const newTable of [
    'worker_skill_videos',
    'work_vlogs',
    'work_vlog_likes',
    'worker_payout_methods',
    'worker_wallets',
    'wallet_withdrawals',
    'work_ratings',
    'notifications',
  ]) {
    assert.ok(createdTables.has(newTable), `Missing Phase 15-18 table ${newTable}`);
  }

  const fkRefs = [...sql.matchAll(/REFERENCES\s+([a-z0-9_]+)\s*\(/gi)].map((m) => m[1]);
  assert.ok(fkRefs.length > 40);
  for (const refTable of fkRefs) {
    assert.ok(createdTables.has(refTable), `Foreign key references unknown table ${refTable}`);
  }

  const cfg = backup.getBackupConfig({ BACKUP_DIR: 'backups', BACKUP_RETENTION_DAYS: '7', DB_NAME: 'workbridge' });
  assert.strictEqual(cfg.retentionDays, 7);
  assert.strictEqual(cfg.database, 'workbridge');
  const dumpArgs = backup.buildMysqldumpArgs(cfg, path.join(cfg.backupDir, 'sample.sql'), 'secret').args;
  assert.ok(dumpArgs.includes('--single-transaction'));
  assert.ok(dumpArgs.includes('--routines'));
  assert.ok(dumpArgs.includes('workbridge'));

  const tmpDir = path.join(__dirname, `tmp-backup-test-${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });
  try {
    const oldFile = path.join(tmpDir, 'workbridge-backup-old.sql');
    const freshFile = path.join(tmpDir, 'workbridge-backup-fresh.sql');
    fs.writeFileSync(oldFile, '-- old dump');
    fs.writeFileSync(freshFile, '-- fresh dump');
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);
    fs.utimesSync(oldFile, tenDaysAgo, tenDaysAgo);

    const pruned = backup.pruneOldBackups(tmpDir, 7);
    assert.deepStrictEqual(pruned, ['workbridge-backup-old.sql']);
    assert.strictEqual(fs.existsSync(oldFile), false);
    assert.strictEqual(fs.existsSync(freshFile), true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
