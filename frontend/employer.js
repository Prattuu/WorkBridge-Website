let employerGigsCache = [];
let employerChatController = null;
let pendingRazorpayCheckout = null;
let employerBotCtx = {};
let employerWorkersCache = [];
let employerHiredByGig = new Map();

document.addEventListener('DOMContentLoaded', () => {
  window.WorkBridge.initDashboard('employer', async (user) => {
    employerChatController = window.WorkBridge.initChatWidget(user);
    if (window.WorkBridge.renderVlogFeedWidget) {
      window.WorkBridge.renderVlogFeedWidget(user);
    }
    if (window.WorkBridgeChatbot?.initEmployerChatbot) {
      window.WorkBridgeChatbot.initEmployerChatbot(() => employerBotCtx);
    }
    await refreshEmployerPortal();
    bindEmployerForms();
  });
});

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function setLogoImages(logoPath, companyName) {
  const initials = String(companyName || 'CO')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'CO';

  [
    ['[data-sidebar-logo-img]', '[data-sidebar-logo-initials]'],
    ['[data-main-logo-img]', '[data-main-logo-initials]'],
  ].forEach(([imgSel, initSel]) => {
    const img = document.querySelector(imgSel);
    const init = document.querySelector(initSel);
    if (!img || !init) return;
    init.textContent = initials;
    if (logoPath) {
      img.src = logoPath;
      img.classList.remove('hidden');
      init.classList.add('hidden');
    } else {
      img.classList.add('hidden');
      init.classList.remove('hidden');
    }
  });
}

async function refreshEmployerPortal() {
  const selectedGigId = document.querySelector('[data-emp-gig-filter]')?.value || '';
  const appUrl = `/api/gigs/employer/applicants${selectedGigId ? `?gigId=${selectedGigId}` : ''}`;

  const [profileRes, overviewRes, applicantsRes, workersRes, activitiesRes, kycRes, negsRes, payHistRes, attRes, shiftsRes, ratingsRes] = await Promise.all([
    window.WorkBridge.apiFetch('/api/employer/profile'),
    window.WorkBridge.apiFetch('/api/employer/overview'),
    window.WorkBridge.apiFetch(appUrl),
    window.WorkBridge.apiFetch('/api/employer/workers'),
    window.WorkBridge.apiFetch('/api/employer/activities'),
    window.WorkBridge.apiFetch('/api/kyc/status'),
    window.WorkBridge.apiFetch('/api/negotiations'),
    window.WorkBridge.apiFetch('/api/payments/employer/history'),
    window.WorkBridge.apiFetch('/api/attendance/employer/records'),
    window.WorkBridge.apiFetch('/api/shifts/employer'),
    window.WorkBridge.apiFetch('/api/ratings/my').catch(() => ({})),
  ]);

  const { user, employer, profile, verification, documents, categories, gigs } = profileRes;
  employerGigsCache = gigs || [];
  employerWorkersCache = workersRes.workers || [];

  // Build map of hired workers per gig from accepted applications & active wage agreements
  employerHiredByGig = new Map();
  const addHiredEntry = (gId, workerId, fullName) => {
    const k = Number(gId);
    if (!k || !workerId) return;
    if (!employerHiredByGig.has(k)) employerHiredByGig.set(k, new Map());
    employerHiredByGig.get(k).set(Number(workerId), { worker_id: Number(workerId), full_name: fullName || `Worker #${workerId}` });
  };
  (applicantsRes?.applicants || [])
    .filter((a) => a.status === 'accepted')
    .forEach((a) => addHiredEntry(a.gig_id, a.worker_id, a.full_name));
  (negsRes?.agreements || [])
    .filter((ag) => ag.status === 'active')
    .forEach((ag) => addHiredEntry(ag.gig_id, ag.worker_id, ag.worker_name));

  let totalHiredWorkers = 0;
  employerHiredByGig.forEach((m) => {
    totalHiredWorkers += m.size;
  });
  employerBotCtx = {
    openGigs: overviewRes.summary?.openGigs || 0,
    hiredCount: totalHiredWorkers,
    escrowHeld: overviewRes.summary?.escrowHeld || 0,
  };

  const displayName = employer.company_name || user.email;
  const nameEl = document.querySelector('[data-user-display-name]');
  const emailEl = document.querySelector('[data-user-email]');
  const contactPrevEl = document.querySelector('[data-emp-contact-preview]');
  const empRatingPill = document.querySelector('[data-emp-rating-pill]');
  if (nameEl) nameEl.textContent = displayName;
  if (emailEl) emailEl.textContent = user.email;
  if (contactPrevEl) contactPrevEl.textContent = `${employer.contact_name || 'Owner'} · ${employer.city || 'India'}`;
  const empRSum = ratingsRes?.receivedSummary || { avgStarRating: 0, returnPercent: 0, totalReviews: 0 };
  if (empRatingPill) {
    empRatingPill.className = `status-chip ${empRSum.totalReviews > 0 ? 'chip-ok' : 'chip-pending'}`;
    empRatingPill.textContent =
      empRSum.totalReviews > 0
        ? `⭐ ${empRSum.avgStarRating}/5 · 🔁 ${empRSum.returnPercent}% Return`
        : '⭐ New · 🔁 Return --';
  }
  setLogoImages(profile.logo_path, displayName);

  const verifyBadge = document.querySelector('[data-verify-badge]');
  if (verifyBadge) verifyBadge.textContent = `Verification: ${verification.status || 'unverified'}`;

  const idChip = document.querySelector('[data-emp-identity-chip]');
  const qrChip = document.querySelector('[data-emp-qr-status-chip]');
  if (idChip) idChip.textContent = `👤 ${employer.contact_name || 'Owner'} · 🏢 ${employer.company_name || 'Business'}`;
  if (qrChip) {
    const activeQrs = Number(overviewRes.summary?.activeQrTokens || 0);
    qrChip.textContent = activeQrs > 0 ? `QR Status: ${activeQrs} Active` : Number(overviewRes.summary?.escrowHeld || 0) > 0 ? 'QR Status: Escrow Funded' : 'QR Status: Idle';
    qrChip.className = `status-chip ${activeQrs > 0 ? 'chip-ok' : 'chip-muted'}`;
  }

  const verifyText = document.querySelector('[data-verification-status-text]');
  const kycRejectionBox = document.querySelector('[data-employer-kyc-rejection]');
  const kycMeta = document.querySelector('[data-employer-kyc-meta]');
  const submission = kycRes?.submission || null;

  if (verifyText) {
    verifyText.textContent =
      verification.status === 'verified'
        ? 'Your business entity is verified.'
        : verification.status === 'pending'
          ? 'Business documents submitted and pending admin review.'
          : verification.status === 'rejected'
            ? 'Entity verification was rejected. Upload corrected business documents below to resubmit.'
            : 'Upload business registration or tax documents below to submit your company for verification.';
  }
  if (kycRejectionBox) {
    if (verification.status === 'rejected' && (submission?.rejection_reason || verification.notes)) {
      kycRejectionBox.textContent = `Rejection reason: ${submission?.rejection_reason || verification.notes}`;
      kycRejectionBox.classList.remove('hidden');
    } else {
      kycRejectionBox.classList.add('hidden');
    }
  }
  if (kycMeta) {
    kycMeta.textContent = submission
      ? `Submission #${submission.id} · Status: ${submission.status} · Resubmissions: ${submission.resubmission_count || 0}`
      : 'No verification submission created yet.';
  }
  renderEmployerKycLogs(kycRes?.logs || []);

  // Overview stats
  const gigsStat = document.querySelector('[data-stat-gigs]');
  const appStat = document.querySelector('[data-stat-applicants]');
  const checkedInStat = document.querySelector('[data-stat-checkedin]');
  const escrowStat = document.querySelector('[data-stat-escrow]');
  const compBar = document.querySelector('[data-employer-completion-bar]');
  const summaryEl = document.querySelector('[data-employer-summary]');
  const checklistEl = document.querySelector('[data-employer-checklist]');

  if (gigsStat) gigsStat.textContent = overviewRes.summary.openGigs;
  if (appStat) appStat.textContent = overviewRes.summary.totalApplicants;
  if (checkedInStat) checkedInStat.textContent = overviewRes.summary.checkedInWorkers || 0;
  if (escrowStat) escrowStat.textContent = `₹${overviewRes.summary.escrowHeld}`;
  if (compBar) compBar.style.width = `${overviewRes.summary.profileCompletion}%`;
  if (summaryEl) {
    summaryEl.textContent = `${employer.contact_name || 'Employer'} (${employer.company_name}) · Active gigs: ${overviewRes.summary.openGigs} · Instant requests: ${overviewRes.summary.instantGigs || 0} · Active QR: ${overviewRes.summary.activeQrTokens || 0} · Readiness: ${overviewRes.summary.profileCompletion}%`;
  }
  if (checklistEl) {
    checklistEl.innerHTML = (overviewRes.checklist || [])
      .map((item) => `<li>${item.done ? '✅' : '⬜'} ${escapeHtml(item.label)}</li>`)
      .join('');
  }

  const activeWorkersBox = document.querySelector('[data-emp-overview-active-workers]');
  const activeWorkers = overviewRes.activeWorkers || [];
  if (activeWorkersBox) {
    if (!activeWorkers.length) {
      activeWorkersBox.innerHTML = '<p>No workers currently checked in. Pre-pay Razorpay escrow and show your Punch-In QR code to start a shift.</p>';
    } else {
      activeWorkersBox.innerHTML = activeWorkers
        .map(
          (aw) => `
          <div class="item-row">
            <div>
              <h4>🟢 ${escapeHtml(aw.worker_name)} — ${escapeHtml(aw.gig_title)}</h4>
              <small>${escapeHtml(aw.primary_skill || 'Worker')} · Punched in at ${escapeHtml(new Date(aw.punch_in_at).toLocaleTimeString())}</small>
            </div>
            <button class="btn btn-worker btn-sm" type="button" data-quick-punchout-qr="${aw.gig_id}">📷 Show Punch-Out QR</button>
          </div>`
        )
        .join('');
    }
  }

  populateCompanyForm(user, employer, profile);
  populateCategorySelect(categories);
  populateEmployerGigFilter(employerGigsCache);
  renderEmployerDocuments(documents);
  renderEmployerGigs(employerGigsCache);
  renderEmployerHomeGigs(employerGigsCache);
  renderApplicantsAndWorkers(applicantsRes, employerWorkersCache);
  renderEmployerNegotiations(negsRes?.negotiations || [], negsRes?.agreements || []);
  renderEmployerPayments(payHistRes || {}, negsRes?.agreements || [], employerGigsCache, employerWorkersCache);
  renderEmployerAttendance(attRes || {}, employerGigsCache);
  renderEmployerShifts(shiftsRes || {});
  renderEmployerRatings(ratingsRes || {}, attRes || {});
  renderActivities(activitiesRes.activities || []);
  document.dispatchEvent(new Event('wb:refreshnotifs'));
}

