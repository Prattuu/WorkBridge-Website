let adminWorkersCache = [];
let adminEmployersCache = [];
let adminAnalyticsCache = null;

document.addEventListener('DOMContentLoaded', () => {
  window.WorkBridge.initDashboard('admin', async (user) => {
    const nameEl = document.querySelector('[data-user-display-name]');
    const emailEl = document.querySelector('[data-user-email]');
    const levelEl = document.querySelector('[data-admin-level]');

    if (nameEl) nameEl.textContent = user.profile?.full_name || user.email;
    if (emailEl) emailEl.textContent = user.email;
    if (levelEl && user.profile?.admin_level) {
      levelEl.textContent = `Level: ${user.profile.admin_level}`;
    }

    await refreshAdminDashboard(user);
    bindAdminActions(user);
  });
});

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function refreshAdminDashboard(user) {
  const subjectFilter = document.querySelector('[data-kyc-filter-subject]')?.value || '';
  const statusFilter = document.querySelector('[data-kyc-filter-status]')?.value || '';
  const chatReportFilter = document.querySelector('[data-chat-report-filter]')?.value || '';
  const params = new URLSearchParams();
  if (subjectFilter) params.set('subjectType', subjectFilter);
  if (statusFilter) params.set('status', statusFilter);

  const [
    overview,
    reqRes,
    histRes,
    chatStatsRes,
    chatRepsRes,
    workersRes,
    employersRes,
    gigsRes,
    finRes,
    disputesRes,
    analyticsRes,
    settingsRes,
    auditRes,
  ] = await Promise.all([
    window.WorkBridge.apiFetch('/api/admin/overview'),
    window.WorkBridge.apiFetch(`/api/kyc/admin/requests${params.toString() ? `?${params.toString()}` : ''}`),
    window.WorkBridge.apiFetch('/api/kyc/admin/history'),
    window.WorkBridge.apiFetch('/api/chat/admin/stats'),
    window.WorkBridge.apiFetch(`/api/chat/admin/reports${chatReportFilter ? `?status=${chatReportFilter}` : ''}`),
    window.WorkBridge.apiFetch('/api/admin/workers'),
    window.WorkBridge.apiFetch('/api/admin/employers'),
    window.WorkBridge.apiFetch('/api/admin/gigs'),
    window.WorkBridge.apiFetch('/api/admin/financials'),
    window.WorkBridge.apiFetch('/api/admin/disputes'),
    window.WorkBridge.apiFetch('/api/admin/analytics'),
    window.WorkBridge.apiFetch('/api/admin/settings'),
    window.WorkBridge.apiFetch('/api/admin/audit-logs'),
  ]);

  const s = overview.summary || {};
  const setText = (sel, val) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = val;
  };
  setText('[data-stat-workers]', s.totalWorkers || 0);
  setText('[data-stat-active-workers]', s.activeWorkers || 0);
  setText('[data-stat-employers]', s.totalEmployers || 0);
  setText('[data-stat-escrow]', `₹${s.totalEscrowHeld || 0}`);
  setText('[data-stat-commissions]', `₹${s.commissionFees || 0}`);
  setText('[data-stat-active-gigs]', s.activeGigs || 0);
  setText('[data-stat-completed-gigs]', s.completedGigs || 0);
  setText('[data-stat-kyc]', s.pendingKycRequests || 0);

  const summaryEl = document.querySelector('[data-admin-summary]');
  if (summaryEl) {
    summaryEl.textContent = `Welcome ${user?.profile?.full_name || 'Admin'}! Approved KYC: ${s.approvedKycRequests || 0} · Rejected KYC: ${s.rejectedKycRequests || 0} · Open Disputes: ${s.openDisputes || 0} · Open Chat Reports: ${s.openChatReports || 0}.`;
  }

  adminWorkersCache = workersRes?.workers || [];
  adminEmployersCache = employersRes?.employers || [];
  adminAnalyticsCache = { overview: s, analytics: analyticsRes?.analytics || {}, financials: finRes?.summary || {} };

  renderAdminWorkers(adminWorkersCache);
  renderAdminEmployers(adminEmployersCache);
  renderAdminOverviewEmployers(overview?.employersPreview || adminEmployersCache.slice(0, 6));
  renderKycRequests(reqRes.requests || []);
  renderKycHistory(histRes.logs || []);
  renderAdminGigs(gigsRes?.gigs || []);
  renderAdminFinancials(finRes || {});
  renderAdminChatStats(chatStatsRes?.stats || {});
  renderAdminChatReports(chatRepsRes?.reports || []);
  renderAdminDisputes(disputesRes?.disputes || []);
  renderAdminAnalytics(analyticsRes?.analytics || {}, s, finRes?.summary || {});
  renderAdminSettings(settingsRes?.settings || []);
  renderAdminAuditLogs(auditRes?.logs || []);
}