function renderEmployerHomeGigs(gigs) {
  const host = document.querySelector('[data-emp-home-gigs-preview]');
  if (!host) return;
  if (!gigs || !gigs.length) {
    host.innerHTML = '<p>No gigs posted yet. Click "Post Job (Easy)" above to publish your first shift.</p>';
    return;
  }
  host.innerHTML = gigs
    .slice(0, 4)
    .map((g) => {
      const hiredCount = employerHiredByGig.get(Number(g.id))?.size || 0;
      const chip = g.status === 'open' ? 'chip-ok' : 'chip-muted';
      return `
        <div class="item-row">
          <div>
            <h4>${escapeHtml(g.title)} <span class="status-chip ${chip}">${escapeHtml(g.status)}</span> ${hiredCount ? `<span class="status-chip chip-ok">✅ ${hiredCount} Hired</span>` : '<span class="status-chip chip-pending">Needs Hire</span>'}</h4>
            <small>${escapeHtml(g.location_city)} · ₹${escapeHtml(g.base_wage)}/${escapeHtml(g.wage_type)} · Shift: ${escapeHtml(g.shift_duration_hours || 4)}h</small>
          </div>
          <div class="card-actions">
            <button class="btn btn-outline btn-sm" type="button" data-emp-quick-nav="applicants">👥 Review &amp; Hire</button>
            <button class="btn btn-worker btn-sm" type="button" data-fund-gig-escrow="${g.id}">💳 Pay &amp; QR</button>
          </div>
        </div>`;
    })
    .join('');
}

function populateCompanyForm(user, employer, profile) {
  const form = document.querySelector('[data-employer-profile-form]');
  if (!form) return;
  form.companyName.value = profile.company_name || employer.company_name || '';
  form.contactName.value = employer.contact_name || '';
  form.phone.value = user.phone || '';
  form.businessType.value = profile.business_type || '';
  form.registrationNumber.value = profile.registration_number || '';
  form.taxId.value = profile.tax_id || '';
  form.website.value = profile.website || '';
  form.addressLine.value = profile.address_line || '';
  form.city.value = profile.city || employer.city || '';
  form.state.value = profile.state || '';
  form.pincode.value = profile.pincode || '';
  form.description.value = profile.description || '';
}

function populateCategorySelect(categories) {
  const sel = document.getElementById('gig-category');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Select category</option>';
  (categories || []).forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    sel.appendChild(opt);
  });
  if (current) sel.value = current;
}

function renderEmployerDocuments(docs) {
  const tbody = document.querySelector('[data-emp-docs-body]');
  if (!tbody) return;
  if (!docs.length) {
    tbody.innerHTML = '<tr><td colspan="5">No business documents uploaded yet.</td></tr>';
    return;
  }
  tbody.innerHTML = docs
    .map((d) => {
      const chip = d.status === 'approved' ? 'chip-ok' : d.status === 'rejected' ? 'chip-danger' : 'chip-pending';
      return `
        <tr>
          <td>${escapeHtml(d.document_type.replace(/_/g, ' '))}</td>
          <td>${escapeHtml(d.document_name)}</td>
          <td>${escapeHtml(d.document_number_masked || '—')}</td>
          <td><span class="status-chip ${chip}">${escapeHtml(d.status)}</span></td>
          <td>
            <a class="btn btn-outline btn-sm" href="${escapeHtml(d.file_path)}" target="_blank" rel="noopener">View</a>
            <button class="btn btn-outline btn-sm" type="button" data-delete-emp-doc="${d.id}">Delete</button>
          </td>
        </tr>`;
    })
    .join('');
}

function renderEmployerGigs(gigs) {
  const container = document.querySelector('[data-employer-gigs-list]');
  if (!container) return;
  if (!gigs.length) {
    container.innerHTML = '<p>No gigs posted yet. Use the "Post a Gig" tab to publish your first shift.</p>';
    return;
  }

  container.innerHTML = gigs
    .map((g) => {
      const skills = (g.requirements || []).map((r) => escapeHtml(r.required_skill)).join(', ');
      const chip = g.status === 'open' ? 'chip-ok' : g.status === 'closed' ? 'chip-muted' : 'chip-pending';
      const urgentTag = Number(g.is_instant) === 1 ? `<span class="urgent-badge">⚡ URGENT · ${escapeHtml(g.urgency_minutes || 30)}m</span>` : '';
      const modeTag = g.work_mode === 'online' ? '<span class="mode-badge">💻 Online</span>' : '<span class="mode-badge">📍 Physical</span>';
      const durTag = g.duration_tag ? `<span class="status-chip chip-muted">${escapeHtml(g.duration_tag)}</span>` : '';
      return `
        <div class="item-row">
          <div>
            <h4>${escapeHtml(g.title)} <span class="status-chip ${chip}">${escapeHtml(g.status)}</span> ${urgentTag} ${modeTag} ${durTag}</h4>
            <small>${escapeHtml(g.category_name || 'General')} · ${escapeHtml(g.location_city)} · ₹${escapeHtml(g.base_wage)}/${escapeHtml(g.wage_type)} · ${escapeHtml(g.workers_needed)} worker(s)</small>
            ${skills ? `<p><small>Required skills: ${skills}</small></p>` : ''}
            <p>${escapeHtml(g.description)}</p>
          </div>
          <div class="card-actions">
            <button class="btn btn-worker btn-sm" type="button" data-fund-gig-escrow="${g.id}">💳 Pay &amp; QR</button>
            <button class="btn btn-outline btn-sm" type="button" data-edit-gig-btn="${g.id}">Edit</button>
            <button class="btn btn-outline btn-sm" type="button" data-delete-gig-btn="${g.id}">Delete</button>
          </div>
        </div>`;
    })
    .join('');
}

function populateEmployerGigFilter(gigs) {
  const sel = document.querySelector('[data-emp-gig-filter]');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">All My Gigs</option>';
  gigs.forEach((g) => {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = g.title;
    sel.appendChild(opt);
  });
  if (current) sel.value = current;
}

function renderApplicantsAndWorkers(applicantsRes, workers) {
  const note = document.querySelector('[data-applicants-note]');
  const appsList = document.querySelector('[data-employer-applications-list]');
  const apps = applicantsRes.applicants || [];
  if (note) note.textContent = apps.length ? `${apps.length} application(s) found.` : 'No applications received yet.';

  if (appsList) {
    if (!apps.length) {
      appsList.innerHTML = '<p>Applications from workers will appear here.</p>';
    } else {
      appsList.innerHTML = apps
        .map((a) => {
          const chip =
            a.status === 'accepted'
              ? 'chip-ok'
              : a.status === 'rejected'
                ? 'chip-danger'
                : a.status === 'withdrawn'
                  ? 'chip-muted'
                  : 'chip-pending';
          return `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(a.full_name)} — ${escapeHtml(a.gig_title)} <span class="status-chip ${chip}">${escapeHtml(a.status)}</span></h4>
                <small>${escapeHtml(a.primary_skill || 'Worker')} · ${escapeHtml(a.worker_city || 'N/A')} · Expected: ₹${escapeHtml(a.expected_wage || a.base_wage)}/${escapeHtml(a.wage_type)} · KYC: ${escapeHtml(a.kyc_status)} ${a.is_shortlisted ? '· ⭐ Shortlisted' : ''}</small>
                ${a.cover_note ? `<p>${escapeHtml(a.cover_note)}</p>` : ''}
              </div>
              <div class="card-actions">
                <button class="btn btn-outline btn-sm" type="button" data-view-worker="${a.worker_id}">Profile</button>
                <button class="btn btn-outline btn-sm" type="button" data-shortlist-worker="${a.worker_id}" data-shortlist-gig="${a.gig_id}">Shortlist</button>
                <button class="btn btn-outline btn-sm" type="button" data-start-emp-neg="${a.id}" data-neg-gig="${a.gig_id}" data-neg-worker="${a.worker_id}">Negotiate</button>
                <button class="btn btn-outline btn-sm" type="button" data-chat-worker="${a.worker_id}" data-chat-gig="${a.gig_id}">Chat</button>
                ${
                  a.status === 'accepted'
                    ? `<button class="btn btn-worker btn-sm" type="button" data-emp-quick-nav="attendance">✅ Hired · 📷 Show QR</button>`
                    : `<button class="btn btn-worker btn-sm" type="button" data-decide-app="${a.id}" data-decision="accept">✅ Accept &amp; Hire</button>
                       <button class="btn btn-outline btn-sm" type="button" data-decide-app="${a.id}" data-decision="reject">Reject</button>`
                }
              </div>
            </div>`;
        })
        .join('');
    }
  }

  const list = document.querySelector('[data-worker-directory]');
  if (!list) return;
  if (!workers.length) {
    list.innerHTML = '<p>No worker profiles registered yet.</p>';
    return;
  }

  list.innerHTML = workers
    .map((w) => {
      const rs = w.ratingSummary || {};
      const ratingTag = rs.totalReviews > 0 ? `⭐ ${rs.avgStarRating} (${rs.returnPercent}% Return)` : '⭐ New';
      const kycBadge = w.kyc_status === 'approved' ? '<span class="status-chip chip-ok">🤖 Aadhaar Verified</span>' : `<span class="status-chip chip-muted">KYC: ${escapeHtml(w.kyc_status)}</span>`;
      return `
      <div class="item-row">
        <div>
          <h4>${escapeHtml(w.full_name)} ${w.has_skill_video ? '<span class="status-chip chip-ok">🎥 Video</span>' : ''} ${w.has_resume ? '<span class="status-chip chip-pending">📄 Resume</span>' : ''}</h4>
          <small>${escapeHtml(w.primary_skill || 'General Worker')} · ${escapeHtml(w.city || 'City N/A')} · ${ratingTag} · ${kycBadge} · ${escapeHtml(w.availability_status)}</small>
        </div>
        <button class="btn btn-primary btn-sm" type="button" data-view-worker="${w.id}">🔍 Inspect &amp; Hire</button>
      </div>`;
    })
    .join('');
}

function renderEmployerKycLogs(logs) {
  const tbody = document.querySelector('[data-employer-kyc-logs]');
  if (!tbody) return;
  if (!logs.length) {
    tbody.innerHTML = '<tr><td colspan="3">No verification history yet.</td></tr>';
    return;
  }
  tbody.innerHTML = logs
    .map(
      (l) => `
      <tr>
        <td><span class="status-chip ${l.action === 'approved' ? 'chip-ok' : l.action === 'rejected' ? 'chip-danger' : 'chip-pending'}">${escapeHtml(l.action)}</span></td>
        <td>${escapeHtml(l.reason || '—')}</td>
        <td>${escapeHtml(l.created_at ? new Date(l.created_at).toLocaleString() : 'Just now')}</td>
      </tr>`
    )
    .join('');
}

function renderEmployerNegotiations(negotiations, agreements) {
  const list = document.querySelector('[data-emp-negs-list]');
  if (list) {
    if (!negotiations.length) {
      list.innerHTML = '<p>No wage negotiations yet.</p>';
    } else {
      list.innerHTML = negotiations
        .map((n) => {
          const chip =
            n.status === 'accepted' ? 'chip-ok' : n.status === 'rejected' ? 'chip-danger' : 'chip-pending';
          return `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(n.worker_name)} — ${escapeHtml(n.gig_title)} <span class="status-chip ${chip}">${escapeHtml(n.status)}</span></h4>
                <small>Base: ₹${escapeHtml(n.base_wage)} · Current Offer: ₹${escapeHtml(n.current_offer)}${n.agreed_wage ? ` · Agreed: ₹${escapeHtml(n.agreed_wage)}` : ''}</small>
              </div>
              <button class="btn btn-outline btn-sm" type="button" data-open-emp-neg="${n.id}">Open</button>
            </div>`;
        })
        .join('');
    }
  }

  const tbody = document.querySelector('[data-emp-agreements-body]');
  if (tbody) {
    if (!agreements.length) {
      tbody.innerHTML = '<tr><td colspan="4">No finalized wage agreements yet.</td></tr>';
    } else {
      tbody.innerHTML = agreements
        .map(
          (a) =>
            `<tr><td>${escapeHtml(a.gig_title)}</td><td>${escapeHtml(a.worker_name)}</td><td>₹${escapeHtml(a.final_wage)}/${escapeHtml(a.wage_type)}</td><td><span class="status-chip chip-ok">${escapeHtml(a.status)}</span></td></tr>`
        )
        .join('');
    }
  }
}

async function openEmployerNegotiationDetail(negId) {
  const panel = document.querySelector('[data-emp-neg-detail]');
  if (!panel) return;
  try {
    const res = await window.WorkBridge.apiFetch(`/api/negotiations/${negId}`);
    const n = res.negotiation;
    const offersHtml = (res.offers || [])
      .map(
        (o) =>
          `<li><strong>${escapeHtml(o.offered_by_role)}</strong> (${escapeHtml(o.offer_type)}): ₹${escapeHtml(o.amount)} — <em>${escapeHtml(o.status)}</em></li>`
      )
      .join('');
    const msgsHtml = (res.messages || [])
      .map((m) => `<div><small><strong>${escapeHtml(m.sender_role)}:</strong> ${escapeHtml(m.message_text)}</small></div>`)
      .join('');
    const canAccept = ['open', 'countered'].includes(n.status) && n.last_actor_role === 'worker';
    const canOffer = ['open', 'countered', 'rejected'].includes(n.status);

    panel.innerHTML = `
      <div class="stack-gap">
        <div>
          <h4>${escapeHtml(n.worker_name)} — ${escapeHtml(n.gig_title)} (${escapeHtml(n.status)})</h4>
          <small>Base: ₹${escapeHtml(n.base_wage)} · Current Offer: ₹${escapeHtml(n.current_offer)}${res.agreement ? ` · Final Agreement: ₹${escapeHtml(res.agreement.final_wage)}` : ''}</small>
        </div>
        <ul class="checklist">${offersHtml}</ul>
        <div>${msgsHtml || '<small>No notes yet.</small>'}</div>
        ${
          canAccept
            ? `<div class="card-actions">
                <button class="btn btn-worker btn-sm" type="button" data-emp-neg-accept="${n.id}">Accept Worker Request (₹${escapeHtml(n.current_offer)})</button>
                <button class="btn btn-outline btn-sm" type="button" data-emp-neg-reject="${n.id}">Reject</button>
              </div>`
            : ''
        }
        ${
          canOffer
            ? `<form data-emp-counter-form="${n.id}">
                <div class="form-row">
                  <div class="form-group">
                    <label for="ec-amt-${n.id}">${n.status === 'rejected' ? 'Revised Offer (₹)' : 'Counteroffer (₹)'}</label>
                    <input id="ec-amt-${n.id}" name="amount" type="number" min="1" required>
                  </div>
                  <div class="form-group">
                    <label for="ec-msg-${n.id}">Note</label>
                    <input id="ec-msg-${n.id}" name="message" type="text" placeholder="Optional">
                  </div>
                </div>
                <button class="btn btn-primary btn-sm" type="submit">${n.status === 'rejected' ? 'Send Revised Offer' : 'Send Counteroffer'}</button>
              </form>`
            : ''
        }
      </div>`;

    const counterForm = panel.querySelector(`[data-emp-counter-form="${n.id}"]`);
    if (counterForm) {
      counterForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const box = document.querySelector('[data-emp-neg-feedback]');
        const payload = Object.fromEntries(new FormData(counterForm).entries());
        try {
          const offerRes = await window.WorkBridge.apiFetch(`/api/negotiations/${n.id}/offer`, {
            method: 'POST',
            body: JSON.stringify({ ...payload, offerType: n.status === 'rejected' ? 'revised' : 'counteroffer' }),
          });
          window.WorkBridge.showMessage(box, offerRes.message, 'success');
          await refreshEmployerPortal();
          await openEmployerNegotiationDetail(n.id);
        } catch (err) {
          window.WorkBridge.showMessage(box, err.message, 'error');
        }
      });
    }
  } catch (err) {
    panel.innerHTML = `<p>${escapeHtml(err.message)}</p>`;
  }
}

function renderEmployerPayments(payRes, agreements, gigs, workers) {
  const lockedEl = document.querySelector('[data-pay-locked]');
  const releasedEl = document.querySelector('[data-pay-released]');
  const countEl = document.querySelector('[data-pay-count]');
  if (lockedEl) lockedEl.textContent = `₹${payRes.summary?.escrowLocked || 0}`;
  if (releasedEl) releasedEl.textContent = `₹${payRes.summary?.totalReleased || 0}`;
  if (countEl) countEl.textContent = payRes.summary?.totalPayments || 0;

  const agSel = document.getElementById('pay-agreement');
  if (agSel) {
    agSel.innerHTML = '<option value="">Select finalized wage agreement (or fill gig/worker below)</option>';
    (agreements || []).forEach((a) => {
      const opt = document.createElement('option');
      opt.value = a.id;
      opt.textContent = `${a.gig_title} — ${a.worker_name} (₹${a.final_wage})`;
      agSel.appendChild(opt);
    });
  }

  const rzpGigSel = document.getElementById('rzp-gig');
  if (rzpGigSel) {
    const cur = rzpGigSel.value;
    rzpGigSel.innerHTML = '<option value="">Choose a gig</option>';
    (gigs || []).forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = `${g.title} (₹${g.base_wage}/${g.wage_type})`;
      rzpGigSel.appendChild(opt);
    });
    if (cur) rzpGigSel.value = cur;
  }

  const rzpWorkerSel = document.getElementById('rzp-worker');
  if (rzpWorkerSel) {
    const cur = rzpWorkerSel.value;
    rzpWorkerSel.innerHTML = '<option value="">Auto-pick accepted worker or choose</option>';
    (workers || []).forEach((w) => {
      const opt = document.createElement('option');
      opt.value = w.id;
      opt.textContent = `${w.full_name} (${w.city || 'N/A'})`;
      rzpWorkerSel.appendChild(opt);
    });
    if (cur) rzpWorkerSel.value = cur;
  }

  const gigSel = document.getElementById('pay-gig');
  if (gigSel) {
    gigSel.innerHTML = '<option value="">Select Gig</option>';
    (gigs || []).forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g.id;
      opt.textContent = `${g.title} (Base ₹${g.base_wage})`;
      gigSel.appendChild(opt);
    });
  }

  const workerSel = document.getElementById('pay-worker');
  if (workerSel) {
    workerSel.innerHTML = '<option value="">Select Worker</option>';
    (workers || []).forEach((w) => {
      const opt = document.createElement('option');
      opt.value = w.id;
      opt.textContent = `${w.full_name} (${w.city || 'N/A'})`;
      workerSel.appendChild(opt);
    });
  }

  const list = document.querySelector('[data-emp-payments-list]');
  const payments = payRes.payments || [];
  if (list) {
    if (!payments.length) {
      list.innerHTML = '<p>No payments initiated yet.</p>';
    } else {
      list.innerHTML = payments
        .map((p) => {
          const chip =
            p.status === 'released'
              ? 'chip-ok'
              : p.status === 'release_pending' || p.status === 'locked'
                ? 'chip-pending'
                : 'chip-muted';
          return `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(p.payment_reference)} — ${escapeHtml(p.gig_title)} <span class="status-chip ${chip}">${escapeHtml(p.status.replace('_', ' '))}</span></h4>
                <small>Worker: ${escapeHtml(p.worker_name)} · Gross: ₹${escapeHtml(p.gross_amount)} · Commission (${escapeHtml(p.commission_rate)}%): ₹${escapeHtml(p.commission_amount)} · Net Worker: ₹${escapeHtml(p.net_worker_amount)}</small>
              </div>
              <div class="card-actions">
                ${p.status === 'initiated' ? `<button class="btn btn-primary btn-sm" type="button" data-pay-lock="${p.id}">Lock Escrow</button>` : ''}
                ${p.status === 'locked' ? `<button class="btn btn-outline btn-sm" type="button" data-pay-verify="${p.id}">Verify Shift</button>` : ''}
                ${p.status === 'release_pending' ? `<button class="btn btn-worker btn-sm" type="button" data-pay-release="${p.id}">Release Payout</button>` : ''}
              </div>
            </div>`;
        })
        .join('');
    }
  }

  const txBody = document.querySelector('[data-emp-transactions-body]');
  const txs = payRes.transactions || [];
  if (txBody) {
    if (!txs.length) {
      txBody.innerHTML = '<tr><td colspan="4">No payment ledger entries yet.</td></tr>';
    } else {
      txBody.innerHTML = txs
        .map(
          (t) => `
          <tr>
            <td>${escapeHtml(t.entry_type.replace(/_/g, ' '))}</td>
            <td>₹${escapeHtml(t.amount)}</td>
            <td>${escapeHtml(t.description)}</td>
            <td>${escapeHtml(t.created_at ? new Date(t.created_at).toLocaleString() : 'Just now')}</td>
          </tr>`
        )
        .join('');
    }
  }
}