function renderAdminWorkers(workers) {
  const tbody = document.querySelector('[data-admin-workers-body]');
  if (!tbody) return;
  if (!workers.length) {
    tbody.innerHTML = '<tr><td colspan="6">No registered workers yet.</td></tr>';
    return;
  }
  tbody.innerHTML = workers
    .map((w) => {
      const kycChip = w.kyc_status === 'approved' ? 'chip-ok' : w.kyc_status === 'rejected' ? 'chip-danger' : 'chip-pending';
      const accChip = w.account_status === 'active' ? 'chip-ok' : 'chip-danger';
      const nextStatus = w.account_status === 'suspended' ? 'active' : 'suspended';
      return `
        <tr>
          <td><strong>${escapeHtml(w.full_name)}</strong></td>
          <td>${escapeHtml(w.email)}<br><small>${escapeHtml(w.phone || 'N/A')}</small></td>
          <td>${escapeHtml(w.primary_skill || 'General')} · ${escapeHtml(w.profile_city || w.city || 'N/A')}</td>
          <td>
            <span class="status-chip ${kycChip}">${escapeHtml(w.kyc_status)}</span>
            ${w.ai_kyc_confidence ? `<br><small>🤖 AI: ${escapeHtml(w.ai_kyc_confidence)}%</small>` : ''}
            ${w.aadhaar_last4 ? `<br><small>Aadhaar: XXXX-${escapeHtml(w.aadhaar_last4)}</small>` : ''}
          </td>
          <td><span class="status-chip ${accChip}">${escapeHtml(w.account_status)}</span></td>
          <td>
            <div class="card-actions">
              <button class="btn btn-outline btn-sm" type="button" data-adm-edit-worker="${w.id}">Edit</button>
              <button class="btn btn-worker btn-sm" type="button" data-adm-verify-worker="${w.id}">Verify Docs</button>
              <button class="btn btn-outline btn-sm" type="button" data-adm-worker-status="${w.id}" data-next-status="${nextStatus}">${nextStatus === 'suspended' ? 'Suspend' : 'Activate'}</button>
            </div>
          </td>
        </tr>`;
    })
    .join('');
}

function buildEmployerCardHtml(e, compact = false) {
  const verChip = e.verification_status === 'verified' ? 'chip-ok' : e.verification_status === 'rejected' ? 'chip-danger' : 'chip-pending';
  const accChip = e.account_status === 'active' ? 'chip-ok' : 'chip-danger';
  const nextStatus = e.account_status === 'suspended' ? 'active' : 'suspended';
  const qrStatus = e.qr_status || (Number(e.active_qr_count) > 0 ? 'QR Active' : 'Idle');
  const qrChip = qrStatus === 'QR Active' ? 'chip-ok' : qrStatus === 'Escrow Funded' ? 'chip-pending' : 'chip-muted';

  return `
    <div class="employer-rich-card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
        <div>
          <h4 style="margin:0;">🏢 ${escapeHtml(e.company_name || 'Business')}</h4>
          <small><strong>Owner / Contact:</strong> ${escapeHtml(e.contact_name || 'N/A')} · ${escapeHtml(e.business_type || 'General')}</small>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <span class="status-chip ${verChip}">${escapeHtml(e.verification_status)}</span>
          <span class="status-chip ${accChip}">${escapeHtml(e.account_status)}</span>
        </div>
      </div>

      <div class="employer-meta-grid">
        <div><strong>📞 Contact:</strong> ${escapeHtml(e.phone || 'N/A')}<br><small>${escapeHtml(e.email || '')}</small></div>
        <div><strong>📍 City:</strong> ${escapeHtml(e.profile_city || e.city || 'N/A')}</div>
        <div><strong>📋 Active Gigs:</strong> ${Number(e.active_gigs_count || 0)} (${Number(e.instant_gigs_count || 0)} urgent)</div>
        <div><strong>📷 QR / Workers:</strong> <span class="status-chip ${qrChip}">${escapeHtml(qrStatus)}</span> · ${Number(e.checked_in_workers_count || 0)} on shift</div>
        <div><strong>🔒 Escrow Held:</strong> ₹${Number(e.escrow_locked_amount || 0)}</div>
        <div><strong>💸 Released / Txns:</strong> ₹${Number(e.escrow_released_amount || 0)} (${Number(e.total_payments_count || 0)})</div>
      </div>

      ${
        compact
          ? `<div class="card-actions" style="margin:0;">
              <button class="btn btn-outline btn-sm" type="button" data-adm-inspect-emp="${e.id}">🔍 Inspect Gigs, QR &amp; Escrow</button>
            </div>`
          : `<div class="card-actions" style="margin:0;">
              <button class="btn btn-primary btn-sm" type="button" data-adm-inspect-emp="${e.id}">🔍 Inspect Details</button>
              <button class="btn btn-worker btn-sm" type="button" data-adm-emp-verify="${e.id}" data-verify-action="verified">✅ Verify</button>
              <button class="btn btn-outline btn-sm" type="button" data-adm-emp-verify="${e.id}" data-verify-action="rejected">Reject</button>
              <button class="btn btn-outline btn-sm" type="button" data-adm-emp-status="${e.id}" data-next-status="${nextStatus}">${nextStatus === 'suspended' ? 'Suspend' : 'Activate'}</button>
            </div>`
      }
    </div>`;
}

function renderAdminOverviewEmployers(employers) {
  const box = document.querySelector('[data-admin-overview-employers]');
  if (!box) return;
  if (!employers || !employers.length) {
    box.innerHTML = '<p>No employers registered yet.</p>';
    return;
  }
  box.innerHTML = employers.map((e) => buildEmployerCardHtml(e, true)).join('');
}