function renderActivities(activities) {
  const list = document.querySelector('[data-hiring-activities-list]');
  if (!list) return;
  if (!activities.length) {
    list.innerHTML = '<p>No hiring activities recorded yet.</p>';
    return;
  }
  list.innerHTML = activities
    .map(
      (a) => `
      <div class="item-row">
        <div>
          <h4>${escapeHtml(a.title)}</h4>
          <small>${escapeHtml(a.detail)}</small>
        </div>
        <span class="status-chip chip-muted">${escapeHtml(a.type)}</span>
      </div>`
    )
    .join('');
}

async function viewWorkerDetail(workerId) {
  const panel = document.querySelector('[data-worker-detail-panel]');
  if (!panel) return;
  try {
    const res = await window.WorkBridge.apiFetch(`/api/employer/workers/${workerId}`);
    const w = res.worker;
    const p = res.profile || {};
    const rs = res.ratingSummary || {};
    const skills = (res.skills || []).map((s) => `${escapeHtml(s.skill_name)} (${escapeHtml(s.proficiency_level)})`).join(', ') || 'None listed';
    const edu = (res.education || []).map((e) => `${escapeHtml(e.qualification)} — ${escapeHtml(e.institution)}`).join('<br>') || 'None listed';
    const exp = (res.experience || []).map((x) => `${escapeHtml(x.job_title)} @ ${escapeHtml(x.company_name)}`).join('<br>') || 'None listed';
    const videosHtml = (res.skillVideos || [])
      .map(
        (v) => `
        <div class="vlog-card" style="margin-top:8px;">
          <strong>🎥 ${escapeHtml(v.title)} (${escapeHtml(v.duration_seconds)}s)</strong>
          <video class="vlog-media" controls preload="metadata" src="${escapeHtml(v.video_path)}"></video>
          <div class="keyword-chips">${(v.extracted_keywords || []).map((k) => `<span class="keyword-chip">#${escapeHtml(k)}</span>`).join('')}</div>
        </div>`
      )
      .join('');

    const gigOptions = (employerGigsCache || [])
      .filter((g) => g.status !== 'closed' && g.status !== 'rejected')
      .map((g) => `<option value="${g.id}">${escapeHtml(g.title)} (₹${escapeHtml(g.base_wage)}/${escapeHtml(g.wage_type)})</option>`)
      .join('');

    const aadhStatusHtml =
      w.kyc_status === 'approved'
        ? `<span class="status-chip chip-ok">🤖 Aadhaar Verified${w.ai_kyc_confidence ? ` (${w.ai_kyc_confidence}%)` : ''}${w.aadhaar_last4 ? ` · XXXX-${escapeHtml(w.aadhaar_last4)}` : ''}</span>`
        : `<span class="status-chip chip-pending">Aadhaar KYC: ${escapeHtml(w.kyc_status)}</span>`;

    panel.innerHTML = `
      <div class="stack-gap">
        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;">
          ${p.profile_photo_path ? `<img class="avatar-preview" src="${escapeHtml(p.profile_photo_path)}" alt="Worker photo">` : `<div class="avatar-preview">${escapeHtml((w.full_name || 'W')[0].toUpperCase())}</div>`}
          <div>
            <h4 style="margin:0;">${escapeHtml(w.full_name)} ${aadhStatusHtml}</h4>
            <small>${escapeHtml(w.primary_skill || 'General')} · ${escapeHtml(p.city || w.city || 'N/A')} · ${escapeHtml(w.availability_status)}</small><br>
            <small><strong>⭐ ${rs.avgStarRating || 'New'}/5 Stars · 🔁 ${rs.returnPercent || 0}% Return</strong> (${rs.totalReviews || 0} employer review(s))</small>
          </div>
        </div>
        <p>${escapeHtml(p.bio || 'No bio provided.')}</p>
        <p><strong>Min Rates:</strong> Daily ₹${escapeHtml(p.daily_rate_min || 'N/A')} · Hourly ₹${escapeHtml(p.hourly_rate_min || 'N/A')}</p>
        <p><strong>Top Skills (Max 3):</strong> ${skills}</p>
        ${p.resume_path ? `<p><a class="btn btn-primary btn-sm" href="${escapeHtml(p.resume_path)}" target="_blank" rel="noopener">📄 View / Download Worker Resume</a></p>` : '<p><small>No resume uploaded yet.</small></p>'}
        ${videosHtml ? `<div><strong>🎥 30s–1m Skill Showcase Video:</strong>${videosHtml}</div>` : '<p><small>No skill video uploaded yet.</small></p>'}
        <p><strong>Education:</strong><br>${edu}</p>
        <p><strong>Experience:</strong><br>${exp}</p>

        <div class="aadhaar-ai-box" style="margin-top:6px;">
          <h4 style="margin:0 0 8px;">✅ Hire ${escapeHtml(w.full_name)}</h4>
          <p style="margin:0 0 8px;font-size:0.84rem;color:var(--text-muted);">Once hired, this worker unlocks Razorpay Escrow &amp; Unique Per-Worker Attendance QR generation.</p>
          <form data-direct-hire-form="${w.id}">
            <div class="alert hidden" data-direct-hire-feedback></div>
            <div class="form-group">
              <label for="hire-gig-${w.id}">Choose Open Gig (or create quick job below)</label>
              <select id="hire-gig-${w.id}" name="gigId" data-hire-gig-sel="${w.id}">
                ${gigOptions}
                <option value="quick_new">⚡ Create Quick Job &amp; Hire Now</option>
              </select>
            </div>
            <div class="${gigOptions ? 'hidden' : ''}" data-quick-hire-fields="${w.id}">
              <div class="form-row">
                <div class="form-group">
                  <label for="qh-title-${w.id}">Quick Job Title</label>
                  <input id="qh-title-${w.id}" name="quickTitle" type="text" placeholder="e.g. Shop Helper / Makeup Shift" value="${gigOptions ? '' : `Direct Shift — ${escapeHtml(w.primary_skill || w.full_name)}`}">
                </div>
                <div class="form-group">
                  <label for="qh-wage-${w.id}">Wage (₹)</label>
                  <input id="qh-wage-${w.id}" name="quickWage" type="number" min="50" value="${escapeHtml(p.daily_rate_min || 600)}">
                </div>
                <div class="form-group">
                  <label for="qh-hrs-${w.id}">Shift Hours</label>
                  <input id="qh-hrs-${w.id}" name="quickHours" type="number" min="1" max="24" value="4">
                </div>
              </div>
            </div>
            <div class="card-actions">
              <button class="btn btn-worker btn-block" type="submit">✅ Confirm &amp; Hire ${escapeHtml(w.full_name)}</button>
            </div>
          </form>
        </div>
      </div>`;

    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    const hireGigSel = panel.querySelector(`[data-hire-gig-sel="${w.id}"]`);
    const quickFields = panel.querySelector(`[data-quick-hire-fields="${w.id}"]`);
    if (hireGigSel && quickFields) {
      hireGigSel.addEventListener('change', () => {
        quickFields.classList.toggle('hidden', hireGigSel.value !== 'quick_new');
      });
    }

    const hireForm = panel.querySelector(`[data-direct-hire-form="${w.id}"]`);
    if (hireForm) {
      hireForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const box = hireForm.querySelector('[data-direct-hire-feedback]');
        const fd = new FormData(hireForm);
        const selGigId = fd.get('gigId');
        const payload = {
          workerId: w.id,
          gigId: selGigId === 'quick_new' ? 'quick_new' : Number(selGigId),
          quickTitle: String(fd.get('quickTitle') || '').trim(),
          quickWage: Number(fd.get('quickWage') || 600),
          quickHours: Number(fd.get('quickHours') || 4),
        };
        try {
          const hireRes = await window.WorkBridge.apiFetch('/api/employer/hire', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          window.WorkBridge.showMessage(box, hireRes.message, 'success');
          await refreshEmployerPortal();
        } catch (err) {
          window.WorkBridge.showMessage(box, err.message, 'error');
        }
      });
    }
  } catch (err) {
    panel.innerHTML = `<p>${escapeHtml(err.message)}</p>`;
  }
}

function bindEmployerForms() {
  const logoForm = document.querySelector('[data-logo-form]');
  if (logoForm) {
    logoForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = logoForm.querySelector('[data-logo-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch('/api/employer/upload/logo', {
          method: 'POST',
          body: new FormData(logoForm),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        logoForm.reset();
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const profForm = document.querySelector('[data-employer-profile-form]');
  if (profForm) {
    profForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = profForm.querySelector('[data-employer-profile-feedback]');
      const payload = Object.fromEntries(new FormData(profForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/employer/profile', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const docForm = document.querySelector('[data-emp-doc-form]');
  if (docForm) {
    docForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = docForm.querySelector('[data-emp-doc-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch('/api/employer/upload/document', {
          method: 'POST',
          body: new FormData(docForm),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        docForm.reset();
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const postGigForm = document.querySelector('[data-post-gig-form]');
  if (postGigForm) {
    postGigForm.workMode?.addEventListener('change', () => {
      if (postGigForm.workMode.value === 'online' && !postGigForm.locationCity.value) {
        postGigForm.locationCity.value = 'Remote / Online';
      }
    });

    postGigForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = postGigForm.querySelector('[data-post-gig-feedback]');
      const fd = new FormData(postGigForm);
      const payload = Object.fromEntries(fd.entries());
      payload.isInstant = Boolean(fd.get('isInstant'));
      payload.isReplacement = Boolean(fd.get('isReplacement'));
      try {
        const res = await window.WorkBridge.apiFetch('/api/employer/gigs', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        postGigForm.reset();
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  // Phase 14, 16, 17, 18 Quick Actions, Presets, Worker Keyword Search & Razorpay Checkout
  document.querySelectorAll('[data-emp-quick-nav]').forEach((tile) => {
    tile.addEventListener('click', () => {
      window.WorkBridge.switchTab(tile.getAttribute('data-emp-quick-nav'));
    });
  });

  const quickInstantBtn = document.querySelector('[data-emp-quick-instant]');
  if (quickInstantBtn && postGigForm) {
    quickInstantBtn.addEventListener('click', () => {
      window.WorkBridge.switchTab('post-gig');
      const presetBtn = document.querySelector('[data-gig-preset="instant_rider"]');
      if (presetBtn) presetBtn.click();
    });
  }

  document.querySelectorAll('[data-gig-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!postGigForm) return;
      const key = btn.getAttribute('data-gig-preset');
      const presets = {
        instant_rider: {
          coreCategory: 'semi_skilled', workMode: 'physical', durationTag: 'hourly', engagementType: 'part_time',
          isInstant: true, isReplacement: false, categoryId: '1', title: 'Urgent Bike Delivery Rider Needed Now',
          baseWage: '150', wageType: 'hourly', requirements: 'Bike Delivery Rider, Smartphone',
          description: 'Need a bike delivery rider within 30 minutes for nearby local orders.',
        },
        replacement_helper: {
          coreCategory: 'unskilled', workMode: 'physical', durationTag: 'daily', engagementType: 'part_time',
          isInstant: true, isReplacement: true, categoryId: '2', title: 'Immediate Replacement Helper Needed Today',
          baseWage: '650', wageType: 'daily', requirements: 'Helper, Packing',
          description: 'Quick replacement helper needed today because regular staff is unavailable.',
        },
        cafe_kitchen: {
          coreCategory: 'semi_skilled', workMode: 'physical', durationTag: 'daily', engagementType: 'part_time',
          isInstant: false, isReplacement: false, categoryId: '11', title: 'Cafe & Kitchen Assistant Shift',
          baseWage: '700', wageType: 'daily', requirements: 'Kitchen Help, Barista',
          description: 'Assist with coffee counter, prep work, and clean service during busy hours.',
        },
        makeup_gig: {
          coreCategory: 'semi_skilled', workMode: 'physical', durationTag: 'daily', engagementType: 'part_time',
          isInstant: false, isReplacement: false, categoryId: '10', title: 'Event Makeup & Hair Artist',
          baseWage: '1800', wageType: 'daily', requirements: 'Makeup & Beauty Styling',
          description: 'On-site event makeup and hair styling for 4 guests. Bring basic kit.',
        },
        online_freelance: {
          coreCategory: 'online_freelancing', workMode: 'online', durationTag: 'weekly', engagementType: 'part_time',
          isInstant: false, isReplacement: false, categoryId: '12', title: 'Remote Canva Poster & Social Media Helper',
          baseWage: '2500', wageType: 'weekly', requirements: 'Canva Design, Social Media',
          description: 'Create 10 Instagram promotional posts remotely from home. No travel needed.',
        },
      };
      const p = presets[key];
      if (!p) return;
      postGigForm.coreCategory.value = p.coreCategory;
      postGigForm.workMode.value = p.workMode;
      postGigForm.durationTag.value = p.durationTag;
      postGigForm.engagementType.value = p.engagementType;
      postGigForm.isInstant.checked = p.isInstant;
      postGigForm.isReplacement.checked = p.isReplacement;
      if (postGigForm.categoryId) postGigForm.categoryId.value = p.categoryId;
      postGigForm.title.value = p.title;
      postGigForm.baseWage.value = p.baseWage;
      postGigForm.wageType.value = p.wageType;
      postGigForm.requirements.value = p.requirements;
      postGigForm.description.value = p.description;
      if (p.workMode === 'online') postGigForm.locationCity.value = 'Remote / Online';
      window.WorkBridge.showToast('Template filled! Check city & click Publish Gig.', 'info');
    });
  });

  document.querySelectorAll('[data-emp-wfilter]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      document.querySelectorAll('[data-emp-wfilter]').forEach((c) => c.classList.remove('active'));
      chip.classList.add('active');
      const f = chip.getAttribute('data-emp-wfilter') || '';
      const params = new URLSearchParams();
      if (f === 'available') params.set('availableOnly', '1');
      else if (f) params.set('coreCategory', f);
      const kw = document.querySelector('[data-emp-worker-search]')?.value.trim() || '';
      if (kw) params.set('keyword', kw);
      const res = await window.WorkBridge.apiFetch(`/api/employer/workers${params.toString() ? `?${params.toString()}` : ''}`);
      employerWorkersCache = res.workers || [];
      renderApplicantsAndWorkers({ applicants: [] }, employerWorkersCache);
    });
  });

  const qrGigSelect = document.getElementById('emp-qr-gig');
  if (qrGigSelect) {
    qrGigSelect.addEventListener('change', () => populateQrWorkerOptions(qrGigSelect.value));
  }

  const empRateForm = document.querySelector('[data-emp-submit-rating-form]');
  if (empRateForm) {
    empRateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = document.querySelector('[data-emp-rating-feedback]');
      const fd = new FormData(empRateForm);
      const pairKey = String(fd.get('ratingPairKey') || '');
      if (!pairKey || !pairKey.includes(':')) {
        window.WorkBridge.showMessage(
          box,
          'Please hire a worker first (under Hire Workers tab) or finish a shift before submitting a review.',
          'error'
        );
        return;
      }
      const [gigIdStr, workerIdStr] = pairKey.split(':');
      try {
        const res = await window.WorkBridge.apiFetch('/api/ratings', {
          method: 'POST',
          body: JSON.stringify({
            gigId: Number(gigIdStr),
            workerId: Number(workerIdStr),
            starRating: Number(fd.get('starRating')),
            returnRating: Number(fd.get('returnRating')),
            wouldReturn: fd.get('wouldReturn') === '1',
            reviewText: String(fd.get('reviewText') || '').trim(),
          }),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        empRateForm.reset();
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const workerSearchBtn = document.querySelector('[data-emp-worker-search-btn]');
  const workerSearchInput = document.querySelector('[data-emp-worker-search]');
  if (workerSearchBtn && workerSearchInput) {
    workerSearchBtn.addEventListener('click', async () => {
      const kw = workerSearchInput.value.trim();
      const res = await window.WorkBridge.apiFetch(`/api/employer/workers${kw ? `?keyword=${encodeURIComponent(kw)}` : ''}`);
      renderApplicantsAndWorkers({ applicants: [] }, res.workers || []);
      window.WorkBridge.showToast(`Found ${(res.workers || []).length} worker(s) matching "${kw || 'all'}".`, 'info');
    });
  }

  const rzpForm = document.querySelector('[data-razorpay-escrow-form]');
  const rzpModal = document.querySelector('[data-rzp-modal]');
  const rzpClose = document.querySelector('[data-rzp-modal-close]');
  const rzpConfirm = document.querySelector('[data-rzp-confirm-pay]');
  const rzpBox = document.querySelector('[data-emp-rzp-feedback]');

  if (rzpClose && rzpModal) {
    rzpClose.addEventListener('click', () => rzpModal.classList.add('hidden'));
  }

  if (rzpForm) {
    rzpForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = Object.fromEntries(new FormData(rzpForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/payments/razorpay/create-order', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        pendingRazorpayCheckout = res;
        const summary = document.querySelector('[data-rzp-modal-summary]');
        const breakdown = document.querySelector('[data-rzp-modal-breakdown]');
        if (summary) {
          summary.textContent = `Order ${res.order.id} (${res.order.testMode ? 'Razorpay Sandbox Mode' : 'Razorpay Live'}). Funds stay safely held in escrow until worker QR Punch-Out.`;
        }
        if (breakdown) {
          breakdown.innerHTML = `
            <div><strong>Gross Escrow:</strong> ₹${escapeHtml(res.payment.gross_amount)}</div>
            <div><strong>Worker Payout:</strong> ₹${escapeHtml(res.payment.net_worker_amount)}</div>
            <div><strong>Platform Fee:</strong> ₹${escapeHtml(res.payment.commission_amount)}</div>
            <div><strong>QR Unlock:</strong> Auto Punch-In QR</div>`;
        }
        if (rzpModal) rzpModal.classList.remove('hidden');
      } catch (err) {
        window.WorkBridge.showMessage(rzpBox, err.message, 'error');
      }
    });
  }

  if (rzpConfirm) {
    rzpConfirm.addEventListener('click', async () => {
      if (!pendingRazorpayCheckout) return;
      try {
        const res = await window.WorkBridge.apiFetch('/api/payments/razorpay/verify-escrow', {
          method: 'POST',
          body: JSON.stringify({
            paymentId: pendingRazorpayCheckout.payment.id,
            razorpayOrderId: pendingRazorpayCheckout.order.id,
            simulateSandboxCheckout: true,
            autoGenerateQr: true,
          }),
        });
        if (rzpModal) rzpModal.classList.add('hidden');
        pendingRazorpayCheckout = null;
        window.WorkBridge.showMessage(rzpBox, res.message, 'success');
        if (res.qrToken) {
          renderEmpQrPreview(res.qrToken);
          window.WorkBridge.switchTab('attendance');
        }
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(rzpBox, err.message, 'error');
      }
    });
  }

  const editGigCard = document.querySelector('[data-edit-gig-card]');
  const editGigForm = document.querySelector('[data-edit-gig-form]');
  const cancelEditBtn = document.querySelector('[data-cancel-edit-gig]');
  if (cancelEditBtn && editGigCard) {
    cancelEditBtn.addEventListener('click', () => editGigCard.classList.add('hidden'));
  }

  if (editGigForm) {
    editGigForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = editGigForm.querySelector('[data-edit-gig-feedback]');
      const payload = Object.fromEntries(new FormData(editGigForm).entries());
      const gigId = payload.gigId;
      try {
        const res = await window.WorkBridge.apiFetch(`/api/employer/gigs/${gigId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        editGigCard.classList.add('hidden');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const gigFilter = document.querySelector('[data-emp-gig-filter]');
  if (gigFilter) gigFilter.addEventListener('change', () => refreshEmployerPortal());

  const matchWorkersBtn = document.querySelector('[data-load-gig-matches]');
  if (matchWorkersBtn) {
    matchWorkersBtn.addEventListener('click', async () => {
      const box = document.querySelector('[data-employer-apps-feedback]');
      const gigId = gigFilter?.value;
      if (!gigId) {
        window.WorkBridge.showMessage(box, 'Please select a specific gig from the dropdown first.', 'error');
        return;
      }
      try {
        const res = await window.WorkBridge.apiFetch(`/api/gigs/employer/${gigId}/matched-workers`);
        const card = document.querySelector('[data-matched-workers-card]');
        const list = document.querySelector('[data-matched-workers-list]');
        if (card) card.classList.remove('hidden');
        if (list) {
          list.innerHTML = (res.matchedWorkers || [])
            .map(
              (w) => `
              <div class="item-row">
                <div>
                  <h4>${escapeHtml(w.full_name)} <span class="status-chip chip-ok">${escapeHtml(w.match_score)}% match</span></h4>
                  <small>${escapeHtml(w.primary_skill || 'Worker')} · ${escapeHtml(w.city || 'N/A')} · Availability: ${w.availability_match ? 'Available' : 'Offline'} · Matched skills: ${escapeHtml((w.matched_skills || []).join(', ') || 'General')}</small>
                </div>
                <div class="card-actions">
                  <button class="btn btn-outline btn-sm" type="button" data-view-worker="${w.id}">Profile</button>
                  <button class="btn btn-primary btn-sm" type="button" data-shortlist-worker="${w.id}" data-shortlist-gig="${gigId}">Shortlist</button>
                  <button class="btn btn-worker btn-sm" type="button" data-quick-hire-worker="${w.id}" data-quick-hire-gig="${gigId}">✅ Hire Now</button>
                </div>
              </div>`
            )
            .join('') || '<p>No workers found.</p>';
        }
        window.WorkBridge.showMessage(box, `Loaded ${res.matchedWorkers.length} matched worker(s).`, 'success');
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  document.addEventListener('click', async (e) => {
    const docId = e.target.getAttribute('data-delete-emp-doc');
    const delGigId = e.target.getAttribute('data-delete-gig-btn');
    const editGigId = e.target.getAttribute('data-edit-gig-btn');
    const viewWorkerId = e.target.getAttribute('data-view-worker');
    const shortlistWorkerId = e.target.getAttribute('data-shortlist-worker');
    const shortlistGigId = e.target.getAttribute('data-shortlist-gig');
    const quickHireWorkerId = e.target.getAttribute('data-quick-hire-worker');
    const quickHireGigId = e.target.getAttribute('data-quick-hire-gig');
    const decideAppId = e.target.getAttribute('data-decide-app');
    const decision = e.target.getAttribute('data-decision');
    const startNegAppId = e.target.getAttribute('data-start-emp-neg');
    const negGigId = e.target.getAttribute('data-neg-gig');
    const negWorkerId = e.target.getAttribute('data-neg-worker');
    const openEmpNegId = e.target.getAttribute('data-open-emp-neg');
    const empNegAcceptId = e.target.getAttribute('data-emp-neg-accept');
    const empNegRejectId = e.target.getAttribute('data-emp-neg-reject');
    const chatWorkerId = e.target.getAttribute('data-chat-worker');
    const chatGigId = e.target.getAttribute('data-chat-gig');
    const payLockId = e.target.getAttribute('data-pay-lock');
    const payVerifyId = e.target.getAttribute('data-pay-verify');
    const payReleaseId = e.target.getAttribute('data-pay-release');
    const appBox = document.querySelector('[data-employer-apps-feedback]');
    const negBox = document.querySelector('[data-emp-neg-feedback]');
    const payBox = document.querySelector('[data-emp-pay-feedback]');

    if (docId) {
      await window.WorkBridge.apiFetch(`/api/employer/documents/${docId}`, { method: 'DELETE' });
      await refreshEmployerPortal();
    } else if (delGigId) {
      await window.WorkBridge.apiFetch(`/api/employer/gigs/${delGigId}`, { method: 'DELETE' });
      await refreshEmployerPortal();
    } else if (editGigId && editGigForm && editGigCard) {
      const g = employerGigsCache.find((x) => String(x.id) === String(editGigId));
      if (!g) return;
      editGigForm.gigId.value = g.id;
      editGigForm.title.value = g.title;
      editGigForm.status.value = g.status;
      editGigForm.baseWage.value = g.base_wage;
      editGigForm.wageType.value = g.wage_type;
      editGigForm.locationCity.value = g.location_city;
      editGigForm.workersNeeded.value = g.workers_needed;
      editGigForm.requirements.value = (g.requirements || []).map((r) => r.required_skill).join(', ');
      editGigForm.description.value = g.description;
      editGigCard.classList.remove('hidden');
    } else if (viewWorkerId) {
      await viewWorkerDetail(viewWorkerId);
    } else if (shortlistWorkerId && shortlistGigId) {
      try {
        const res = await window.WorkBridge.apiFetch(`/api/gigs/employer/${shortlistGigId}/shortlist`, {
          method: 'POST',
          body: JSON.stringify({ workerId: Number(shortlistWorkerId) }),
        });
        window.WorkBridge.showMessage(appBox, res.message, 'success');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(appBox, err.message, 'error');
      }
    } else if (quickHireWorkerId && quickHireGigId) {
      try {
        const res = await window.WorkBridge.apiFetch('/api/employer/hire', {
          method: 'POST',
          body: JSON.stringify({ gigId: Number(quickHireGigId), workerId: Number(quickHireWorkerId) }),
        });
        window.WorkBridge.showMessage(appBox, res.message, 'success');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(appBox, err.message, 'error');
      }
    } else if (decideAppId && decision) {
      try {
        const res = await window.WorkBridge.apiFetch(`/api/gigs/employer/applications/${decideAppId}/decision`, {
          method: 'POST',
          body: JSON.stringify({ decision }),
        });
        window.WorkBridge.showMessage(appBox, res.message, 'success');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(appBox, err.message, 'error');
      }
    } else if (startNegAppId) {
      try {
        const res = await window.WorkBridge.apiFetch('/api/negotiations/start', {
          method: 'POST',
          body: JSON.stringify({ applicationId: Number(startNegAppId), gigId: Number(negGigId), workerId: Number(negWorkerId) }),
        });
        window.WorkBridge.showMessage(appBox, res.message, 'info');
        await refreshEmployerPortal();
        const negTabBtn = document.querySelector('[data-tab-target="negotiations"]');
        if (negTabBtn) negTabBtn.click();
        if (res.negotiation?.id) await openEmployerNegotiationDetail(res.negotiation.id);
      } catch (err) {
        window.WorkBridge.showMessage(appBox, err.message, 'error');
      }
    } else if (openEmpNegId) {
      await openEmployerNegotiationDetail(openEmpNegId);
    } else if (empNegAcceptId) {
      try {
        const res = await window.WorkBridge.apiFetch(`/api/negotiations/${empNegAcceptId}/accept`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.showMessage(negBox, res.message, 'success');
        await refreshEmployerPortal();
        await openEmployerNegotiationDetail(empNegAcceptId);
      } catch (err) {
        window.WorkBridge.showMessage(negBox, err.message, 'error');
      }
    } else if (empNegRejectId) {
      try {
        const res = await window.WorkBridge.apiFetch(`/api/negotiations/${empNegRejectId}/reject`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.showMessage(negBox, res.message, 'info');
        await refreshEmployerPortal();
        await openEmployerNegotiationDetail(empNegRejectId);
      } catch (err) {
        window.WorkBridge.showMessage(negBox, err.message, 'error');
      }
    } else if (chatWorkerId && employerChatController) {
      await employerChatController.startConversation({
        workerId: Number(chatWorkerId),
        gigId: chatGigId ? Number(chatGigId) : null,
      });
    } else if (payLockId) {
      try {
        const res = await window.WorkBridge.apiFetch(`/api/payments/${payLockId}/lock`, { method: 'POST', body: JSON.stringify({}) });
        window.WorkBridge.showMessage(payBox, res.message, 'success');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(payBox, err.message, 'error');
      }
    } else if (payVerifyId) {
      try {
        const res = await window.WorkBridge.apiFetch(`/api/payments/${payVerifyId}/verify-completion`, { method: 'POST', body: JSON.stringify({}) });
        window.WorkBridge.showMessage(payBox, res.message, 'info');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(payBox, err.message, 'error');
      }
    } else if (payReleaseId) {
      try {
        const res = await window.WorkBridge.apiFetch(`/api/payments/${payReleaseId}/release`, { method: 'POST', body: JSON.stringify({}) });
        window.WorkBridge.showMessage(payBox, res.message, 'success');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(payBox, err.message, 'error');
      }
    }
  });

  const initPayForm = document.querySelector('[data-initiate-payment-form]');
  if (initPayForm) {
    initPayForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = document.querySelector('[data-emp-pay-feedback]');
      const payload = Object.fromEntries(new FormData(initPayForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/payments/initiate', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        initPayForm.reset();
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const genQrForm = document.querySelector('[data-generate-qr-form]');
  if (genQrForm) {
    genQrForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = document.querySelector('[data-emp-att-feedback]');
      const payload = Object.fromEntries(new FormData(genQrForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/attendance/qr/generate', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        if (res.qrToken) renderEmpQrPreview(res.qrToken);
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  document.addEventListener('click', async (e) => {
    const showQrId = e.target.getAttribute('data-show-qr-token');
    const revokeQrId = e.target.getAttribute('data-revoke-qr-token');
    const copyCode = e.target.getAttribute('data-copy-qr-token');
    const fundGigId = e.target.getAttribute('data-fund-gig-escrow');
    const punchOutGigId = e.target.getAttribute('data-quick-punchout-qr');
    const punchOutWorkerId = e.target.getAttribute('data-quick-punchout-worker');
    const quickQrAction = e.target.getAttribute('data-emp-quick-qr');
    const attBox = document.querySelector('[data-emp-att-feedback]');

    if (quickQrAction) {
      const gigSel = document.getElementById('emp-qr-gig');
      const workerSel = document.getElementById('emp-qr-worker');
      const gigId = Number(gigSel?.value || 0);
      const workerId = Number(workerSel?.value || 0);
      if (!gigId || !workerId) {
        window.WorkBridge.showMessage(
          attBox,
          'First hire a worker (under Hire Workers tab) and select both Job & Worker here.',
          'error'
        );
        return;
      }
      try {
        const res = await window.WorkBridge.apiFetch('/api/attendance/qr/generate', {
          method: 'POST',
          body: JSON.stringify({ gigId, workerId, actionType: quickQrAction, ttlMinutes: 30 }),
        });
        window.WorkBridge.showMessage(attBox, res.message, 'success');
        if (res.qrToken) renderEmpQrPreview(res.qrToken);
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(attBox, err.message, 'error');
      }
    } else if (fundGigId) {
      window.WorkBridge.switchTab('payments');
      const rzpGig = document.getElementById('rzp-gig');
      if (rzpGig) rzpGig.value = fundGigId;
    } else if (punchOutGigId) {
      try {
        const res = await window.WorkBridge.apiFetch('/api/attendance/qr/generate', {
          method: 'POST',
          body: JSON.stringify({
            gigId: Number(punchOutGigId),
            workerId: punchOutWorkerId ? Number(punchOutWorkerId) : undefined,
            actionType: 'punch_out',
            ttlMinutes: 30,
          }),
        });
        window.WorkBridge.switchTab('attendance');
        if (res.qrToken) renderEmpQrPreview(res.qrToken);
        window.WorkBridge.showMessage(attBox, res.message, 'success');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(attBox, err.message, 'error');
      }
    } else if (showQrId) {
      const tok = employerQrTokensCache.find((t) => String(t.id) === String(showQrId));
      if (tok) renderEmpQrPreview(tok);
    } else if (revokeQrId) {
      try {
        const res = await window.WorkBridge.apiFetch(`/api/attendance/qr/${revokeQrId}/revoke`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.showMessage(attBox, res.message, 'info');
        await refreshEmployerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(attBox, err.message, 'error');
      }
    } else if (copyCode) {
      try {
        if (navigator.clipboard) await navigator.clipboard.writeText(copyCode);
        window.WorkBridge.showMessage(attBox, `Copied QR token ${copyCode} to clipboard.`, 'success');
      } catch (_) {
        window.WorkBridge.showMessage(attBox, `Token code: ${copyCode}`, 'info');
      }
    }
  });
}

let employerQrTokensCache = [];

function renderEmpQrPreview(tok) {
  const box = document.querySelector('[data-emp-qr-display]');
  if (!box) return;
  if (!tok) {
    box.innerHTML = '<p>Select your Job &amp; Hired Worker on the left, then click <strong>Show Punch-In QR</strong> or <strong>Show Punch-Out QR</strong>.</p>';
    return;
  }
  const serverQrSvg = typeof tok.qr_svg === 'string' && tok.qr_svg.trim().startsWith('<svg') ? tok.qr_svg : '';
  const svgMarkup = serverQrSvg || (window.WorkBridge.renderQrSvg ? window.WorkBridge.renderQrSvg(tok.qr_payload || tok.token_code, 176) : '');
  const barcodeMarkup = window.WorkBridge.renderBarcodeSvg ? window.WorkBridge.renderBarcodeSvg(tok.token_code, 220, 48) : '';
  const chip = tok.token_status === 'active' || !tok.token_status ? 'chip-ok' : tok.token_status === 'used' ? 'chip-muted' : 'chip-danger';
  box.innerHTML = `
    <div class="qr-svg-frame">${svgMarkup}</div>
    <div>
      <strong>${escapeHtml(tok.gig_title || `Gig #${tok.gig_id}`)}</strong>
      <span class="status-chip ${chip}">${escapeHtml((tok.action_type || 'punch_in').replace('_', '-'))}</span>
    </div>
    ${tok.target_worker_name || tok.target_worker_id ? `<div><span class="status-chip chip-ok">👤 For Worker: ${escapeHtml(tok.target_worker_name || `Worker #${tok.target_worker_id}`)}</span></div>` : ''}
    <div class="qr-barcode-wrap">
      ${barcodeMarkup}
      <div class="barcode-code-pill">${escapeHtml(tok.token_code)}</div>
      <small>Worker can scan QR above OR enter this Barcode ID</small>
    </div>
    <div class="card-actions">
      <button class="btn btn-primary btn-sm" type="button" data-copy-qr-token="${escapeHtml(tok.token_code)}">📋 Copy Code (${escapeHtml(tok.token_code)})</button>
    </div>`;
}

function populateQrWorkerOptions(gigId) {
  const workerSel = document.getElementById('emp-qr-worker');
  const gateBox = document.querySelector('[data-emp-qr-hire-gate]');
  if (!workerSel) return;
  const gIdNum = Number(gigId);
  const hiredMap = employerHiredByGig.get(gIdNum);
  const hiredList = hiredMap ? Array.from(hiredMap.values()) : [];

  if (!gIdNum) {
    workerSel.innerHTML = '<option value="">Select gig first</option>';
    if (gateBox) gateBox.className = 'alert alert-info';
    return;
  }

  if (!hiredList.length) {
    workerSel.innerHTML = '<option value="">⚠️ No hired workers on this gig — Hire first</option>';
    if (gateBox) {
      gateBox.className = 'alert alert-error';
      gateBox.innerHTML = '🔒 <strong>Cannot generate QR yet:</strong> No worker is hired for this gig. Go to <strong>Workers, Resume &amp; Hire</strong> -> Inspect worker &amp; click <strong>Confirm &amp; Hire</strong> first.';
    }
  } else {
    workerSel.innerHTML = hiredList
      .map((w) => `<option value="${w.worker_id}">👤 ${escapeHtml(w.full_name)} (Unique QR)</option>`)
      .join('');
    if (gateBox) {
      gateBox.className = 'alert alert-success';
      gateBox.innerHTML = `✅ <strong>${hiredList.length} Hired Worker(s) ready!</strong> Choose worker &amp; generate their unique Attendance QR (only scannable in WorkBridge Worker App).`;
    }
  }
}

function renderEmployerAttendance(attRes, gigs) {
  const tokensEl = document.querySelector('[data-emp-att-tokens]');
  const checkedInEl = document.querySelector('[data-emp-att-checkedin]');
  const compEl = document.querySelector('[data-emp-att-completed]');
  const minEl = document.querySelector('[data-emp-att-minutes]');
  const sum = attRes.summary || {};

  if (tokensEl) tokensEl.textContent = sum.activeTokens || 0;
  if (checkedInEl) checkedInEl.textContent = sum.checkedInNow || 0;
  if (compEl) compEl.textContent = sum.completedShifts || 0;
  if (minEl) minEl.textContent = sum.totalMinutesWorked || 0;

  const gigSel = document.getElementById('emp-qr-gig');
  if (gigSel) {
    const cur = gigSel.value;
    gigSel.innerHTML = '<option value="">Choose a gig</option>';
    (gigs || [])
      .filter((g) => g.status !== 'closed' && g.status !== 'rejected')
      .forEach((g) => {
        const opt = document.createElement('option');
        opt.value = g.id;
        opt.textContent = `${g.title} (${g.location_city || 'Local'})`;
        gigSel.appendChild(opt);
      });
    if (cur) gigSel.value = cur;
    if (!gigSel.value && employerGigsCache.length) {
      const firstOpen = employerGigsCache.find((g) => g.status !== 'closed' && g.status !== 'rejected');
      if (firstOpen) gigSel.value = String(firstOpen.id);
    }
    populateQrWorkerOptions(gigSel.value);
  }

  employerQrTokensCache = attRes.tokens || [];
  const latestActive = employerQrTokensCache.find((t) => t.token_status === 'active') || employerQrTokensCache[0] || null;
  renderEmpQrPreview(latestActive);

  const tokensList = document.querySelector('[data-emp-qr-tokens-list]');
  if (tokensList) {
    if (!employerQrTokensCache.length) {
      tokensList.innerHTML = '<p>No QR attendance tokens generated yet.</p>';
    } else {
      tokensList.innerHTML = employerQrTokensCache
        .map((t) => {
          const chip = t.token_status === 'active' ? 'chip-ok' : t.token_status === 'used' ? 'chip-muted' : 'chip-danger';
          return `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(t.gig_title)} — ${escapeHtml(t.action_type.replace('_', '-'))} <span class="status-chip ${chip}">${escapeHtml(t.token_status)}</span></h4>
                <small>Token: <code>${escapeHtml(t.token_code)}</code> · Expires: ${escapeHtml(new Date(t.expires_at).toLocaleString())}</small>
              </div>
              <div class="card-actions">
                <button class="btn btn-outline btn-sm" type="button" data-show-qr-token="${t.id}">View QR</button>
                ${t.token_status === 'active' ? `<button class="btn btn-danger btn-sm" type="button" data-revoke-qr-token="${t.id}">Revoke</button>` : ''}
              </div>
            </div>`;
        })
        .join('');
    }
  }

  const recBody = document.querySelector('[data-emp-att-records-body]');
  const records = attRes.records || [];
  if (recBody) {
    if (!records.length) {
      recBody.innerHTML = '<tr><td colspan="6">No worker shift attendance records yet.</td></tr>';
    } else {
      recBody.innerHTML = records
        .map((r) => {
          const chip = r.status === 'checked_out' || r.status === 'verified' ? 'chip-ok' : r.status === 'checked_in' ? 'chip-pending' : 'chip-danger';
          return `
            <tr>
              <td>${escapeHtml(r.worker_name)}</td>
              <td>${escapeHtml(r.gig_title)}</td>
              <td>${escapeHtml(r.punch_in_at ? new Date(r.punch_in_at).toLocaleString() : '-')}</td>
              <td>${escapeHtml(r.punch_out_at ? new Date(r.punch_out_at).toLocaleString() : 'Active')}</td>
              <td>${escapeHtml(r.actual_minutes ?? 0)} min</td>
              <td><span class="status-chip ${chip}">${escapeHtml(r.status.replace('_', ' '))}</span></td>
            </tr>`;
        })
        .join('');
    }
  }

  const logsBody = document.querySelector('[data-emp-att-logs-body]');
  const logs = attRes.logs || [];
  if (logsBody) {
    if (!logs.length) {
      logsBody.innerHTML = '<tr><td colspan="5">No attendance logs yet.</td></tr>';
    } else {
      logsBody.innerHTML = logs
        .map((l) => {
          const chip = l.event_type === 'invalid_attempt' ? 'chip-danger' : l.event_type === 'punch_out' || l.event_type === 'punch_in' ? 'chip-ok' : 'chip-muted';
          return `
            <tr>
              <td><span class="status-chip ${chip}">${escapeHtml(l.event_type.replace(/_/g, ' '))}</span></td>
              <td>${escapeHtml(l.gig_title || '-')}</td>
              <td>${escapeHtml(l.worker_name || 'System')}</td>
              <td>${escapeHtml(l.details)}</td>
              <td>${escapeHtml(l.created_at ? new Date(l.created_at).toLocaleString() : 'Just now')}</td>
            </tr>`;
        })
        .join('');
    }
  }
}

let employerShiftsListenersBound = false;

function renderEmployerShifts(shiftsRes) {
  const activeEl = document.querySelector('[data-emp-sh-active]');
  const pendingEl = document.querySelector('[data-emp-sh-pending]');
  const eligEl = document.querySelector('[data-emp-sh-eligible]');
  const paidEl = document.querySelector('[data-emp-sh-paid]');
  const sum = shiftsRes.summary || {};
  const shifts = shiftsRes.shifts || [];
  const payouts = shiftsRes.payoutRecords || [];

  if (activeEl) activeEl.textContent = sum.activeShifts || 0;
  if (pendingEl) pendingEl.textContent = sum.pendingConfirmation || 0;
  if (eligEl) eligEl.textContent = sum.eligiblePayouts || 0;
  if (paidEl) paidEl.textContent = `₹${sum.totalPaidAmount || 0}`;

  const list = document.querySelector('[data-emp-shifts-list]');
  if (list) {
    if (!shifts.length) {
      list.innerHTML = '<p>No active or completed shifts yet. Generate a Punch-In QR token for your hired worker to start shift monitoring.</p>';
    } else {
      list.innerHTML = shifts
        .map((s) => {
          const isActive = s.status === 'active';
          const chip = s.status === 'confirmed' ? 'chip-ok' : s.status === 'completed' ? 'chip-pending' : 'chip-muted';
          const canConfirm = s.status === 'completed' && !s.employer_confirmed;
          const canRelease = s.payment_status === 'eligible' && Number(s.release_eligible) === 1;
          return `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(s.worker_name)} — ${escapeHtml(s.gig_title)} <span class="status-chip ${chip}">${escapeHtml(s.status)}</span></h4>
                <small>
                  Punch In: ${escapeHtml(s.punch_in_at ? new Date(s.punch_in_at).toLocaleString() : '-')}
                  ${s.punch_out_at ? ` · Punch Out: ${escapeHtml(new Date(s.punch_out_at).toLocaleString())}` : ''}
                  ${
                    isActive && s.punch_in_at
                      ? ` · Elapsed: <strong data-shift-timer-start="${escapeHtml(s.punch_in_at)}">00:00:00</strong>` +
                        (s.planned_end_at
                          ? ` · <span class="countdown-pill" data-shift-countdown-end="${escapeHtml(s.planned_end_at)}" data-shift-countdown-id="${s.id}">⏳ Calculating...</span>`
                          : '')
                      : ` · Total Hours: ${escapeHtml(s.total_hours || 0)}h (OT: ${escapeHtml(s.overtime_hours || 0)}h)`
                  }
                </small><br>
                <small>
                  Base: ₹${escapeHtml(s.agreed_base_wage || 0)} · OT Pay: ₹${escapeHtml(s.overtime_pay || 0)} · Gross: ₹${escapeHtml(s.gross_wage || 0)} · Net Worker Payout: <strong>₹${escapeHtml(s.net_payout || 0)}</strong>
                </small>
              </div>
              <div class="card-actions">
                ${isActive ? `<button class="btn btn-outline btn-sm" type="button" data-emp-complete-timer="${s.id}">⏰ Simulate Time Done</button>` : ''}
                ${isActive ? `<button class="btn btn-worker btn-sm" type="button" data-quick-punchout-qr="${s.gig_id}" data-quick-punchout-worker="${s.worker_id}">📷 Punch-Out QR</button>` : ''}
                ${
                  canConfirm
                    ? `<input type="number" step="0.25" min="0.1" max="48" value="${escapeHtml(s.total_hours || s.scheduled_hours || 8)}" data-shift-hours-input="${s.id}" style="width:92px;" title="Verified worked hours">` +
                      `<button class="btn btn-primary btn-sm" type="button" data-confirm-shift="${s.id}">Confirm Shift</button>`
                    : ''
                }
                ${canRelease ? `<button class="btn btn-worker btn-sm" type="button" data-release-shift-payout="${s.id}">Release Payout</button>` : ''}
                ${s.status === 'completed' || s.status === 'confirmed' ? `<button class="btn btn-outline btn-sm" type="button" data-emp-quick-nav="ratings">⭐ Rate Worker</button>` : ''}
                ${s.payment_status === 'released' ? '<span class="status-chip chip-ok">Paid</span>' : ''}
              </div>
            </div>`;
        })
        .join('');
    }
  }

  const payBody = document.querySelector('[data-emp-payout-records-body]');
  if (payBody) {
    if (!payouts.length) {
      payBody.innerHTML = '<tr><td colspan="8">No shift payout records released yet.</td></tr>';
    } else {
      payBody.innerHTML = payouts
        .map(
          (p) => `
          <tr>
            <td>${escapeHtml(p.payout_reference)}</td>
            <td>${escapeHtml(p.worker_name)}</td>
            <td>${escapeHtml(p.gig_title)}</td>
            <td>₹${escapeHtml(p.gross_amount)}</td>
            <td>₹${escapeHtml(p.overtime_amount)}</td>
            <td>₹${escapeHtml(p.commission_amount)}</td>
            <td><strong>₹${escapeHtml(p.net_amount)}</strong></td>
            <td><span class="status-chip chip-ok">${escapeHtml(p.status)}</span></td>
          </tr>`
        )
        .join('');
    }
  }

  if (!employerShiftsListenersBound) {
    employerShiftsListenersBound = true;
    document.addEventListener('click', async (e) => {
      const confirmId = e.target.getAttribute('data-confirm-shift');
      const releaseId = e.target.getAttribute('data-release-shift-payout');
      const box = document.querySelector('[data-emp-shift-feedback]');

      if (confirmId) {
        const hrsInput = document.querySelector(`[data-shift-hours-input="${confirmId}"]`);
        const workedHours = hrsInput ? Number(hrsInput.value) : undefined;
        try {
          const res = await window.WorkBridge.apiFetch(`/api/shifts/${confirmId}/confirm`, {
            method: 'POST',
            body: JSON.stringify({ workedHours }),
          });
          window.WorkBridge.showMessage(box, res.message, 'success');
          await refreshEmployerPortal();
        } catch (err) {
          window.WorkBridge.showMessage(box, err.message, 'error');
        }
      } else if (releaseId) {
        try {
          const res = await window.WorkBridge.apiFetch(`/api/shifts/${releaseId}/release-payout`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          window.WorkBridge.showMessage(box, res.message, 'success');
          await refreshEmployerPortal();
        } catch (err) {
          window.WorkBridge.showMessage(box, err.message, 'error');
        }
      } else if (e.target.getAttribute('data-emp-complete-timer')) {
        const sid = e.target.getAttribute('data-emp-complete-timer');
        try {
          const res = await window.WorkBridge.apiFetch(`/api/attendance/shifts/${sid}/complete-timer`, {
            method: 'POST',
            body: JSON.stringify({}),
          });
          window.WorkBridge.playShiftAlarmBell?.();
          window.WorkBridge.showToast(res.message, 'info');
          document.dispatchEvent(new Event('wb:refreshnotifs'));
          await refreshEmployerPortal();
        } catch (err) {
          window.WorkBridge.showToast(err.message, 'error');
        }
      }
    });
  }

  if (window.WorkBridge.startShiftTimers) window.WorkBridge.startShiftTimers();
}

function renderEmployerRatings(ratingsRes, attRes = {}) {
  const sum = ratingsRes?.receivedSummary || { totalReviews: 0, avgStarRating: 0, avgReturnRating: 0, returnPercent: 0 };
  const received = ratingsRes?.receivedRatings || [];
  const given = ratingsRes?.givenRatings || [];
  const pending = ratingsRes?.pendingToRate || [];
  const completedAtt = (attRes?.records || []).filter((r) => ['checked_out', 'verified'].includes(r.status));

  const starsEl = document.querySelector('[data-emp-my-stars]');
  const revEl = document.querySelector('[data-emp-my-reviews-count]');
  const retEl = document.querySelector('[data-emp-my-return]');
  const retSubEl = document.querySelector('[data-emp-my-return-sub]');
  const givenEl = document.querySelector('[data-emp-given-count]');

  if (starsEl) starsEl.textContent = `⭐ ${sum.avgStarRating || '0.0'}`;
  if (revEl) revEl.textContent = `${sum.totalReviews} worker review(s)`;
  if (retEl) retEl.textContent = `🔁 ${sum.returnPercent || 0}%`;
  if (retSubEl) retSubEl.textContent = `Workers would work again (${sum.avgReturnRating || 0}/5)`;
  if (givenEl) givenEl.textContent = String(given.length);

  const pendingBox = document.querySelector('[data-emp-home-pending-ratings]');
  const pendingText = document.querySelector('[data-emp-home-pending-text]');
  if (pendingBox) {
    if (pending.length) {
      pendingBox.classList.remove('hidden');
      if (pendingText) {
        pendingText.textContent = `Thank you for completing "${pending[0].gig_title}" with ${pending[0].worker_name}! Leave a Star & Return Rating now.`;
      }
    } else {
      pendingBox.classList.add('hidden');
    }
  }

  const sel = document.getElementById('emp-rate-gig-select');
  if (sel) {
    const optsMap = new Map();
    pending.forEach((p) => {
      const k = `${p.gig_id}:${p.worker_id}`;
      optsMap.set(k, `🆕 ${p.worker_name} — ${p.gig_title} (${p.punch_out_at ? 'Shift Complete' : 'Hired — Ready to Rate'})`);
    });
    completedAtt.forEach((r) => {
      const k = `${r.gig_id}:${r.worker_id}`;
      if (!optsMap.has(k)) optsMap.set(k, `✅ ${r.worker_name} — ${r.gig_title} (Update Rating)`);
    });
    employerHiredByGig.forEach((wMap, gigId) => {
      const gTitle = employerGigsCache.find((g) => Number(g.id) === Number(gigId))?.title || `Gig #${gigId}`;
      wMap.forEach((w, wId) => {
        const k = `${gigId}:${wId}`;
        if (!optsMap.has(k)) optsMap.set(k, `👤 ${w.full_name} — ${gTitle} (Hired)`);
      });
    });
    const entries = Array.from(optsMap.entries());
    sel.innerHTML = entries.length
      ? entries.map(([k, label]) => `<option value="${escapeHtml(k)}">${escapeHtml(label)}</option>`).join('')
      : '<option value="">No hired workers yet — click Hire Workers first</option>';
    if (entries.length) sel.value = entries[0][0];
  }

  const givList = document.querySelector('[data-emp-given-ratings-list]');
  if (givList) {
    givList.innerHTML = given.length
      ? given
          .map(
            (r) => `
          <div class="item-row">
            <div>
              <strong>${escapeHtml(r.worker_name)}</strong> · ${escapeHtml(r.gig_title)}<br>
              <small>You gave: ⭐ ${escapeHtml(r.star_rating)}/5 Stars · 🔁 Return: ${escapeHtml(r.return_rating)}/5 (${Number(r.would_return) === 1 ? 'Would Re-Hire 👍' : 'No Re-Hire 👎'})</small>
              ${r.review_text ? `<p style="margin:4px 0 0;"><small>"${escapeHtml(r.review_text)}"</small></p>` : ''}
            </div>
          </div>`
          )
          .join('')
      : '<small>No worker ratings submitted yet.</small>';
  }

  const recList = document.querySelector('[data-emp-received-ratings-list]');
  if (recList) {
    recList.innerHTML = received.length
      ? received
          .map(
            (r) => `
          <div class="item-row">
            <div>
              <strong>${escapeHtml(r.worker_name)}</strong> · ${escapeHtml(r.gig_title)}<br>
              <small>⭐ ${escapeHtml(r.star_rating)}/5 Stars · 🔁 Return: ${escapeHtml(r.return_rating)}/5 (${Number(r.would_return) === 1 ? 'Would Work Again 👍' : 'No Return 👎'})</small>
              ${r.review_text ? `<p style="margin:4px 0 0;"><small>"${escapeHtml(r.review_text)}"</small></p>` : ''}
            </div>
          </div>`
          )
          .join('')
      : '<small>No worker reviews received yet.</small>';
  }
}