function renderAdminEmployers(employers) {
  const search = String(document.querySelector('[data-admin-emp-search]')?.value || '').trim().toLowerCase();
  const verFilter = String(document.querySelector('[data-admin-emp-ver-filter]')?.value || '').trim();

  const filtered = (employers || []).filter((e) => {
    if (verFilter && e.verification_status !== verFilter) return false;
    if (search) {
      const hay = `${e.company_name || ''} ${e.contact_name || ''} ${e.email || ''} ${e.phone || ''} ${e.city || ''} ${e.profile_city || ''}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const cardsEl = document.querySelector('[data-admin-employers-cards]');
  if (cardsEl) {
    cardsEl.innerHTML = filtered.length
      ? filtered.map((e) => buildEmployerCardHtml(e, false)).join('')
      : '<p>No employers match the current search or filter.</p>';
  }

  const tbody = document.querySelector('[data-admin-employers-body]');
  if (!tbody) return;
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="7">No registered employers match.</td></tr>';
    return;
  }
  tbody.innerHTML = filtered
    .map((e) => {
      const verChip = e.verification_status === 'verified' ? 'chip-ok' : e.verification_status === 'rejected' ? 'chip-danger' : 'chip-pending';
      const accChip = e.account_status === 'active' ? 'chip-ok' : 'chip-danger';
      const nextStatus = e.account_status === 'suspended' ? 'active' : 'suspended';
      const qrStatus = e.qr_status || (Number(e.active_qr_count) > 0 ? 'QR Active' : 'Idle');
      return `
        <tr>
          <td><strong>${escapeHtml(e.company_name)}</strong><br><small>Owner: ${escapeHtml(e.contact_name)}</small></td>
          <td>${escapeHtml(e.email)}<br><small>${escapeHtml(e.phone || 'N/A')} · Reg: ${escapeHtml(e.registration_number || 'N/A')}</small></td>
          <td>${Number(e.active_gigs_count || 0)} active gig(s)<br><small>QR: ${escapeHtml(qrStatus)} · ${Number(e.checked_in_workers_count || 0)} checked-in</small></td>
          <td>Held: <strong>₹${Number(e.escrow_locked_amount || 0)}</strong><br><small>Released: ₹${Number(e.escrow_released_amount || 0)}</small></td>
          <td><span class="status-chip ${verChip}">${escapeHtml(e.verification_status)}</span></td>
          <td><span class="status-chip ${accChip}">${escapeHtml(e.account_status)}</span></td>
          <td>
            <div class="card-actions">
              <button class="btn btn-outline btn-sm" type="button" data-adm-inspect-emp="${e.id}">Inspect</button>
              <button class="btn btn-worker btn-sm" type="button" data-adm-emp-verify="${e.id}" data-verify-action="verified">Verify Business</button>
              <button class="btn btn-outline btn-sm" type="button" data-adm-emp-verify="${e.id}" data-verify-action="rejected">Reject</button>
              <button class="btn btn-outline btn-sm" type="button" data-adm-emp-status="${e.id}" data-next-status="${nextStatus}">${nextStatus === 'suspended' ? 'Suspend' : 'Activate'}</button>
            </div>
          </td>
        </tr>`;
    })
    .join('');
}

async function openAdminEmployerDetail(employerId) {
  const card = document.querySelector('[data-admin-employer-detail-card]');
  const titleEl = document.querySelector('[data-admin-emp-detail-title]');
  const bodyEl = document.querySelector('[data-admin-emp-detail-body]');
  if (!card || !bodyEl) return;

  window.WorkBridge.switchTab('employers');
  card.classList.remove('hidden');
  bodyEl.innerHTML = '<p>Loading employer gigs, QR tokens, active workers, and escrow history...</p>';

  try {
    const res = await window.WorkBridge.apiFetch(`/api/admin/employers/${employerId}/details`);
    const e = res.employer;
    if (titleEl) titleEl.textContent = `🏢 ${e.company_name} — ${e.contact_name}`;
    const gigsHtml = (res.gigs || []).length
      ? res.gigs.map((g) => `<li><strong>${escapeHtml(g.title)}</strong> (${escapeHtml(g.status)}) · ₹${escapeHtml(g.base_wage)}/${escapeHtml(g.wage_type)} · ${escapeHtml(g.location_city)}</li>`).join('')
      : '<li>No gigs posted yet.</li>';
    const qrHtml = (res.qrTokens || []).length
      ? res.qrTokens.slice(0, 6).map((q) => `<li><code>${escapeHtml(q.token_code)}</code> (${escapeHtml(q.action_type)}) · ${q.used_at ? 'Used' : q.is_revoked ? 'Revoked' : 'Active'}</li>`).join('')
      : '<li>No QR tokens generated yet.</li>';
    const payHtml = (res.payments || []).length
      ? res.payments.map((p) => `<li><strong>${escapeHtml(p.payment_reference)}</strong> · ${escapeHtml(p.gig_title)} · Worker: ${escapeHtml(p.worker_name)} · ₹${escapeHtml(p.gross_amount)} (${escapeHtml(p.status)})</li>`).join('')
      : '<li>No payment or escrow records yet.</li>';

    bodyEl.innerHTML = `
      <div class="employer-meta-grid">
        <div><strong>Employer Name:</strong> ${escapeHtml(e.contact_name)}</div>
        <div><strong>Business / Cafe:</strong> ${escapeHtml(e.company_name)}</div>
        <div><strong>Email / Phone:</strong> ${escapeHtml(e.email)} · ${escapeHtml(e.phone || 'N/A')}</div>
        <div><strong>Verification:</strong> ${escapeHtml(e.verification_status)} (${escapeHtml(e.account_status)})</div>
      </div>
      <div><h4>Gigs Posted (${(res.gigs || []).length})</h4><ul class="checklist">${gigsHtml}</ul></div>
      <div><h4>QR Scanner Tokens (${(res.qrTokens || []).length})</h4><ul class="checklist">${qrHtml}</ul></div>
      <div><h4>Payment &amp; Escrow History (${(res.payments || []).length})</h4><ul class="checklist">${payHtml}</ul></div>`;
  } catch (err) {
    bodyEl.innerHTML = `<p>${escapeHtml(err.message)}</p>`;
  }
}

function renderAdminGigs(gigs) {
  const tbody = document.querySelector('[data-admin-gigs-body]');
  if (!tbody) return;
  if (!gigs.length) {
    tbody.innerHTML = '<tr><td colspan="6">No gigs posted yet.</td></tr>';
    return;
  }
  tbody.innerHTML = gigs
    .map((g) => {
      const chip = g.status === 'open' || g.status === 'completed' ? 'chip-ok' : g.status === 'rejected' ? 'chip-danger' : 'chip-pending';
      return `
        <tr>
          <td><strong>${escapeHtml(g.title)}</strong></td>
          <td>${escapeHtml(g.company_name)}</td>
          <td>${escapeHtml(g.category_name || 'General')} · ${escapeHtml(g.location_city)}</td>
          <td>₹${escapeHtml(g.base_wage)} / ${escapeHtml(g.wage_type)}</td>
          <td><span class="status-chip ${chip}">${escapeHtml(g.status)}</span></td>
          <td>
            <div class="card-actions">
              <button class="btn btn-worker btn-sm" type="button" data-adm-gig-mod="${g.id}" data-gig-action="approve">Approve</button>
              <button class="btn btn-outline btn-sm" type="button" data-adm-gig-mod="${g.id}" data-gig-action="reject">Reject</button>
              <button class="btn btn-outline btn-sm" type="button" data-adm-gig-mod="${g.id}" data-gig-action="remove">Remove</button>
            </div>
          </td>
        </tr>`;
    })
    .join('');
}

function renderAdminFinancials(finRes) {
  const sum = finRes.summary || {};
  const setText = (sel, val) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = val;
  };
  setText('[data-fin-escrow]', `₹${sum.totalEscrowHeld || 0}`);
  setText('[data-fin-released]', `₹${sum.totalReleased || 0}`);
  setText('[data-fin-commissions]', `₹${sum.totalCommissions || 0}`);
  setText('[data-fin-shift-payouts]', `₹${sum.totalShiftPayouts || 0}`);

  const payBody = document.querySelector('[data-admin-payments-body]');
  if (payBody) {
    const rows = finRes.payments || [];
    payBody.innerHTML = rows.length
      ? rows
          .map(
            (p) => `
          <tr>
            <td>${escapeHtml(p.payment_reference)}</td>
            <td>${escapeHtml(p.gig_title)}</td>
            <td>${escapeHtml(p.company_name)}</td>
            <td>${escapeHtml(p.worker_name)}</td>
            <td>₹${escapeHtml(p.gross_amount)} / <strong>₹${escapeHtml(p.net_worker_amount)}</strong></td>
            <td><span class="status-chip ${p.status === 'released' ? 'chip-ok' : 'chip-pending'}">${escapeHtml(p.status)}</span></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="6">No payment records yet.</td></tr>';
  }

  const escBody = document.querySelector('[data-admin-escrow-body]');
  if (escBody) {
    const rows = finRes.escrowTransactions || [];
    escBody.innerHTML = rows.length
      ? rows
          .map(
            (e) => `
          <tr>
            <td>${escapeHtml(e.payment_reference)}</td>
            <td>${escapeHtml(e.action)}</td>
            <td>₹${escapeHtml(e.amount)}</td>
            <td>${escapeHtml(e.status)}</td>
            <td>${escapeHtml(e.notes || '—')}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="5">No escrow records yet.</td></tr>';
  }

  const commBody = document.querySelector('[data-admin-commissions-body]');
  if (commBody) {
    const rows = finRes.commissions || [];
    commBody.innerHTML = rows.length
      ? rows
          .map(
            (c) => `
          <tr>
            <td>${escapeHtml(c.payment_reference)}</td>
            <td>${escapeHtml(c.gig_title)}</td>
            <td>${escapeHtml(c.rate_percent)}%</td>
            <td><strong>₹${escapeHtml(c.commission_amount)}</strong></td>
            <td>₹${escapeHtml(c.net_worker_amount)}</td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="5">No commission records yet.</td></tr>';
  }

  const poBody = document.querySelector('[data-admin-payouts-body]');
  if (poBody) {
    const shiftRows = (finRes.payoutRecords || []).map((pr) => ({
      ref: pr.payout_reference,
      worker: pr.worker_name,
      gig: pr.gig_title,
      gross: `₹${pr.gross_amount} (OT ₹${pr.overtime_amount || 0})`,
      comm: `₹${pr.commission_amount}`,
      net: `₹${pr.net_amount}`,
      status: pr.status,
    }));
    const escRows = (finRes.workerPayouts || []).map((wp) => ({
      ref: wp.payment_reference,
      worker: wp.worker_name,
      gig: wp.gig_title,
      gross: `₹${wp.gross_amount}`,
      comm: `₹${wp.commission_amount}`,
      net: `₹${wp.net_amount}`,
      status: wp.status,
    }));
    const combined = [...shiftRows, ...escRows];
    poBody.innerHTML = combined.length
      ? combined
          .map(
            (r) => `
          <tr>
            <td>${escapeHtml(r.ref)}</td>
            <td>${escapeHtml(r.worker)}</td>
            <td>${escapeHtml(r.gig)}</td>
            <td>${escapeHtml(r.gross)}</td>
            <td>${escapeHtml(r.comm)}</td>
            <td><strong>${escapeHtml(r.net)}</strong></td>
            <td><span class="status-chip ${r.status === 'paid' ? 'chip-ok' : 'chip-pending'}">${escapeHtml(r.status)}</span></td>
          </tr>`
          )
          .join('')
      : '<tr><td colspan="7">No worker payouts yet.</td></tr>';
  }
}

function renderAdminDisputes(disputes) {
  const list = document.querySelector('[data-admin-disputes-list]');
  if (!list) return;
  if (!disputes.length) {
    list.innerHTML = '<p>No disputes logged on the platform.</p>';
    return;
  }
  list.innerHTML = disputes
    .map((d) => {
      const chip = d.status === 'resolved' ? 'chip-ok' : d.status === 'dismissed' ? 'chip-muted' : d.status === 'investigating' ? 'chip-pending' : 'chip-danger';
      return `
        <div class="card">
          <h4>Dispute #${d.id}: ${escapeHtml(d.subject)} <span class="status-chip ${chip}">${escapeHtml(d.status)}</span></h4>
          <small>Category: ${escapeHtml(d.category.replace('_', ' '))} · Raised by: ${escapeHtml(d.raised_by_email)} (${escapeHtml(d.raised_by_role)}) ${d.gig_title ? `· Gig: ${escapeHtml(d.gig_title)}` : ''}</small>
          <p>${escapeHtml(d.description)}</p>
          ${d.resolution_notes ? `<p><strong>Resolution Notes:</strong> ${escapeHtml(d.resolution_notes)}</p>` : ''}
          <div class="form-row" style="align-items:end;margin-top:8px;">
            <div class="form-group" style="margin-bottom:0;">
              <label for="disp-notes-${d.id}">Resolution Notes</label>
              <input id="disp-notes-${d.id}" type="text" placeholder="Enter resolution decision..." data-disp-notes-input="${d.id}" value="${escapeHtml(d.resolution_notes || '')}">
            </div>
            <div class="card-actions">
              <button class="btn btn-outline btn-sm" type="button" data-disp-resolve="${d.id}" data-disp-status="investigating">Investigate</button>
              <button class="btn btn-worker btn-sm" type="button" data-disp-resolve="${d.id}" data-disp-status="resolved">Resolve</button>
              <button class="btn btn-outline btn-sm" type="button" data-disp-resolve="${d.id}" data-disp-status="dismissed">Dismiss</button>
            </div>
          </div>
        </div>`;
    })
    .join('');
}

function renderAdminAnalytics(analytics, overviewSummary, finSummary) {
  const setText = (sel, val) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = val;
  };
  setText('[data-ana-apps]', `${analytics.totalApplications || 0} / ${analytics.acceptedApplications || 0}`);
  setText('[data-ana-negs]', analytics.totalNegotiations || 0);
  setText('[data-ana-shifts]', `${analytics.totalShifts || 0} / ${analytics.totalOvertimeHours || 0}h`);
  setText('[data-ana-volume]', `₹${analytics.totalPaymentVolume || 0}`);

  const summaryEl = document.querySelector('[data-ana-summary]');
  if (summaryEl) {
    summaryEl.textContent = `Active Workers: ${overviewSummary.activeWorkers || 0} · Verified/Total Employers: ${overviewSummary.totalEmployers || 0} · Completed Shifts: ${analytics.finishedShifts || 0} · Resolved Disputes: ${analytics.resolvedDisputes || 0} / ${analytics.totalDisputes || 0} · Total Commissions: ₹${finSummary.totalCommissions || 0}.`;
  }
}

function renderAdminSettings(settings) {
  const form = document.querySelector('[data-admin-settings-form]');
  if (!form || !settings.length) return;
  const map = new Map(settings.map((s) => [s.setting_key, s.setting_value]));
  if (map.has('commission_rate_percent')) form.commissionRatePercent.value = map.get('commission_rate_percent');
  if (map.has('overtime_multiplier')) form.overtimeMultiplier.value = map.get('overtime_multiplier');
  if (map.has('qr_token_ttl_minutes')) form.qrTokenTtlMinutes.value = map.get('qr_token_ttl_minutes');
  if (map.has('platform_support_email')) form.platformSupportEmail.value = map.get('platform_support_email');
}

function renderAdminAuditLogs(logs) {
  const tbody = document.querySelector('[data-admin-audit-logs-body]');
  if (!tbody) return;
  if (!logs.length) {
    tbody.innerHTML = '<tr><td colspan="5">No audit logs recorded yet.</td></tr>';
    return;
  }
  tbody.innerHTML = logs
    .map(
      (l) => `
      <tr>
        <td><span class="status-chip chip-muted">${escapeHtml(l.action_type)}</span></td>
        <td>${escapeHtml(l.admin_email || l.actor_role)}</td>
        <td>${escapeHtml(l.target_type)}${l.target_id ? ` #${l.target_id}` : ''}</td>
        <td>${escapeHtml(l.details)}</td>
        <td>${escapeHtml(l.created_at ? new Date(l.created_at).toLocaleString() : 'Just now')}</td>
      </tr>`
    )
    .join('');
}

function renderKycRequests(requests) {
  const list = document.querySelector('[data-kyc-requests-list]');
  if (!list) return;
  if (!requests.length) {
    list.innerHTML = '<p>No KYC verification requests match the current filter.</p>';
    return;
  }

  list.innerHTML = requests
    .map((req) => {
      const chip =
        req.status === 'approved' ? 'chip-ok' : req.status === 'rejected' ? 'chip-danger' : 'chip-pending';
      const docsHtml = (req.documents || [])
        .map((d) => {
          const docChip = d.status === 'approved' ? 'chip-ok' : d.status === 'rejected' ? 'chip-danger' : 'chip-pending';
          return `
            <div class="item-row" style="margin-top: 8px;">
              <div>
                <strong>${escapeHtml(d.document_name)}</strong> (${escapeHtml(d.document_type)})
                <small> · ${escapeHtml(d.document_number_masked || 'No number')} · <span class="status-chip ${docChip}">${escapeHtml(d.status)}</span></small>
                ${d.rejection_reason ? `<br><small>Reason: ${escapeHtml(d.rejection_reason)}</small>` : ''}
              </div>
              <div class="card-actions">
                <a class="btn btn-outline btn-sm" href="${escapeHtml(d.file_path)}" target="_blank" rel="noopener">View</a>
                <button class="btn btn-worker btn-sm" type="button" data-doc-approve="${d.id}">Approve Doc</button>
                <button class="btn btn-outline btn-sm" type="button" data-doc-reject="${d.id}">Reject Doc</button>
              </div>
            </div>`;
        })
        .join('');

      return `
        <div class="card" data-submission-card="${req.id}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
            <div>
              <h3>
                ${escapeHtml(req.subject_name || req.email)}
                <span class="status-chip ${chip}">${escapeHtml(req.status)}</span>
                ${req.ai_confidence ? `<span class="status-chip chip-ok">🤖 AI: ${escapeHtml(req.ai_confidence)}%</span>` : ''}
                ${Number(req.fraud_flag) === 1 ? '<span class="status-chip chip-danger">🚨 Fraud Alert</span>' : ''}
              </h3>
              <small>Role: ${escapeHtml(req.subject_type)} · Email: ${escapeHtml(req.email)} · Phone: ${escapeHtml(req.phone || 'N/A')} · City: ${escapeHtml(req.city || 'N/A')} · Resubmissions: ${escapeHtml(req.resubmission_count || 0)}</small>
              ${req.aadhaar_last4 ? `<p style="margin-top:4px;"><small><strong>Aadhaar Card:</strong> XXXX-XXXX-${escapeHtml(req.aadhaar_last4)}</small></p>` : ''}
              ${req.ocr_summary ? `<p style="margin-top:4px;"><small><strong>🤖 AI / OCR Summary:</strong> ${escapeHtml(req.ocr_summary)}</small></p>` : ''}
              ${req.fraud_reason ? `<p style="margin-top:4px;color:#b91c1c;"><small><strong>🚨 Fraud Alert:</strong> ${escapeHtml(req.fraud_reason)}</small></p>` : ''}
              ${req.rejection_reason ? `<p style="margin-top:6px;"><strong>Rejection reason:</strong> ${escapeHtml(req.rejection_reason)}</p>` : ''}
            </div>
            <div class="card-actions">
              <button class="btn btn-worker btn-sm" type="button" data-kyc-approve="${req.id}">Approve Request</button>
            </div>
          </div>

          <div class="form-row" style="align-items:end;">
            <div class="form-group" style="margin-bottom:0;">
              <label for="reject-reason-${req.id}">Rejection Reason (required to reject)</label>
              <input id="reject-reason-${req.id}" type="text" placeholder="e.g. Document blurry or expired" data-reject-input="${req.id}">
            </div>
            <div>
              <button class="btn btn-outline btn-sm" type="button" data-kyc-reject="${req.id}">Reject Request</button>
            </div>
          </div>

          <div>${docsHtml || '<small>No attached documents.</small>'}</div>
        </div>`;
    })
    .join('');
}

function renderKycHistory(logs) {
  const tbody = document.querySelector('[data-admin-kyc-history]');
  if (!tbody) return;
  if (!logs.length) {
    tbody.innerHTML = '<tr><td colspan="5">No verification activity yet.</td></tr>';
    return;
  }

  tbody.innerHTML = logs
    .map((l) => {
      const subject = l.subject_type === 'worker' ? l.worker_name : l.employer_company;
      const chip = l.action === 'approved' ? 'chip-ok' : l.action === 'rejected' ? 'chip-danger' : 'chip-pending';
      return `
        <tr>
          <td>${escapeHtml(subject || l.subject_email)}</td>
          <td>${escapeHtml(l.subject_type)}</td>
          <td><span class="status-chip ${chip}">${escapeHtml(l.action)}</span></td>
          <td>${escapeHtml(l.reason || '—')}</td>
          <td>${escapeHtml(l.created_at ? new Date(l.created_at).toLocaleString() : 'Just now')}</td>
        </tr>`;
    })
    .join('');
}

function renderAdminChatStats(stats) {
  const convEl = document.querySelector('[data-chat-stat-convs]');
  const msgEl = document.querySelector('[data-chat-stat-msgs]');
  const repEl = document.querySelector('[data-chat-stat-reports]');
  if (convEl) convEl.textContent = stats.totalConversations || 0;
  if (msgEl) msgEl.textContent = stats.totalMessages || 0;
  if (repEl) repEl.textContent = stats.openReports || 0;
}

function renderAdminChatReports(reports) {
  const list = document.querySelector('[data-admin-chat-reports-list]');
  if (!list) return;
  if (!reports.length) {
    list.innerHTML = '<p>No chat reports match this filter.</p>';
    return;
  }

  list.innerHTML = reports
    .map((r) => {
      const chip = r.status === 'action_taken' ? 'chip-danger' : r.status === 'open' ? 'chip-pending' : 'chip-ok';
      return `
        <div class="card">
          <h4>Report #${r.id} <span class="status-chip ${chip}">${escapeHtml(r.status)}</span></h4>
          <small>Reported user: ${escapeHtml(r.reported_email)} (${escapeHtml(r.reported_role)}, ${escapeHtml(r.reported_user_status)}) · Reporter: ${escapeHtml(r.reporter_email)}</small>
          <p><strong>Message:</strong> ${r.is_deleted ? '[Deleted]' : escapeHtml(r.message_body || '[Attachment]')}</p>
          <p><strong>Complaint Reason:</strong> ${escapeHtml(r.reason)}</p>
          <div class="card-actions">
            <button class="btn btn-outline btn-sm" type="button" data-chat-resolve="${r.id}" data-chat-action="review">Mark Reviewed</button>
            <button class="btn btn-admin btn-sm" type="button" data-chat-resolve="${r.id}" data-chat-action="delete">Delete Message</button>
            <button class="btn btn-outline btn-sm" type="button" data-chat-resolve="${r.id}" data-chat-action="suspend">Suspend Reported User</button>
            <button class="btn btn-outline btn-sm" type="button" data-chat-resolve="${r.id}" data-chat-action="dismiss">Dismiss</button>
          </div>
        </div>`;
    })
    .join('');
}

function bindAdminActions(user) {
  const feedback = document.querySelector('[data-admin-kyc-feedback]');
  const chatFeedback = document.querySelector('[data-admin-chat-feedback]');
  const workerFeedback = document.querySelector('[data-admin-worker-feedback]');
  const empFeedback = document.querySelector('[data-admin-employer-feedback]');
  const gigFeedback = document.querySelector('[data-admin-gig-feedback]');
  const dispFeedback = document.querySelector('[data-admin-dispute-feedback]');
  const settingsFeedback = document.querySelector('[data-admin-settings-feedback]');

  const subjectFilter = document.querySelector('[data-kyc-filter-subject]');
  const statusFilter = document.querySelector('[data-kyc-filter-status]');
  const chatReportFilter = document.querySelector('[data-chat-report-filter]');

  [subjectFilter, statusFilter, chatReportFilter].forEach((sel) => {
    if (sel) sel.addEventListener('change', () => refreshAdminDashboard(user));
  });

  const empSearchInput = document.querySelector('[data-admin-emp-search]');
  const empVerFilter = document.querySelector('[data-admin-emp-ver-filter]');
  if (empSearchInput) empSearchInput.addEventListener('input', () => renderAdminEmployers(adminEmployersCache));
  if (empVerFilter) empVerFilter.addEventListener('change', () => renderAdminEmployers(adminEmployersCache));

  const goEmpBtn = document.querySelector('[data-admin-go-employers]');
  if (goEmpBtn) goEmpBtn.addEventListener('click', () => window.WorkBridge.switchTab('employers'));

  const closeEmpDetail = document.querySelector('[data-close-emp-detail]');
  const empDetailCard = document.querySelector('[data-admin-employer-detail-card]');
  if (closeEmpDetail && empDetailCard) {
    closeEmpDetail.addEventListener('click', () => empDetailCard.classList.add('hidden'));
  }

  const editWorkerCard = document.querySelector('[data-admin-edit-worker-card]');
  const editWorkerForm = document.querySelector('[data-admin-edit-worker-form]');
  if (editWorkerForm) {
    editWorkerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(editWorkerForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch(`/api/admin/workers/${payload.workerId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(workerFeedback, res.message, 'success');
        if (editWorkerCard) editWorkerCard.classList.add('hidden');
        await refreshAdminDashboard(user);
      } catch (err) {
        window.WorkBridge.showMessage(workerFeedback, err.message, 'error');
      }
    });
  }

  const closeEditWorkerBtn = document.querySelector('[data-close-edit-worker]');
  if (closeEditWorkerBtn && editWorkerCard) {
    closeEditWorkerBtn.addEventListener('click', () => editWorkerCard.classList.add('hidden'));
  }

  const dispForm = document.querySelector('[data-admin-dispute-form]');
  if (dispForm) {
    dispForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(dispForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/admin/disputes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(dispFeedback, res.message, 'success');
        dispForm.reset();
        await refreshAdminDashboard(user);
      } catch (err) {
        window.WorkBridge.showMessage(dispFeedback, err.message, 'error');
      }
    });
  }

  const settingsForm = document.querySelector('[data-admin-settings-form]');
  if (settingsForm) {
    settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(settingsForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/admin/settings', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(settingsFeedback, res.message, 'success');
        await refreshAdminDashboard(user);
      } catch (err) {
        window.WorkBridge.showMessage(settingsFeedback, err.message, 'error');
      }
    });
  }

  const csvBtn = document.querySelector('[data-download-report-csv]');
  if (csvBtn) {
    csvBtn.addEventListener('click', () => {
      if (!adminAnalyticsCache) return;
      const { overview, analytics, financials } = adminAnalyticsCache;
      const rows = [
        ['Metric', 'Value'],
        ['Total Workers', overview.totalWorkers || 0],
        ['Active Workers', overview.activeWorkers || 0],
        ['Total Employers', overview.totalEmployers || 0],
        ['Active Gigs', overview.activeGigs || 0],
        ['Completed Gigs', overview.completedGigs || 0],
        ['Escrow Held (INR)', financials.totalEscrowHeld || 0],
        ['Total Commissions (INR)', financials.totalCommissions || 0],
        ['Total Shift Payouts (INR)', financials.totalShiftPayouts || 0],
        ['Applications / Accepted', `${analytics.totalApplications || 0}/${analytics.acceptedApplications || 0}`],
        ['Monitored Shifts', analytics.totalShifts || 0],
        ['Total Overtime Hours', analytics.totalOvertimeHours || 0],
        ['Resolved / Total Disputes', `${analytics.resolvedDisputes || 0}/${analytics.totalDisputes || 0}`],
      ];
      const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `workbridge-report-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });
  }

  document.addEventListener('click', async (e) => {
    const approveSubId = e.target.getAttribute('data-kyc-approve');
    const rejectSubId = e.target.getAttribute('data-kyc-reject');
    const approveDocId = e.target.getAttribute('data-doc-approve');
    const rejectDocId = e.target.getAttribute('data-doc-reject');
    const resolveReportId = e.target.getAttribute('data-chat-resolve');
    const chatAction = e.target.getAttribute('data-chat-action');

    const editWorkerId = e.target.getAttribute('data-adm-edit-worker');
    const verifyWorkerId = e.target.getAttribute('data-adm-verify-worker');
    const workerStatusId = e.target.getAttribute('data-adm-worker-status');
    const empVerifyId = e.target.getAttribute('data-adm-emp-verify');
    const empStatusId = e.target.getAttribute('data-adm-emp-status');
    const inspectEmpId = e.target.getAttribute('data-adm-inspect-emp');
    const gigModId = e.target.getAttribute('data-adm-gig-mod');
    const dispResolveId = e.target.getAttribute('data-disp-resolve');

    try {
      if (approveSubId) {
        const res = await window.WorkBridge.apiFetch(`/api/kyc/admin/requests/${approveSubId}/approve`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.showMessage(feedback, res.message, 'success');
        await refreshAdminDashboard(user);
      } else if (rejectSubId) {
        const reasonInput = document.querySelector(`[data-reject-input="${rejectSubId}"]`);
        const reason = reasonInput ? reasonInput.value.trim() : '';
        const res = await window.WorkBridge.apiFetch(`/api/kyc/admin/requests/${rejectSubId}/reject`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        window.WorkBridge.showMessage(feedback, res.message, 'info');
        await refreshAdminDashboard(user);
      } else if (approveDocId) {
        const res = await window.WorkBridge.apiFetch(`/api/kyc/admin/documents/${approveDocId}/review`, {
          method: 'POST',
          body: JSON.stringify({ action: 'approve' }),
        });
        window.WorkBridge.showMessage(feedback, res.message, 'success');
        await refreshAdminDashboard(user);
      } else if (rejectDocId) {
        const card = e.target.closest('[data-submission-card]');
        const reasonInput = card ? card.querySelector('[data-reject-input]') : null;
        const reason = reasonInput ? reasonInput.value.trim() : 'Document unclear';
        const res = await window.WorkBridge.apiFetch(`/api/kyc/admin/documents/${rejectDocId}/review`, {
          method: 'POST',
          body: JSON.stringify({ action: 'reject', reason }),
        });
        window.WorkBridge.showMessage(feedback, res.message, 'info');
        await refreshAdminDashboard(user);
      } else if (resolveReportId) {
        const payload =
          chatAction === 'delete'
            ? { status: 'action_taken', deleteMessage: true, adminNotes: 'Offensive message deleted' }
            : chatAction === 'suspend'
              ? { status: 'action_taken', deleteMessage: true, suspendUser: true, adminNotes: 'User suspended for violation' }
              : chatAction === 'dismiss'
                ? { status: 'dismissed', adminNotes: 'No violation found' }
                : { status: 'reviewed', adminNotes: 'Reviewed by Operations Admin' };
        const res = await window.WorkBridge.apiFetch(`/api/chat/admin/reports/${resolveReportId}/resolve`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(chatFeedback, res.message, 'success');
        await refreshAdminDashboard(user);
      } else if (editWorkerId && editWorkerForm && editWorkerCard) {
        const w = adminWorkersCache.find((x) => String(x.id) === String(editWorkerId));
        if (!w) return;
        editWorkerForm.workerId.value = w.id;
        editWorkerForm.fullName.value = w.full_name || '';
        editWorkerForm.phone.value = w.phone || '';
        editWorkerForm.primarySkill.value = w.primary_skill || '';
        editWorkerForm.city.value = w.profile_city || w.city || '';
        editWorkerForm.availabilityStatus.value = w.availability_status || 'available';
        editWorkerCard.classList.remove('hidden');
      } else if (verifyWorkerId) {
        const res = await window.WorkBridge.apiFetch(`/api/admin/workers/${verifyWorkerId}/verify-documents`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.showMessage(workerFeedback, res.message, 'success');
        await refreshAdminDashboard(user);
      } else if (workerStatusId) {
        const status = e.target.getAttribute('data-next-status');
        const res = await window.WorkBridge.apiFetch(`/api/admin/workers/${workerStatusId}/status`, {
          method: 'POST',
          body: JSON.stringify({ status }),
        });
        window.WorkBridge.showMessage(workerFeedback, res.message, 'info');
        await refreshAdminDashboard(user);
      } else if (inspectEmpId) {
        await openAdminEmployerDetail(inspectEmpId);
      } else if (empVerifyId) {
        const status = e.target.getAttribute('data-verify-action');
        const res = await window.WorkBridge.apiFetch(`/api/admin/employers/${empVerifyId}/verify`, {
          method: 'POST',
          body: JSON.stringify({ status }),
        });
        window.WorkBridge.showMessage(empFeedback, res.message, status === 'verified' ? 'success' : 'info');
        await refreshAdminDashboard(user);
      } else if (empStatusId) {
        const status = e.target.getAttribute('data-next-status');
        const res = await window.WorkBridge.apiFetch(`/api/admin/employers/${empStatusId}/status`, {
          method: 'POST',
          body: JSON.stringify({ status }),
        });
        window.WorkBridge.showMessage(empFeedback, res.message, 'info');
        await refreshAdminDashboard(user);
      } else if (gigModId) {
        const action = e.target.getAttribute('data-gig-action');
        const res = await window.WorkBridge.apiFetch(`/api/admin/gigs/${gigModId}/moderate`, {
          method: 'POST',
          body: JSON.stringify({ action }),
        });
        window.WorkBridge.showMessage(gigFeedback, res.message, 'info');
        await refreshAdminDashboard(user);
      } else if (dispResolveId) {
        const status = e.target.getAttribute('data-disp-status');
        const notesInput = document.querySelector(`[data-disp-notes-input="${dispResolveId}"]`);
        const resolutionNotes = notesInput ? notesInput.value.trim() : '';
        const res = await window.WorkBridge.apiFetch(`/api/admin/disputes/${dispResolveId}/resolve`, {
          method: 'POST',
          body: JSON.stringify({ status, resolutionNotes }),
        });
        window.WorkBridge.showMessage(dispFeedback, res.message, 'success');
        await refreshAdminDashboard(user);
      }
    } catch (err) {
      window.WorkBridge.showMessage(feedback || workerFeedback, err.message, 'error');
    }
  });
}
