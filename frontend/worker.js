let recordedSkillVideoBlob = null;
let recordedSkillVideoDuration = 40;
let skillMediaStream = null;
let skillMediaRecorder = null;
let skillTimerInterval = null;
let qrCameraStream = null;
let qrScanTimer = null;
let workerBotCtx = {};
let activePresetCategory = 'semi_skilled';
let cachedOpenGigs = [];
let homeFilterCat = '';

const SKILL_PRESETS = {
  unskilled: [
    'Helper / Assistant',
    'Housekeeping & Cleaning',
    'Dog Walking',
    'Packing & Loading',
    'Local Errands',
    'Garden Care',
  ],
  semi_skilled: [
    'Bridal Makeup Artist',
    'Bike Delivery Rider',
    'Kitchen Helper & Cooking',
    'Cafe & Barista Service',
    'Retail Cashier',
    'Personal Driver',
  ],
  skilled: [
    'Electrician',
    'Plumber',
    'Carpenter',
    'AC & Appliance Repair',
    'Painter & Wall Finish',
    'Welding & Fabrication',
  ],
  online_freelancing: [
    'Data Entry & Excel',
    'Canva Graphic Design',
    'Video & Reels Editing',
    'Social Media Help',
    'Online Tutoring',
    'Customer Chat Support',
  ],
};

document.addEventListener('DOMContentLoaded', () => {
  window.WorkBridge.initDashboard('worker', async (user) => {
    window.WorkBridge.initChatWidget(user);
    if (window.WorkBridge.renderVlogFeedWidget) {
      window.WorkBridge.renderVlogFeedWidget(user);
    }
    if (window.WorkBridgeChatbot?.initWorkerChatbot) {
      window.WorkBridgeChatbot.initWorkerChatbot(() => workerBotCtx);
    }
    await refreshWorkerPortal();
    bindWorkerForms();
  });
});

function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initialsFrom(nameOrEmail) {
  const parts = String(nameOrEmail || 'WB').trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'WB';
}

function setAvatarImages(photoPath, displayName) {
  const initials = initialsFrom(displayName);
  [
    ['[data-sidebar-avatar-img]', '[data-sidebar-avatar-initials]'],
    ['[data-main-avatar-img]', '[data-main-avatar-initials]'],
  ].forEach(([imgSel, initSel]) => {
    const img = document.querySelector(imgSel);
    const init = document.querySelector(initSel);
    if (!img || !init) return;
    init.textContent = initials;
    if (photoPath) {
      img.src = photoPath;
      img.classList.remove('hidden');
      init.classList.add('hidden');
    } else {
      img.classList.add('hidden');
      init.classList.remove('hidden');
    }
  });
}

async function refreshWorkerPortal() {
  const [profileRes, overviewRes, historyRes, earningsRes, walletRes, kycRes, catsRes, gigsRes, appsRes, negsRes, payHistRes, attHistRes, shiftsRes, ratingsRes] = await Promise.all([
    window.WorkBridge.apiFetch('/api/worker/profile'),
    window.WorkBridge.apiFetch('/api/worker/overview'),
    window.WorkBridge.apiFetch('/api/worker/jobs/history'),
    window.WorkBridge.apiFetch('/api/worker/earnings'),
    window.WorkBridge.apiFetch('/api/payments/worker/wallet').catch(() => ({})),
    window.WorkBridge.apiFetch('/api/kyc/status'),
    window.WorkBridge.apiFetch('/api/gigs/categories'),
    window.WorkBridge.apiFetch('/api/gigs'),
    window.WorkBridge.apiFetch('/api/gigs/my-applications'),
    window.WorkBridge.apiFetch('/api/negotiations'),
    window.WorkBridge.apiFetch('/api/payments/worker/history'),
    window.WorkBridge.apiFetch('/api/attendance/worker/history'),
    window.WorkBridge.apiFetch('/api/shifts/worker'),
    window.WorkBridge.apiFetch('/api/ratings/my').catch(() => ({})),
  ]);

  const { user, worker, profile, availability, skills, skillVideos, payoutMethod, wallet, ratingSummary, education, experience, documents } = profileRes;

  const displayName = worker.full_name || user.email;
  const nameEl = document.querySelector('[data-user-display-name]');
  const emailEl = document.querySelector('[data-user-email]');
  const phoneEl = document.querySelector('[data-user-phone]');
  const bioPrevEl = document.querySelector('[data-user-bio-preview]');
  const ratingPillEl = document.querySelector('[data-user-rating-pill]');
  if (nameEl) nameEl.textContent = displayName;
  if (emailEl) emailEl.textContent = user.email;
  if (phoneEl) phoneEl.textContent = user.phone ? `📞 ${user.phone}` : '';
  if (bioPrevEl) {
    bioPrevEl.textContent = profile.bio ? profile.bio : `Trade: ${worker.primary_skill || 'Add bio & trade in My Profile'}`;
  }
  const rSum = ratingsRes?.receivedSummary || ratingSummary || { avgStarRating: 0, returnPercent: 0, totalReviews: 0 };
  if (ratingPillEl) {
    ratingPillEl.className = `status-chip ${rSum.totalReviews > 0 ? 'chip-ok' : 'chip-pending'}`;
    ratingPillEl.textContent =
      rSum.totalReviews > 0
        ? `⭐ ${rSum.avgStarRating}/5 · 🔁 ${rSum.returnPercent}% Return`
        : '⭐ New · 🔁 Return --';
  }
  setAvatarImages(profile.profile_photo_path, displayName);

  const kycBadge = document.querySelector('[data-kyc-badge]');
  if (kycBadge) kycBadge.textContent = `KYC: ${String(worker.kyc_status || 'not_submitted').replace('_', ' ')}`;

  const kycText = document.querySelector('[data-kyc-status-text]');
  const kycRejectionBox = document.querySelector('[data-worker-kyc-rejection]');
  const kycMeta = document.querySelector('[data-worker-kyc-meta]');
  const submission = kycRes?.submission || null;

  const aadhNameInput = document.querySelector('[data-aadhaar-name]');
  const aadhPhoneInput = document.querySelector('[data-aadhaar-phone]');
  if (aadhNameInput && !aadhNameInput.value) aadhNameInput.value = worker.full_name || '';
  if (aadhPhoneInput && !aadhPhoneInput.value) aadhPhoneInput.value = user.phone || '';

  if (kycText) {
    kycText.textContent =
      worker.kyc_status === 'approved'
        ? `✅ Aadhaar Verified${worker.ai_kyc_confidence ? ` by AI (${worker.ai_kyc_confidence}% match)` : ''}${worker.aadhaar_last4 ? ` · Card ending ${worker.aadhaar_last4}` : ''}.`
        : worker.kyc_status === 'pending'
          ? `Aadhaar uploaded & queued for verification.${worker.ai_kyc_notes ? ` (${worker.ai_kyc_notes})` : ''}`
          : worker.kyc_status === 'rejected'
            ? 'Previous verification was rejected. Upload a clear Aadhaar card image below.'
            : 'Verify your Aadhaar Card below in 5 seconds with AI (Resumes & Videos need NO KYC wait).';
  }
  if (kycRejectionBox) {
    if (worker.kyc_status === 'rejected' && submission?.rejection_reason) {
      kycRejectionBox.textContent = `Rejection reason: ${submission.rejection_reason}`;
      kycRejectionBox.classList.remove('hidden');
    } else {
      kycRejectionBox.classList.add('hidden');
    }
  }
  if (kycMeta) {
    kycMeta.textContent = submission
      ? `Submission #${submission.id} · Status: ${submission.status} · Resubmissions: ${submission.resubmission_count || 0}`
      : 'No KYC submission created yet.';
  }
  renderWorkerKycLogs(kycRes?.logs || []);

  const availBadge = document.querySelector('[data-availability-badge]');
  if (availBadge) availBadge.textContent = `Availability: ${worker.availability_status || 'available'}`;

  // Overview stats & checklist
  const compEl = document.querySelector('[data-stat-completion]');
  const appsEl = document.querySelector('[data-stat-apps]');
  const earnEl = document.querySelector('[data-stat-earnings]');
  const walletStatEl = document.querySelector('[data-stat-wallet]');
  const statRatingEl = document.querySelector('[data-stat-rating]');
  const compBar = document.querySelector('[data-completion-bar]');
  const summaryEl = document.querySelector('[data-worker-summary]');
  const checklistEl = document.querySelector('[data-profile-checklist]');

  const activeWallet = walletRes?.wallet || wallet || {};
  if (compEl) compEl.textContent = `${overviewRes.summary.profileCompletion}%`;
  if (appsEl) appsEl.textContent = overviewRes.summary.activeApplications;
  if (earnEl) earnEl.textContent = `₹${overviewRes.summary.totalEarnings}`;
  if (walletStatEl) walletStatEl.textContent = `₹${Number(activeWallet.available_balance || 0)}`;
  if (statRatingEl) {
    statRatingEl.textContent = rSum.totalReviews > 0 ? `⭐ ${rSum.avgStarRating} · ${rSum.returnPercent}%` : '⭐ New';
  }
  if (compBar) compBar.style.width = `${overviewRes.summary.profileCompletion}%`;
  if (summaryEl) {
    summaryEl.textContent = `Primary skill: ${worker.primary_skill || 'Not set'} · Skills used: ${skills.length}/3 · Skill videos: ${(skillVideos || []).length} · Documents: ${documents.length}.`;
  }
  if (checklistEl) {
    checklistEl.innerHTML = (overviewRes.checklist || [])
      .map((item) => `<li>${item.done ? '✅' : '⬜'} ${escapeHtml(item.label)}</li>`)
      .join('');
  }

  workerBotCtx = {
    walletBalance: Number(activeWallet.available_balance || 0),
    skillsCount: skills.length,
    kycStatus: worker.kyc_status,
    avgStarRating: rSum.avgStarRating,
    returnPercent: rSum.returnPercent,
  };

  const userMode = profile?.user_mode || 'worker';
  document.querySelectorAll('[data-set-user-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-set-user-mode') === userMode);
  });

  populatePersonalForm(user, worker, profile);
  populateAvailabilityForm(availability);
  renderSkills(skills);
  renderSkillPresets(skills);
  renderSkillVideos(skillVideos || []);
  renderEducation(education);
  renderExperience(experience);
  renderDocuments(documents, profile.resume_path);
  renderJobHistory(historyRes);
  renderEarnings(payHistRes || earningsRes);
  renderWalletAndPayoutMethod(walletRes?.wallet ? walletRes : { wallet, payoutMethod, pendingInEscrow: payHistRes?.summary?.pendingPayouts || 0, withdrawals: [] });
  populateGigCategories(catsRes?.categories || []);
  cachedOpenGigs = gigsRes?.gigs || [];
  renderHomeGigsPreview();
  renderAvailableGigs(cachedOpenGigs);
  renderMyApplications(appsRes?.applications || []);
  populateWorkerNegGigs(cachedOpenGigs);
  renderWorkerNegotiations(negsRes?.negotiations || [], negsRes?.agreements || []);
  renderWorkerAttendance(attHistRes || {}, payHistRes || {});
  renderWorkerShifts(shiftsRes || {});
  renderWorkerRatings(ratingsRes || {}, attHistRes || {});
}

function populatePersonalForm(user, worker, profile) {
  const form = document.querySelector('[data-worker-profile-form]');
  if (!form) return;
  form.fullName.value = worker.full_name || '';
  form.phone.value = user.phone || '';
  form.primarySkill.value = worker.primary_skill || '';
  form.dateOfBirth.value = profile.date_of_birth ? String(profile.date_of_birth).slice(0, 10) : '';
  form.gender.value = profile.gender || '';
  form.address.value = profile.address || '';
  form.city.value = profile.city || worker.city || '';
  form.state.value = profile.state || '';
  form.pincode.value = profile.pincode || '';
  form.hourlyRateMin.value = profile.hourly_rate_min ?? '';
  form.dailyRateMin.value = profile.daily_rate_min ?? '';
  form.bio.value = profile.bio || '';
}

function populateAvailabilityForm(availability) {
  const form = document.querySelector('[data-availability-form]');
  if (!form || !availability) return;
  form.isAvailable.checked = Boolean(availability.is_available);
  form.preferredShift.value = availability.preferred_shift || 'flexible';
  form.daysAvailable.value = availability.days_available || 'Mon,Tue,Wed,Thu,Fri,Sat';
  form.notes.value = availability.notes || '';
}

function renderSkills(skills) {
  const limitBadge = document.querySelector('[data-skill-limit-badge]');
  const meter = document.querySelector('[data-skill-slot-meter]');
  const addBtn = document.querySelector('[data-add-skill-btn]');
  const count = skills.length;

  if (limitBadge) {
    limitBadge.textContent = `${count} / 3 Skills Used`;
  }
  if (addBtn) {
    addBtn.disabled = count >= 3;
    addBtn.textContent = count >= 3 ? 'Max 3 Skills Reached (Remove 1 to Swap)' : `Add Skill (${count}/3)`;
  }
  if (meter) {
    meter.innerHTML = [0, 1, 2]
      .map((idx) => {
        const s = skills[idx];
        if (s) {
          return `
            <div class="skill-slot-pill filled">
              <span><strong>${idx + 1}. ${escapeHtml(s.skill_name)}</strong></span>
              <button class="btn btn-outline btn-sm" type="button" data-delete-skill="${s.id}" style="padding:3px 8px;">✕</button>
            </div>`;
        }
        return `<div class="skill-slot-pill"><span>Slot ${idx + 1}: Empty</span><small>Available</small></div>`;
      })
      .join('');
  }

  const container = document.querySelector('[data-skills-list]');
  if (!container) return;
  if (!skills.length) {
    container.innerHTML = '<p>No skills added yet. Tap a preset skill above or upload a 30s–1m skill video!</p>';
    return;
  }
  container.innerHTML = skills
    .map(
      (s) => `
      <div class="item-row">
        <div>
          <h4>${escapeHtml(s.skill_name)}</h4>
          <small>Level: ${escapeHtml(s.proficiency_level)} · ${escapeHtml(s.years_experience)} yrs experience</small>
        </div>
        <button class="btn btn-outline btn-sm" type="button" data-delete-skill="${s.id}">Remove</button>
      </div>`
    )
    .join('');
}

function renderSkillPresets(skills = []) {
  const chipsWrap = document.querySelector('[data-skill-preset-chips]');
  if (!chipsWrap) return;
  const existingSet = new Set((skills || []).map((s) => String(s.skill_name || '').trim().toLowerCase()));
  const options = SKILL_PRESETS[activePresetCategory] || SKILL_PRESETS.semi_skilled;
  chipsWrap.innerHTML = options
    .map((name) => {
      const isAdded = existingSet.has(name.toLowerCase());
      return `<button class="skill-preset-chip ${isAdded ? 'selected' : ''}" type="button" data-add-preset-skill="${escapeHtml(name)}">${isAdded ? '✅ ' : '+ '}${escapeHtml(name)}</button>`;
    })
    .join('');
}

function renderHomeGigsPreview() {
  const box = document.querySelector('[data-home-gigs-preview]');
  if (!box) return;
  let filtered = cachedOpenGigs || [];
  if (homeFilterCat === 'instant') {
    filtered = filtered.filter((g) => Number(g.is_instant) === 1);
  } else if (homeFilterCat) {
    filtered = filtered.filter((g) => g.core_category === homeFilterCat);
  }
  const slice = filtered.slice(0, 4);
  if (!slice.length) {
    box.innerHTML = '<p>No matching gigs right now. Try "All Jobs" or tap Find Work.</p>';
    return;
  }
  box.innerHTML = slice
    .map((g) => {
      const instantBadge = Number(g.is_instant) === 1 ? '<span class="urgent-badge">⚡ URGENT</span>' : '';
      const modeBadge = g.work_mode === 'online' ? '<span class="mode-badge">💻 Online</span>' : '<span class="mode-badge">📍 Local</span>';
      const ratingTxt =
        Number(g.employer_reviews_count || 0) > 0
          ? `⭐ ${g.employer_star_rating}/5 · 🔁 ${g.employer_return_percent}% Return`
          : '⭐ New Employer';
      return `
        <div class="item-row">
          <div>
            <h4>${escapeHtml(g.title)} ${instantBadge} ${modeBadge}</h4>
            <small>🏢 ${escapeHtml(g.company_name)} (${ratingTxt}) · ${escapeHtml(g.location_city)} · <strong>₹${escapeHtml(g.base_wage)}/${escapeHtml(g.wage_type)}</strong></small>
          </div>
          <button class="btn btn-worker btn-sm" type="button" data-home-open-gig="${g.id}">View &amp; Apply</button>
        </div>`;
    })
    .join('');
}

function renderSkillVideos(videos) {
  const list = document.querySelector('[data-skill-videos-list]');
  if (!list) return;
  if (!videos.length) {
    list.innerHTML = '<p>No 30s–1m skill video uploaded yet.</p>';
    return;
  }
  list.innerHTML = videos
    .map((v) => {
      const kws = (v.extracted_keywords || [])
        .map((k) => `<span class="keyword-chip">#${escapeHtml(k)}</span>`)
        .join('');
      return `
        <div class="vlog-card">
          <div class="vlog-header">
            <div>
              <strong>🎥 ${escapeHtml(v.title)}</strong>
              <span class="status-chip chip-ok">${escapeHtml(v.duration_seconds)}s</span>
              <span class="mode-badge">${escapeHtml(String(v.core_category || '').replace(/_/g, ' '))}</span>
            </div>
            <button class="btn btn-outline btn-sm" type="button" data-delete-skill-video="${v.id}">Remove</button>
          </div>
          ${v.description ? `<p style="margin:0;">${escapeHtml(v.description)}</p>` : ''}
          <video class="vlog-media" controls preload="metadata" src="${escapeHtml(v.video_path)}"></video>
          <div class="keyword-chips">${kws || '<small>No keywords extracted</small>'}</div>
        </div>`;
    })
    .join('');
}

function renderEducation(items) {
  const container = document.querySelector('[data-education-list]');
  if (!container) return;
  if (!items.length) {
    container.innerHTML = '<p>No education records added yet.</p>';
    return;
  }
  container.innerHTML = items
    .map(
      (e) => `
      <div class="item-row">
        <div>
          <h4>${escapeHtml(e.qualification)} — ${escapeHtml(e.institution)}</h4>
          <small>${escapeHtml(e.field_of_study || 'General')} (${escapeHtml(e.start_year || '?')} – ${escapeHtml(e.end_year || '?')})</small>
        </div>
        <button class="btn btn-outline btn-sm" type="button" data-delete-education="${e.id}">Remove</button>
      </div>`
    )
    .join('');
}

function renderExperience(items) {
  const container = document.querySelector('[data-experience-list]');
  if (!container) return;
  if (!items.length) {
    container.innerHTML = '<p>No work experience added yet.</p>';
    return;
  }
  container.innerHTML = items
    .map(
      (x) => `
      <div class="item-row">
        <div>
          <h4>${escapeHtml(x.job_title)} @ ${escapeHtml(x.company_name)}</h4>
          <small>${x.start_date ? escapeHtml(String(x.start_date).slice(0, 10)) : 'Start N/A'} – ${x.is_current ? 'Present' : x.end_date ? escapeHtml(String(x.end_date).slice(0, 10)) : 'End N/A'}</small>
          ${x.description ? `<p>${escapeHtml(x.description)}</p>` : ''}
        </div>
        <button class="btn btn-outline btn-sm" type="button" data-delete-experience="${x.id}">Remove</button>
      </div>`
    )
    .join('');
}

function renderDocuments(docs, resumePath) {
  const resumeLabel = document.querySelector('[data-current-resume]');
  if (resumeLabel) {
    resumeLabel.innerHTML = resumePath
      ? `Current resume: <a href="${escapeHtml(resumePath)}" target="_blank" rel="noopener">View uploaded resume</a>`
      : 'No resume uploaded yet.';
  }

  const tbody = document.querySelector('[data-documents-body]');
  if (!tbody) return;
  if (!docs.length) {
    tbody.innerHTML = '<tr><td colspan="5">No documents uploaded yet.</td></tr>';
    return;
  }

  tbody.innerHTML = docs
    .map((d) => {
      const chipClass =
        d.status === 'approved' ? 'chip-ok' : d.status === 'rejected' ? 'chip-danger' : 'chip-pending';
      return `
        <tr>
          <td>${escapeHtml(d.document_type.replace('_', ' '))}</td>
          <td>${escapeHtml(d.document_name)}</td>
          <td>${escapeHtml(d.document_number_masked || '—')}</td>
          <td><span class="status-chip ${chipClass}">${escapeHtml(d.status)}</span></td>
          <td>
            <a class="btn btn-outline btn-sm" href="${escapeHtml(d.file_path)}" target="_blank" rel="noopener">View</a>
            <button class="btn btn-outline btn-sm" type="button" data-delete-doc="${d.id}">Delete</button>
          </td>
        </tr>`;
    })
    .join('');
}

function renderWorkerKycLogs(logs) {
  const tbody = document.querySelector('[data-worker-kyc-logs]');
  if (!tbody) return;
  if (!logs.length) {
    tbody.innerHTML = '<tr><td colspan="3">No KYC verification history yet.</td></tr>';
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

function populateGigCategories(categories) {
  const sel = document.getElementById('gs-cat');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">All Categories</option>';
  categories.forEach((c) => {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = c.name;
    sel.appendChild(opt);
  });
  if (current) sel.value = current;
}

function renderAvailableGigs(gigs) {
  const list = document.querySelector('[data-available-gigs-list]');
  if (!list) return;
  if (!gigs.length) {
    list.innerHTML = '<p>No open gigs match your search filters.</p>';
    return;
  }

  list.innerHTML = gigs
    .map((g) => {
      const reqSkills = (g.requirements || []).map((r) => escapeHtml(r.required_skill)).join(', ');
      const matchBadge =
        g.match_score !== undefined
          ? `<span class="status-chip chip-ok">${escapeHtml(g.match_score)}% match</span>`
          : '';
      const instantBadge = Number(g.is_instant) === 1
        ? `<span class="urgent-badge">⚡ URGENT · ${escapeHtml(g.urgency_minutes || 30)}m</span>`
        : '';
      const modeBadge =
        g.work_mode === 'online'
          ? '<span class="mode-badge">💻 Online</span>'
          : '<span class="mode-badge">📍 Physical</span>';
      const durBadge = g.duration_tag ? `<span class="status-chip chip-muted">${escapeHtml(g.duration_tag)}</span>` : '';
      const engBadge = g.engagement_type ? `<span class="status-chip chip-muted">${escapeHtml(String(g.engagement_type).replace('_', '-'))}</span>` : '';
      const employerText = g.contact_name
        ? `${escapeHtml(g.contact_name)} (${escapeHtml(g.company_name || '')})`
        : escapeHtml(g.company_name || '');
      const empRatingBadge =
        Number(g.employer_reviews_count || 0) > 0
          ? `<span class="status-chip chip-ok">⭐ ${escapeHtml(g.employer_star_rating)} · 🔁 ${escapeHtml(g.employer_return_percent)}% Return</span>`
          : '<span class="status-chip chip-muted">⭐ New Employer</span>';
      return `
        <div class="item-row">
          <div>
            <h4>${escapeHtml(g.title)} ${instantBadge} ${matchBadge}</h4>
            <div class="filter-chip-row" style="margin:4px 0;">
              ${modeBadge} ${durBadge} ${engBadge} ${empRatingBadge}
            </div>
            <small>🏢 ${employerText} · ${escapeHtml(g.category_name || 'General')} · ${escapeHtml(g.location_city)} · <strong>₹${escapeHtml(g.base_wage)}/${escapeHtml(g.wage_type)}</strong></small>
            ${reqSkills ? `<p><small>Skills: ${reqSkills}</small></p>` : ''}
          </div>
          <button class="btn btn-worker btn-sm" type="button" data-view-gig="${g.id}">View &amp; Apply</button>
        </div>`;
    })
    .join('');
}

function renderMyApplications(apps) {
  const tbody = document.querySelector('[data-my-apps-body]');
  if (!tbody) return;
  if (!apps.length) {
    tbody.innerHTML = '<tr><td colspan="6">No applications submitted yet.</td></tr>';
    return;
  }
  tbody.innerHTML = apps
    .map((a) => {
      const chip =
        a.status === 'accepted'
          ? 'chip-ok'
          : a.status === 'rejected'
            ? 'chip-danger'
            : a.status === 'withdrawn'
              ? 'chip-muted'
              : 'chip-pending';
      const canWithdraw = !['withdrawn', 'rejected'].includes(a.status);
      return `
        <tr>
          <td>${escapeHtml(a.gig_title)}</td>
          <td>${escapeHtml(a.company_name)}</td>
          <td>${escapeHtml(a.location_city)}</td>
          <td>₹${escapeHtml(a.expected_wage || a.base_wage)}/${escapeHtml(a.wage_type)}</td>
          <td><span class="status-chip ${chip}">${escapeHtml(a.status)}</span></td>
          <td>${canWithdraw ? `<button class="btn btn-outline btn-sm" type="button" data-withdraw-app="${a.id}">Withdraw</button>` : '—'}</td>
        </tr>`;
    })
    .join('');
}

async function openGigDetails(gigId) {
  const panel = document.querySelector('[data-gig-detail-panel]');
  if (!panel) return;
  try {
    const res = await window.WorkBridge.apiFetch(`/api/gigs/${gigId}`);
    const g = res.gig;
    const reqs = (g.requirements || []).map((r) => escapeHtml(r.required_skill)).join(', ') || 'None specified';
    panel.innerHTML = `
      <div class="stack-gap">
        <div>
          <h4>${escapeHtml(g.title)}</h4>
          <small>${escapeHtml(g.company_name)} (${escapeHtml(g.employer_verification)}) · ${Number(g.employer_reviews_count || 0) > 0 ? `⭐ ${escapeHtml(g.employer_star_rating)}/5 · 🔁 ${escapeHtml(g.employer_return_percent)}% Return` : '⭐ New Employer'} · ${escapeHtml(g.location_city)} ${g.location_area ? `· ${escapeHtml(g.location_area)}` : ''}</small>
        </div>
        <p>${escapeHtml(g.description)}</p>
        <p><strong>Base Wage:</strong> ₹${escapeHtml(g.base_wage)} / ${escapeHtml(g.wage_type)} · <strong>Workers Needed:</strong> ${escapeHtml(g.workers_needed)}</p>
        <p><strong>Required Skills:</strong> ${reqs}</p>
        <form data-apply-gig-form="${g.id}">
          <div class="alert hidden" data-apply-gig-feedback></div>
          <div class="form-group">
            <label for="apply-wage-${g.id}">Expected Wage (₹)</label>
            <input id="apply-wage-${g.id}" name="expectedWage" type="number" min="1" value="${escapeHtml(g.base_wage)}">
          </div>
          <div class="form-group">
            <label for="apply-note-${g.id}">Short Note to Employer</label>
            <textarea id="apply-note-${g.id}" name="coverNote" placeholder="Mention your relevant shift experience..."></textarea>
          </div>
          <button class="btn btn-worker btn-block" type="submit">Apply for This Gig</button>
        </form>
      </div>`;

    const applyForm = panel.querySelector(`[data-apply-gig-form="${g.id}"]`);
    if (applyForm) {
      applyForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const box = applyForm.querySelector('[data-apply-gig-feedback]');
        const payload = Object.fromEntries(new FormData(applyForm).entries());
        try {
          const applyRes = await window.WorkBridge.apiFetch(`/api/gigs/${g.id}/apply`, {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          window.WorkBridge.showMessage(box, applyRes.message, 'success');
          await refreshWorkerPortal();
        } catch (err) {
          window.WorkBridge.showMessage(box, err.message, 'error');
        }
      });
    }
  } catch (err) {
    panel.innerHTML = `<p>${escapeHtml(err.message)}</p>`;
  }
}

function populateWorkerNegGigs(gigs) {
  const sel = document.getElementById('wn-gig');
  if (!sel) return;
  const current = sel.value;
  sel.innerHTML = '<option value="">Choose an open gig</option>';
  gigs.forEach((g) => {
    const opt = document.createElement('option');
    opt.value = g.id;
    opt.textContent = `${g.title} (Base ₹${g.base_wage}/${g.wage_type})`;
    sel.appendChild(opt);
  });
  if (current) sel.value = current;
}

function renderWorkerNegotiations(negotiations, agreements) {
  const list = document.querySelector('[data-worker-negs-list]');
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
                <h4>${escapeHtml(n.gig_title)} <span class="status-chip ${chip}">${escapeHtml(n.status)}</span></h4>
                <small>${escapeHtml(n.company_name)} · Base: ₹${escapeHtml(n.base_wage)} · Current Offer: ₹${escapeHtml(n.current_offer)}${n.agreed_wage ? ` · Agreed: ₹${escapeHtml(n.agreed_wage)}` : ''}</small>
              </div>
              <button class="btn btn-outline btn-sm" type="button" data-open-worker-neg="${n.id}">View Thread</button>
            </div>`;
        })
        .join('');
    }
  }

  const tbody = document.querySelector('[data-worker-agreements-body]');
  if (tbody) {
    if (!agreements.length) {
      tbody.innerHTML = '<tr><td colspan="4">No finalized wage agreements yet.</td></tr>';
    } else {
      tbody.innerHTML = agreements
        .map(
          (a) =>
            `<tr><td>${escapeHtml(a.gig_title)}</td><td>${escapeHtml(a.company_name)}</td><td>₹${escapeHtml(a.final_wage)}/${escapeHtml(a.wage_type)}</td><td><span class="status-chip chip-ok">${escapeHtml(a.status)}</span></td></tr>`
        )
        .join('');
    }
  }
}

async function openWorkerNegotiationDetail(negId) {
  const panel = document.querySelector('[data-worker-neg-detail]');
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
    const canAct = ['open', 'countered'].includes(n.status) && n.last_actor_role === 'employer';
    const canCounter = ['open', 'countered'].includes(n.status);

    panel.innerHTML = `
      <div class="stack-gap">
        <div>
          <h4>${escapeHtml(n.gig_title)} (${escapeHtml(n.status)})</h4>
          <small>Base: ₹${escapeHtml(n.base_wage)} · Current Offer: ₹${escapeHtml(n.current_offer)}${res.agreement ? ` · Final Agreement: ₹${escapeHtml(res.agreement.final_wage)}` : ''}</small>
        </div>
        <ul class="checklist">${offersHtml}</ul>
        <div>${msgsHtml || '<small>No notes yet.</small>'}</div>
        ${
          canAct
            ? `<div class="card-actions">
                <button class="btn btn-worker btn-sm" type="button" data-worker-neg-accept="${n.id}">Accept ₹${escapeHtml(n.current_offer)}</button>
                <button class="btn btn-outline btn-sm" type="button" data-worker-neg-reject="${n.id}">Reject Offer</button>
              </div>`
            : ''
        }
        ${
          canCounter
            ? `<form data-worker-counter-form="${n.id}">
                <div class="form-row">
                  <div class="form-group">
                    <label for="wc-amt-${n.id}">New Wage Request (₹)</label>
                    <input id="wc-amt-${n.id}" name="amount" type="number" min="1" required>
                  </div>
                  <div class="form-group">
                    <label for="wc-msg-${n.id}">Note</label>
                    <input id="wc-msg-${n.id}" name="message" type="text" placeholder="Optional">
                  </div>
                </div>
                <button class="btn btn-primary btn-sm" type="submit">Send Wage Request</button>
              </form>`
            : ''
        }
      </div>`;

    const counterForm = panel.querySelector(`[data-worker-counter-form="${n.id}"]`);
    if (counterForm) {
      counterForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const box = document.querySelector('[data-worker-neg-feedback]');
        const payload = Object.fromEntries(new FormData(counterForm).entries());
        try {
          const offerRes = await window.WorkBridge.apiFetch(`/api/negotiations/${n.id}/offer`, {
            method: 'POST',
            body: JSON.stringify({ ...payload, offerType: 'request' }),
          });
          window.WorkBridge.showMessage(box, offerRes.message, 'success');
          await refreshWorkerPortal();
          await openWorkerNegotiationDetail(n.id);
        } catch (err) {
          window.WorkBridge.showMessage(box, err.message, 'error');
        }
      });
    }
  } catch (err) {
    panel.innerHTML = `<p>${escapeHtml(err.message)}</p>`;
  }
}

function renderJobHistory(res) {
  const note = document.querySelector('[data-job-history-note]');
  const body = document.querySelector('[data-job-history-body]');
  if (note) note.textContent = res.note || '';
  if (!body) return;
  if (!res.jobs || !res.jobs.length) {
    body.innerHTML = '<tr><td colspan="5">No job applications or completed shifts yet.</td></tr>';
    return;
  }
  body.innerHTML = res.jobs
    .map(
      (j) =>
        `<tr><td>${escapeHtml(j.title)}</td><td>${escapeHtml(j.company)}</td><td>₹${escapeHtml(j.wage)}</td><td>${escapeHtml(j.status)}</td><td>${escapeHtml(j.date)}</td></tr>`
    )
    .join('');
}

function renderEarnings(res) {
  const totalEl = document.querySelector('[data-earn-total]');
  const pendingEl = document.querySelector('[data-earn-pending]');
  const countEl = document.querySelector('[data-earn-count]');
  const noteEl = document.querySelector('[data-earnings-note]');
  const bodyEl = document.querySelector('[data-earnings-body]');
  const txBody = document.querySelector('[data-worker-transactions-body]');

  if (totalEl) totalEl.textContent = `₹${res.summary?.totalEarnings || 0}`;
  if (pendingEl) pendingEl.textContent = `₹${res.summary?.pendingPayouts || 0}`;
  if (countEl) countEl.textContent = res.summary?.completedPayouts || 0;
  if (noteEl) {
    noteEl.textContent =
      res.note ||
      (res.payouts?.length ? 'Live payouts and escrow releases.' : 'Earnings populate once an employer initiates escrow payment.');
  }

  if (bodyEl) {
    if (!res.payouts || !res.payouts.length) {
      bodyEl.innerHTML = '<tr><td colspan="6">No payouts recorded yet.</td></tr>';
    } else {
      bodyEl.innerHTML = res.payouts
        .map((p) => {
          const chip = p.status === 'paid' ? 'chip-ok' : p.status === 'eligible' ? 'chip-pending' : 'chip-muted';
          return `
            <tr>
              <td>${escapeHtml(p.payment_reference)}</td>
              <td>${escapeHtml(p.gig_title)} (${escapeHtml(p.company_name || '')})</td>
              <td>₹${escapeHtml(p.gross_amount)}</td>
              <td>₹${escapeHtml(p.commission_amount)}</td>
              <td><strong>₹${escapeHtml(p.net_amount)}</strong></td>
              <td><span class="status-chip ${chip}">${escapeHtml(p.status)}</span></td>
            </tr>`;
        })
        .join('');
    }
  }

  if (txBody) {
    const txs = res.transactions || [];
    if (!txs.length) {
      txBody.innerHTML = '<tr><td colspan="5">No financial transactions recorded yet.</td></tr>';
    } else {
      txBody.innerHTML = txs
        .map(
          (t) => `
          <tr>
            <td>${escapeHtml(t.entry_type.replace(/_/g, ' '))}</td>
            <td><span class="status-chip ${t.direction === 'credit' ? 'chip-ok' : 'chip-muted'}">${escapeHtml(t.direction)}</span></td>
            <td>₹${escapeHtml(t.amount)}</td>
            <td>${escapeHtml(t.description)}</td>
            <td>${escapeHtml(t.created_at ? new Date(t.created_at).toLocaleString() : 'Just now')}</td>
          </tr>`
        )
        .join('');
    }
  }
}

function renderWalletAndPayoutMethod(data) {
  const wallet = data?.wallet || {};
  const method = data?.payoutMethod || {};
  const withdrawals = data?.withdrawals || [];
  const pendingEscrow = Number(data?.pendingInEscrow || 0);

  const balEl = document.querySelector('[data-wallet-balance]');
  const badgeEl = document.querySelector('[data-payout-method-badge]');
  const sumEl = document.querySelector('[data-payout-method-summary]');
  const form = document.querySelector('[data-payout-method-form]');
  const wList = document.querySelector('[data-withdrawals-list]');

  if (balEl) balEl.textContent = `₹${Number(wallet.available_balance || 0)}`;
  const pendEl = document.querySelector('[data-earn-pending]');
  if (pendEl && pendingEscrow >= 0) pendEl.textContent = `₹${pendingEscrow}`;

  const isReady = method.payout_status && method.payout_status !== 'not_configured';
  if (badgeEl) {
    badgeEl.className = `status-chip ${isReady ? 'chip-ok' : 'chip-pending'}`;
    badgeEl.textContent = isReady
      ? method.method_type === 'upi'
        ? `Ready (${method.upi_id})`
        : `Ready (${method.account_number_masked})`
      : 'Not Set Up';
  }
  if (sumEl) {
    sumEl.textContent = isReady
      ? method.method_type === 'upi'
        ? `Automatic QR payouts will credit your Wallet and can transfer anytime to UPI: ${method.upi_id}.`
        : `Automatic QR payouts will credit your Wallet and can transfer anytime to ${method.bank_name || 'Bank'} (${method.account_number_masked}).`
      : 'Add your UPI ID or Bank Account so escrow payouts reach you smoothly after Punch-Out.';
  }

  if (form && method.method_type) {
    form.methodType.value = method.method_type;
    togglePayoutMethodFields(method.method_type);
    if (method.upi_id && form.upiId) form.upiId.value = method.upi_id;
    if (method.account_holder_name && form.accountHolderName) form.accountHolderName.value = method.account_holder_name;
    if (method.bank_name && form.bankName) form.bankName.value = method.bank_name;
    if (method.ifsc_code && form.ifscCode) form.ifscCode.value = method.ifsc_code;
  }

  if (wList) {
    wList.innerHTML = withdrawals.length
      ? withdrawals
          .map(
            (w) => `
          <div class="item-row">
            <div>
              <strong>₹${escapeHtml(w.amount)} → ${escapeHtml(w.destination_masked)}</strong><br>
              <small>${escapeHtml(w.reference_code)} · ${escapeHtml(new Date(w.created_at).toLocaleString())}</small>
            </div>
            <span class="status-chip chip-ok">${escapeHtml(w.status)}</span>
          </div>`
          )
          .join('')
      : '<small>No withdrawals yet.</small>';
  }
}

function togglePayoutMethodFields(type) {
  const upiGrp = document.querySelector('[data-pm-upi-group]');
  const bankGrp = document.querySelector('[data-pm-bank-group]');
  if (upiGrp) upiGrp.classList.toggle('hidden', type === 'bank_account');
  if (bankGrp) bankGrp.classList.toggle('hidden', type !== 'bank_account');
}

function bindWorkerForms() {
  const photoForm = document.querySelector('[data-photo-form]');
  if (photoForm) {
    photoForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = photoForm.querySelector('[data-photo-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/upload/photo', {
          method: 'POST',
          body: new FormData(photoForm),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        photoForm.reset();
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const profForm = document.querySelector('[data-worker-profile-form]');
  if (profForm) {
    profForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = profForm.querySelector('[data-worker-profile-feedback]');
      const payload = Object.fromEntries(new FormData(profForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/profile', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const skillForm = document.querySelector('[data-skill-form]');
  if (skillForm) {
    skillForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = skillForm.querySelector('[data-skill-feedback]');
      const payload = Object.fromEntries(new FormData(skillForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/skills', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        skillForm.reset();
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const eduForm = document.querySelector('[data-education-form]');
  if (eduForm) {
    eduForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = eduForm.querySelector('[data-education-feedback]');
      const payload = Object.fromEntries(new FormData(eduForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/education', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        eduForm.reset();
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const expForm = document.querySelector('[data-experience-form]');
  if (expForm) {
    expForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = expForm.querySelector('[data-experience-feedback]');
      const fd = new FormData(expForm);
      const payload = Object.fromEntries(fd.entries());
      payload.isCurrent = Boolean(fd.get('isCurrent'));
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/experience', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        expForm.reset();
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const govForm = document.querySelector('[data-gov-id-form]');
  if (govForm) {
    govForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = govForm.querySelector('[data-gov-id-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/upload/gov-id', {
          method: 'POST',
          body: new FormData(govForm),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        govForm.reset();
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const aadhAiForm = document.querySelector('[data-aadhaar-ai-form]');
  if (aadhAiForm) {
    aadhAiForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = aadhAiForm.querySelector('[data-aadhaar-ai-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/aadhaar/ai-verify', {
          method: 'POST',
          body: new FormData(aadhAiForm),
        });
        window.WorkBridge.showMessage(box, res.message, res.autoApproved ? 'success' : 'info');
        document.dispatchEvent(new Event('wb:refreshnotifs'));
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const resumeForm = document.querySelector('[data-resume-form]');
  if (resumeForm) {
    resumeForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = resumeForm.querySelector('[data-resume-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/upload/resume', {
          method: 'POST',
          body: new FormData(resumeForm),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        resumeForm.reset();
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const availForm = document.querySelector('[data-availability-form]');
  if (availForm) {
    availForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = availForm.querySelector('[data-availability-feedback]');
      const fd = new FormData(availForm);
      const payload = {
        isAvailable: Boolean(fd.get('isAvailable')),
        preferredShift: fd.get('preferredShift'),
        daysAvailable: fd.get('daysAvailable'),
        notes: fd.get('notes'),
      };
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/availability', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  document.addEventListener('click', async (e) => {
    const skillId = e.target.getAttribute('data-delete-skill');
    const eduId = e.target.getAttribute('data-delete-education');
    const expId = e.target.getAttribute('data-delete-experience');
    const docId = e.target.getAttribute('data-delete-doc');
    const delSkillVideoId = e.target.getAttribute('data-delete-skill-video');
    const viewGigId = e.target.getAttribute('data-view-gig');
    const withdrawAppId = e.target.getAttribute('data-withdraw-app');
    const openNegId = e.target.getAttribute('data-open-worker-neg');
    const acceptNegId = e.target.getAttribute('data-worker-neg-accept');
    const rejectNegId = e.target.getAttribute('data-worker-neg-reject');

    if (skillId) {
      await window.WorkBridge.apiFetch(`/api/worker/skills/${skillId}`, { method: 'DELETE' });
      await refreshWorkerPortal();
    } else if (eduId) {
      await window.WorkBridge.apiFetch(`/api/worker/education/${eduId}`, { method: 'DELETE' });
      await refreshWorkerPortal();
    } else if (expId) {
      await window.WorkBridge.apiFetch(`/api/worker/experience/${expId}`, { method: 'DELETE' });
      await refreshWorkerPortal();
    } else if (docId) {
      await window.WorkBridge.apiFetch(`/api/worker/documents/${docId}`, { method: 'DELETE' });
      await refreshWorkerPortal();
    } else if (delSkillVideoId) {
      await window.WorkBridge.apiFetch(`/api/worker/skill-video/${delSkillVideoId}`, { method: 'DELETE' });
      window.WorkBridge.showToast('Skill video removed.', 'info');
      await refreshWorkerPortal();
    } else if (viewGigId) {
      await openGigDetails(viewGigId);
    } else if (openNegId) {
      await openWorkerNegotiationDetail(openNegId);
    } else if (acceptNegId) {
      const box = document.querySelector('[data-worker-neg-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch(`/api/negotiations/${acceptNegId}/accept`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        await refreshWorkerPortal();
        await openWorkerNegotiationDetail(acceptNegId);
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    } else if (rejectNegId) {
      const box = document.querySelector('[data-worker-neg-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch(`/api/negotiations/${rejectNegId}/reject`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.showMessage(box, res.message, 'info');
        await refreshWorkerPortal();
        await openWorkerNegotiationDetail(rejectNegId);
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    } else if (withdrawAppId) {
      const box = document.querySelector('[data-my-apps-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch(`/api/gigs/applications/${withdrawAppId}/withdraw`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.showMessage(box, res.message, 'info');
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    } else if (e.target.getAttribute('data-complete-shift-timer')) {
      const shiftId = e.target.getAttribute('data-complete-shift-timer');
      try {
        const res = await window.WorkBridge.apiFetch(`/api/attendance/shifts/${shiftId}/complete-timer`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        window.WorkBridge.playShiftAlarmBell?.();
        window.WorkBridge.showToast(res.message, 'info');
        document.dispatchEvent(new Event('wb:refreshnotifs'));
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showToast(err.message, 'error');
      }
    }
  });

  const gigSearchForm = document.querySelector('[data-gig-search-form]');
  const runGigSearch = async () => {
    if (!gigSearchForm) return;
    const box = document.querySelector('[data-gig-search-feedback]');
    const params = new URLSearchParams();
    new FormData(gigSearchForm).forEach((val, key) => {
      if (String(val).trim()) params.set(key, String(val).trim());
    });
    try {
      const res = await window.WorkBridge.apiFetch(`/api/gigs?${params.toString()}`);
      renderAvailableGigs(res.gigs || []);
      window.WorkBridge.showMessage(box, `Found ${res.gigs.length} gig(s).`, 'info');
    } catch (err) {
      window.WorkBridge.showMessage(box, err.message, 'error');
    }
  };

  if (gigSearchForm) {
    gigSearchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await runGigSearch();
    });
  }

  // Phase 14 & 16 Quick Nav + Visual Filter Chips + Home Gigs Preview + 1-Tap Skill Presets
  document.querySelectorAll('[data-quick-nav]').forEach((tile) => {
    tile.addEventListener('click', () => {
      window.WorkBridge.switchTab(tile.getAttribute('data-quick-nav'));
    });
  });

  document.querySelectorAll('[data-quick-scanner-launch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.WorkBridge.switchTab('attendance');
      document.querySelector('[data-start-qr-camera]')?.focus();
    });
  });

  document.querySelectorAll('[data-home-cat]').forEach((chip) => {
    chip.addEventListener('click', () => {
      homeFilterCat = chip.getAttribute('data-home-cat') || '';
      document.querySelectorAll('[data-home-cat]').forEach((c) => c.classList.toggle('active', c === chip));
      renderHomeGigsPreview();
    });
  });

  document.addEventListener('click', async (ev) => {
    const homeOpenId = ev.target.closest('[data-home-open-gig]')?.getAttribute('data-home-open-gig');
    if (homeOpenId) {
      window.WorkBridge.switchTab('gigs');
      await openGigDetails(homeOpenId);
      return;
    }

    const presetCatBtn = ev.target.closest('[data-skill-preset-cat]');
    if (presetCatBtn) {
      activePresetCategory = presetCatBtn.getAttribute('data-skill-preset-cat') || 'semi_skilled';
      document.querySelectorAll('[data-skill-preset-cat]').forEach((b) => b.classList.toggle('active', b === presetCatBtn));
      const prof = await window.WorkBridge.apiFetch('/api/worker/profile').catch(() => ({ skills: [] }));
      renderSkillPresets(prof.skills || []);
      return;
    }

    const addPresetSkill = ev.target.closest('[data-add-preset-skill]')?.getAttribute('data-add-preset-skill');
    if (addPresetSkill) {
      const box = document.querySelector('[data-skill-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/skills', {
          method: 'POST',
          body: JSON.stringify({ skillName: addPresetSkill, proficiencyLevel: 'intermediate', yearsExperience: 1 }),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
      return;
    }

    const starPick = ev.target.closest('[data-pick-star]');
    if (starPick) {
      const val = starPick.getAttribute('data-pick-star');
      const hidden = document.querySelector('[data-star-rating-input]');
      if (hidden) hidden.value = val;
      document.querySelectorAll('[data-pick-star]').forEach((b) => {
        b.classList.toggle('active', Number(b.getAttribute('data-pick-star')) <= Number(val));
      });
      return;
    }

    const retPick = ev.target.closest('[data-pick-return]');
    if (retPick) {
      const val = retPick.getAttribute('data-pick-return');
      const hidden = document.querySelector('[data-return-rating-input]');
      if (hidden) hidden.value = val;
      document.querySelectorAll('[data-pick-return]').forEach((b) => {
        b.classList.toggle('active', Number(b.getAttribute('data-pick-return')) === Number(val));
      });
      const wrSel = document.getElementById('rate-would-return');
      if (wrSel) wrSel.value = Number(val) >= 3 ? '1' : '0';
    }
  });

  const rateForm = document.querySelector('[data-submit-rating-form]');
  if (rateForm) {
    rateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = document.querySelector('[data-rating-feedback]');
      const fd = new FormData(rateForm);
      try {
        const res = await window.WorkBridge.apiFetch('/api/ratings', {
          method: 'POST',
          body: JSON.stringify({
            gigId: Number(fd.get('gigId')),
            starRating: Number(fd.get('starRating') || 5),
            returnRating: Number(fd.get('returnRating') || 5),
            wouldReturn: fd.get('wouldReturn') === '1',
            reviewText: String(fd.get('reviewText') || '').trim(),
          }),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        rateForm.reviewText.value = '';
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const quickInstantBtn = document.querySelector('[data-quick-instant-gigs]');
  if (quickInstantBtn && gigSearchForm) {
    quickInstantBtn.addEventListener('click', async () => {
      window.WorkBridge.switchTab('gigs');
      gigSearchForm.isInstant.value = '1';
      document.querySelector('[data-filter-instant]')?.classList.add('active');
      await runGigSearch();
    });
  }

  document.querySelectorAll('[data-set-user-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mode = btn.getAttribute('data-set-user-mode');
      try {
        await window.WorkBridge.apiFetch('/api/worker/profile', {
          method: 'PUT',
          body: JSON.stringify({ userMode: mode }),
        });
        document.querySelectorAll('[data-set-user-mode]').forEach((b) => b.classList.toggle('active', b === btn));
        window.WorkBridge.showToast(`Profile mode switched to ${mode}.`, 'success');
      } catch (_) {}
    });
  });

  document.querySelectorAll('[data-filter-core-cat]').forEach((card) => {
    card.addEventListener('click', async () => {
      if (!gigSearchForm) return;
      const val = card.getAttribute('data-filter-core-cat');
      const next = gigSearchForm.coreCategory.value === val ? '' : val;
      gigSearchForm.coreCategory.value = next;
      document.querySelectorAll('[data-filter-core-cat]').forEach((c) => c.classList.toggle('active', c.getAttribute('data-filter-core-cat') === next));
      await runGigSearch();
    });
  });

  document.querySelectorAll('[data-filter-work-mode]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      if (!gigSearchForm) return;
      const val = chip.getAttribute('data-filter-work-mode') || '';
      gigSearchForm.workMode.value = val;
      document.querySelectorAll('[data-filter-work-mode]').forEach((c) => c.classList.toggle('active', c === chip));
      await runGigSearch();
    });
  });

  document.querySelectorAll('[data-filter-duration]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      if (!gigSearchForm) return;
      const val = chip.getAttribute('data-filter-duration');
      const next = gigSearchForm.durationTag.value === val ? '' : val;
      gigSearchForm.durationTag.value = next;
      document.querySelectorAll('[data-filter-duration]').forEach((c) => c.classList.toggle('active', c.getAttribute('data-filter-duration') === next));
      await runGigSearch();
    });
  });

  document.querySelectorAll('[data-filter-engagement]').forEach((chip) => {
    chip.addEventListener('click', async () => {
      if (!gigSearchForm) return;
      const val = chip.getAttribute('data-filter-engagement');
      const next = gigSearchForm.engagementType.value === val ? '' : val;
      gigSearchForm.engagementType.value = next;
      document.querySelectorAll('[data-filter-engagement]').forEach((c) => c.classList.toggle('active', c.getAttribute('data-filter-engagement') === next));
      await runGigSearch();
    });
  });

  const instantChip = document.querySelector('[data-filter-instant]');
  if (instantChip && gigSearchForm) {
    instantChip.addEventListener('click', async () => {
      const next = gigSearchForm.isInstant.value === '1' ? '' : '1';
      gigSearchForm.isInstant.value = next;
      instantChip.classList.toggle('active', next === '1');
      await runGigSearch();
    });
  }

  const resetGigFiltersBtn = document.querySelector('[data-reset-gig-filters]');
  if (resetGigFiltersBtn && gigSearchForm) {
    resetGigFiltersBtn.addEventListener('click', async () => {
      gigSearchForm.reset();
      gigSearchForm.coreCategory.value = '';
      gigSearchForm.workMode.value = '';
      gigSearchForm.durationTag.value = '';
      gigSearchForm.engagementType.value = '';
      gigSearchForm.isInstant.value = '';
      document.querySelectorAll('[data-filter-core-cat], [data-filter-duration], [data-filter-engagement], [data-filter-instant]').forEach((el) => el.classList.remove('active'));
      document.querySelectorAll('[data-filter-work-mode]').forEach((c) => c.classList.toggle('active', c.getAttribute('data-filter-work-mode') === ''));
      await runGigSearch();
    });
  }

  // Phase 15: 30s-60s Skill Video Recording & File Upload
  const svForm = document.querySelector('[data-skill-video-form]');
  const svFile = document.getElementById('sv-file');
  const svDuration = document.getElementById('sv-duration');
  const startRecBtn = document.querySelector('[data-start-camera-rec]');
  const stopRecBtn = document.querySelector('[data-stop-camera-rec]');
  const resetRecBtn = document.querySelector('[data-reset-camera-rec]');
  const recPreview = document.querySelector('[data-video-recorder-preview]');
  const recPlayback = document.querySelector('[data-video-recorded-playback]');
  const timerFill = document.querySelector('[data-video-timer-fill]');
  const timerLabel = document.querySelector('[data-video-timer-label]');
  const svBox = document.querySelector('[data-skill-video-feedback]');

  if (svFile && svDuration) {
    svFile.addEventListener('change', () => {
      const file = svFile.files?.[0];
      if (!file) return;
      recordedSkillVideoBlob = null;
      const tmp = document.createElement('video');
      tmp.preload = 'metadata';
      tmp.onloadedmetadata = () => {
        URL.revokeObjectURL(tmp.src);
        const secs = Math.round(tmp.duration || 0);
        if (secs > 0) {
          svDuration.value = secs;
          if (secs < 30 || secs > 60) {
            window.WorkBridge.showMessage(svBox, `Video is ${secs}s. Please pick a 30s – 1 minute (30–60s) clip.`, 'error');
          } else {
            window.WorkBridge.showMessage(svBox, `Great! ${secs}s video ready to upload.`, 'success');
          }
        }
      };
      tmp.src = URL.createObjectURL(file);
    });
  }

  const stopCameraTracks = () => {
    if (skillTimerInterval) { clearInterval(skillTimerInterval); skillTimerInterval = null; }
    if (skillMediaStream) { skillMediaStream.getTracks().forEach((t) => t.stop()); skillMediaStream = null; }
  };

  if (startRecBtn) {
    startRecBtn.addEventListener('click', async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        window.WorkBridge.showMessage(svBox, 'Camera recording is not supported in this browser — upload a 30s–1m video file below.', 'info');
        return;
      }
      try {
        recordedSkillVideoBlob = null;
        skillMediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        recPreview.srcObject = skillMediaStream;
        recPreview.classList.remove('hidden');
        recPlayback.classList.add('hidden');
        await recPreview.play();

        const chunks = [];
        skillMediaRecorder = new MediaRecorder(skillMediaStream);
        skillMediaRecorder.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
        const startedAt = Date.now();
        skillMediaRecorder.onstop = () => {
          const elapsed = Math.round((Date.now() - startedAt) / 1000);
          recordedSkillVideoDuration = elapsed;
          if (svDuration) svDuration.value = elapsed;
          recordedSkillVideoBlob = new Blob(chunks, { type: skillMediaRecorder.mimeType || 'video/webm' });
          recPlayback.src = URL.createObjectURL(recordedSkillVideoBlob);
          recPreview.classList.add('hidden');
          recPlayback.classList.remove('hidden');
          resetRecBtn.classList.remove('hidden');
          stopCameraTracks();
          if (elapsed < 30 || elapsed > 60) {
            window.WorkBridge.showMessage(svBox, `Recorded ${elapsed}s. Target is 30s – 1 minute before saving.`, 'info');
          } else {
            window.WorkBridge.showMessage(svBox, `Recorded ${elapsed}s skill video! Click Save below.`, 'success');
          }
        };
        skillMediaRecorder.start();
        startRecBtn.classList.add('hidden');
        stopRecBtn.classList.remove('hidden');

        skillTimerInterval = setInterval(() => {
          const sec = Math.min(60, Math.floor((Date.now() - startedAt) / 1000));
          if (timerFill) timerFill.style.width = `${Math.round((sec / 60) * 100)}%`;
          if (timerLabel) {
            timerLabel.textContent = `00:${String(sec).padStart(2, '0')} / 01:00 ${sec >= 30 ? '✅ Ready (30s–1m)' : '(Keep going to 30s...)'}`;
          }
          if (sec >= 60 && skillMediaRecorder?.state === 'recording') {
            skillMediaRecorder.stop();
            stopRecBtn.classList.add('hidden');
            startRecBtn.classList.remove('hidden');
          }
        }, 250);
      } catch (err) {
        window.WorkBridge.showMessage(svBox, `Camera access blocked: ${err.message}. You can upload a 30s–1m file below.`, 'error');
      }
    });
  }

  if (stopRecBtn) {
    stopRecBtn.addEventListener('click', () => {
      if (skillMediaRecorder?.state === 'recording') skillMediaRecorder.stop();
      stopRecBtn.classList.add('hidden');
      startRecBtn.classList.remove('hidden');
    });
  }

  if (resetRecBtn) {
    resetRecBtn.addEventListener('click', () => {
      recordedSkillVideoBlob = null;
      recPlayback.classList.add('hidden');
      resetRecBtn.classList.add('hidden');
      if (timerFill) timerFill.style.width = '0%';
      if (timerLabel) timerLabel.textContent = '00:00 / 01:00 (Target: 30s – 1 min)';
    });
  }

  if (svForm) {
    svForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(svForm);
      if (recordedSkillVideoBlob && (!svFile?.files || !svFile.files.length)) {
        fd.set('video', recordedSkillVideoBlob, `skill-demo-${Date.now()}.webm`);
        fd.set('durationSeconds', String(recordedSkillVideoDuration || svDuration.value));
      }
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/skill-video', { method: 'POST', body: fd });
        window.WorkBridge.showMessage(svBox, res.message, 'success');
        svForm.reset();
        recordedSkillVideoBlob = null;
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(svBox, err.message, 'error');
      }
    });
  }

  // Phase 18: Live Camera QR Scanner + Worker Payout Method + Wallet Withdrawal
  const startQrCamBtn = document.querySelector('[data-start-qr-camera]');
  const stopQrCamBtn = document.querySelector('[data-stop-qr-camera]');
  const qrCamVideo = document.querySelector('[data-qr-camera-video]');
  const stopQrCam = () => {
    if (qrScanTimer) { clearInterval(qrScanTimer); qrScanTimer = null; }
    if (qrCameraStream) { qrCameraStream.getTracks().forEach((t) => t.stop()); qrCameraStream = null; }
    if (qrCamVideo) qrCamVideo.classList.add('hidden');
    if (stopQrCamBtn) stopQrCamBtn.classList.add('hidden');
    if (startQrCamBtn) startQrCamBtn.classList.remove('hidden');
  };

  if (startQrCamBtn && qrCamVideo) {
    startQrCamBtn.addEventListener('click', async () => {
      const box = document.querySelector('[data-worker-att-feedback]');
      if (!navigator.mediaDevices?.getUserMedia) {
        window.WorkBridge.showMessage(box, 'Camera not available — paste the QR token below.', 'info');
        return;
      }
      try {
        qrCameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        qrCamVideo.srcObject = qrCameraStream;
        qrCamVideo.classList.remove('hidden');
        await qrCamVideo.play();
        startQrCamBtn.classList.add('hidden');
        stopQrCamBtn.classList.remove('hidden');

        if ('BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          qrScanTimer = setInterval(async () => {
            try {
              const codes = await detector.detect(qrCamVideo);
              if (codes.length && codes[0].rawValue) {
                const tokInput = document.getElementById('wa-token');
                if (tokInput) {
                  tokInput.value = codes[0].rawValue;
                  tokInput.dispatchEvent(new Event('input'));
                }
                stopQrCam();
                window.WorkBridge.showMessage(box, 'QR Code detected! Tap Submit Attendance.', 'success');
              }
            } catch (_) {}
          }, 400);
        } else {
          window.WorkBridge.showMessage(box, 'Camera preview open. If auto-scan is unavailable in this browser, paste the QR token code below.', 'info');
        }
      } catch (err) {
        window.WorkBridge.showMessage(box, `Camera blocked: ${err.message}. Paste the QR token below.`, 'error');
      }
    });
  }
  if (stopQrCamBtn) stopQrCamBtn.addEventListener('click', stopQrCam);

  const pmForm = document.querySelector('[data-payout-method-form]');
  if (pmForm) {
    pmForm.methodType?.addEventListener('change', () => togglePayoutMethodFields(pmForm.methodType.value));
    pmForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = pmForm.querySelector('[data-payout-method-feedback]');
      const payload = Object.fromEntries(new FormData(pmForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/worker/payout-method', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const wdForm = document.querySelector('[data-withdraw-form]');
  if (wdForm) {
    wdForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = wdForm.querySelector('[data-withdraw-feedback]');
      const payload = Object.fromEntries(new FormData(wdForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/payments/worker/withdraw', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        wdForm.reset();
        await refreshWorkerPortal();
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const matchBtn = document.querySelector('[data-load-matched-gigs]');
  if (matchBtn) {
    matchBtn.addEventListener('click', async () => {
      const box = document.querySelector('[data-gig-search-feedback]');
      try {
        const res = await window.WorkBridge.apiFetch('/api/gigs/matches');
        renderAvailableGigs(res.matches || []);
        window.WorkBridge.showMessage(box, `Sorted ${res.matches.length} gig(s) by your skills & availability.`, 'success');
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const startNegForm = document.querySelector('[data-worker-start-neg-form]');
  if (startNegForm) {
    startNegForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = document.querySelector('[data-worker-neg-feedback]');
      const payload = Object.fromEntries(new FormData(startNegForm).entries());
      try {
        const res = await window.WorkBridge.apiFetch('/api/negotiations/start', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        startNegForm.reset();
        await refreshWorkerPortal();
        if (res.negotiation?.id) await openWorkerNegotiationDetail(res.negotiation.id);
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
      }
    });
  }

  const attForm = document.querySelector('[data-worker-attendance-form]');
  if (attForm) {
    document.querySelectorAll('[data-worker-punch-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const actInput = document.getElementById('wa-action');
        if (actInput) actInput.value = btn.getAttribute('data-worker-punch-btn') || 'punch_in';
        if (typeof attForm.requestSubmit === 'function') {
          attForm.requestSubmit();
        } else {
          attForm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
        }
      });
    });

    attForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const box = document.querySelector('[data-worker-att-feedback]');
      const fd = new FormData(attForm);
      const action = fd.get('action') === 'punch_out' ? 'punch-out' : 'punch-in';
      const payload = {
        token: String(fd.get('token') || '').trim(),
        gigId: fd.get('gigId') ? Number(fd.get('gigId')) : null,
        scanSource: 'in_app_scanner',
        notes: String(fd.get('notes') || '').trim() || null,
      };
      try {
        const res = await window.WorkBridge.apiFetch(`/api/attendance/${action}`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        window.WorkBridge.showMessage(box, res.message, 'success');
        attForm.reset();
        document.dispatchEvent(new Event('wb:refreshnotifs'));
        await refreshWorkerPortal();
        if (action === 'punch-out') {
          const tyBanner = document.querySelector('[data-worker-thankyou-banner]');
          const tyText = document.querySelector('[data-worker-thankyou-text]');
          if (tyBanner) {
            tyBanner.classList.remove('hidden');
            if (tyText) tyText.textContent = res.message;
          }
          window.WorkBridge.playShiftAlarmBell?.();
          window.WorkBridge.showToast('🎉 Thank you for completing your work! Please leave a Star & Return Rating.', 'success');
        }
      } catch (err) {
        window.WorkBridge.showMessage(box, err.message, 'error');
        await refreshWorkerPortal();
      }
    });
  }
}

function renderWorkerAttendance(attRes, payHistRes = {}) {
  const assignedEl = document.querySelector('[data-att-assigned]');
  const activeEl = document.querySelector('[data-att-active]');
  const completedEl = document.querySelector('[data-att-completed]');
  const minutesEl = document.querySelector('[data-att-minutes]');
  const sum = attRes.summary || {};

  if (assignedEl) assignedEl.textContent = sum.assignedGigs || 0;
  if (activeEl) activeEl.textContent = sum.activeShifts || 0;
  if (completedEl) completedEl.textContent = sum.completedShifts || 0;
  if (minutesEl) minutesEl.textContent = sum.totalMinutesWorked || 0;

  const stepper = document.querySelector('[data-worker-escrow-stepper]');
  if (stepper) {
    const payouts = payHistRes.payouts || [];
    const hasLocked = payouts.some((p) => ['pending', 'eligible', 'processing'].includes(p.status));
    const hasPaid = payouts.some((p) => p.status === 'paid');
    const isCheckedIn = Number(sum.activeShifts || 0) > 0;
    const isDone = Number(sum.completedShifts || 0) > 0 && hasPaid;
    const steps = [
      { n: 1, label: 'Employer Pre-Pays', done: hasLocked || hasPaid || isCheckedIn },
      { n: 2, label: 'Held in Escrow', done: hasLocked || hasPaid },
      { n: 3, label: 'QR Punch-In', done: isCheckedIn || Number(sum.completedShifts || 0) > 0 },
      { n: 4, label: 'QR Punch-Out & Paid', done: isDone },
    ];
    stepper.innerHTML = steps
      .map(
        (s) =>
          `<div class="escrow-step ${s.done ? 'done' : 'active'}"><span class="escrow-step-num">${s.done ? '✓' : s.n}</span><small>${s.label}</small></div>`
      )
      .join('');
  }

  const activeBanner = document.querySelector('[data-worker-active-checkin]');
  const homeScannerSub = document.querySelector('[data-worker-home-scanner-sub]');
  const actionSelect = document.getElementById('wa-action');
  const activeShifts = attRes.activeShifts || [];
  if (activeBanner) {
    if (activeShifts.length) {
      const cur = activeShifts[0];
      activeBanner.textContent = `Checked In: ${cur.gig_title} (${cur.company_name}) since ${new Date(cur.punch_in_at).toLocaleString()}. Scan Punch-Out QR to finish and release payout.`;
      activeBanner.classList.remove('hidden');
      if (actionSelect) actionSelect.value = 'punch_out';
      if (homeScannerSub) {
        homeScannerSub.textContent = `⏱️ Active shift in progress at ${cur.company_name} (${cur.gig_title}). Scan Punch-Out QR when done to unlock payout!`;
      }
    } else {
      activeBanner.classList.add('hidden');
      if (actionSelect) actionSelect.value = 'punch_in';
    }
  }

  const gigSel = document.querySelector('[data-worker-att-gig]');
  const hiredGigs = attRes.hiredGigs || [];
  if (gigSel) {
    const curVal = gigSel.value;
    gigSel.innerHTML = '<option value="">Auto-detect from QR token</option>';
    hiredGigs.forEach((g) => {
      const opt = document.createElement('option');
      opt.value = g.gig_id;
      opt.textContent = `${g.title} — ${g.company_name}`;
      gigSel.appendChild(opt);
    });
    if (curVal) gigSel.value = curVal;
  }

  const hiredList = document.querySelector('[data-worker-hired-gigs]');
  if (hiredList) {
    if (!hiredGigs.length) {
      hiredList.innerHTML = '<p>No hired shifts assigned yet. Get accepted on a gig or finalize a wage agreement first.</p>';
    } else {
      const activeIds = new Set(activeShifts.map((s) => Number(s.gig_id)));
      hiredList.innerHTML = hiredGigs
        .map((g) => {
          const isChecked = activeIds.has(Number(g.gig_id));
          return `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(g.title)} <span class="status-chip ${isChecked ? 'chip-pending' : 'chip-ok'}">${isChecked ? 'Checked In' : 'Ready for Check-In'}</span></h4>
                <small>${escapeHtml(g.company_name)} · ${escapeHtml(g.location_city || 'Local')} · ${escapeHtml(g.shift_date ? String(g.shift_date).slice(0, 10) : 'Flexible date')} ${escapeHtml(g.start_time || '')}${g.end_time ? `–${escapeHtml(g.end_time)}` : ''}</small>
              </div>
            </div>`;
        })
        .join('');
    }
  }

  const histBody = document.querySelector('[data-worker-att-history-body]');
  const history = attRes.history || [];
  if (histBody) {
    if (!history.length) {
      histBody.innerHTML = '<tr><td colspan="6">No attendance shifts recorded yet.</td></tr>';
    } else {
      histBody.innerHTML = history
        .map((h) => {
          const chip = h.status === 'checked_out' || h.status === 'verified' ? 'chip-ok' : h.status === 'checked_in' ? 'chip-pending' : 'chip-danger';
          return `
            <tr>
              <td>${escapeHtml(h.gig_title)}</td>
              <td>${escapeHtml(h.company_name)}</td>
              <td>${escapeHtml(h.punch_in_at ? new Date(h.punch_in_at).toLocaleString() : '-')}</td>
              <td>${escapeHtml(h.punch_out_at ? new Date(h.punch_out_at).toLocaleString() : 'Active')}</td>
              <td>${escapeHtml(h.actual_minutes ?? 0)} min</td>
              <td><span class="status-chip ${chip}">${escapeHtml(h.status.replace('_', ' '))}</span></td>
            </tr>`;
        })
        .join('');
    }
  }

  const logsBody = document.querySelector('[data-worker-att-logs-body]');
  const logs = attRes.logs || [];
  if (logsBody) {
    if (!logs.length) {
      logsBody.innerHTML = '<tr><td colspan="4">No attendance events logged yet.</td></tr>';
    } else {
      logsBody.innerHTML = logs
        .map((l) => {
          const chip = l.event_type === 'invalid_attempt' ? 'chip-danger' : 'chip-ok';
          return `
            <tr>
              <td><span class="status-chip ${chip}">${escapeHtml(l.event_type.replace(/_/g, ' '))}</span></td>
              <td>${escapeHtml(l.gig_title || '-')}</td>
              <td>${escapeHtml(l.details)}</td>
              <td>${escapeHtml(l.created_at ? new Date(l.created_at).toLocaleString() : 'Just now')}</td>
            </tr>`;
        })
        .join('');
    }
  }
}

function renderWorkerShifts(shiftsRes) {
  const timerEl = document.querySelector('[data-worker-active-timer]');
  const hoursEl = document.querySelector('[data-worker-shift-hours]');
  const eligibleEl = document.querySelector('[data-worker-shift-eligible]');
  const paidEl = document.querySelector('[data-worker-shift-paid]');
  const sum = shiftsRes.summary || {};
  const shifts = shiftsRes.shifts || [];
  const payouts = shiftsRes.payoutRecords || [];

  const activeShift = shifts.find((s) => s.status === 'active');
  const homeTimerCard = document.querySelector('[data-worker-home-timer-card]');
  const homeTimerTitle = document.querySelector('[data-worker-home-timer-title]');
  const homeTimerMeta = document.querySelector('[data-worker-home-timer-meta]');
  const homeSimBtn = document.querySelector('[data-worker-home-sim-btn]');
  if (homeTimerCard) {
    if (activeShift) {
      homeTimerCard.classList.remove('hidden');
      if (homeTimerTitle) homeTimerTitle.textContent = `⏱️ Active Work: ${activeShift.gig_title} (${activeShift.company_name})`;
      if (homeTimerMeta) {
        homeTimerMeta.innerHTML =
          `Elapsed: <strong data-shift-timer-start="${escapeHtml(activeShift.punch_in_at)}">00:00:00</strong>` +
          (activeShift.planned_end_at
            ? ` · <span class="countdown-pill" data-shift-countdown-end="${escapeHtml(activeShift.planned_end_at)}" data-shift-countdown-id="${activeShift.id}">⏳ Calculating...</span>`
            : '');
      }
      if (homeSimBtn) homeSimBtn.setAttribute('data-complete-shift-timer', String(activeShift.id));
    } else {
      homeTimerCard.classList.add('hidden');
    }
  }
  if (timerEl) {
    if (activeShift?.punch_in_at) {
      timerEl.setAttribute('data-shift-timer-start', activeShift.punch_in_at);
    } else {
      timerEl.removeAttribute('data-shift-timer-start');
      timerEl.textContent = '--:--:--';
    }
  }
  if (hoursEl) {
    hoursEl.textContent = `${sum.totalWorkedHours || 0}h` + (Number(sum.totalOvertimeHours) > 0 ? ` (+${sum.totalOvertimeHours}h OT)` : '');
  }
  if (eligibleEl) eligibleEl.textContent = `₹${sum.eligibleAmount || 0}`;
  if (paidEl) paidEl.textContent = `₹${sum.totalPaidAmount || 0}`;

  const list = document.querySelector('[data-worker-shifts-list]');
  if (list) {
    if (!shifts.length) {
      list.innerHTML = '<p>No monitored shifts yet. Punch in with a shift QR code to start your live shift timer.</p>';
    } else {
      list.innerHTML = shifts
        .map((s) => {
          const isActive = s.status === 'active';
          const chip = s.status === 'confirmed' ? 'chip-ok' : s.status === 'completed' ? 'chip-pending' : 'chip-muted';
          const payChip = s.payment_status === 'released' ? 'chip-ok' : s.release_eligible ? 'chip-pending' : 'chip-muted';
          return `
            <div class="item-row">
              <div>
                <h4>${escapeHtml(s.gig_title)} (${escapeHtml(s.company_name)}) <span class="status-chip ${chip}">${escapeHtml(s.status)}</span></h4>
                <small>
                  Punch In: ${escapeHtml(s.punch_in_at ? new Date(s.punch_in_at).toLocaleString() : '-')}
                  ${s.punch_out_at ? ` · Punch Out: ${escapeHtml(new Date(s.punch_out_at).toLocaleString())}` : ''}
                  ${
                    isActive && s.punch_in_at
                      ? ` · Elapsed: <strong data-shift-timer-start="${escapeHtml(s.punch_in_at)}">00:00:00</strong>` +
                        (s.planned_end_at
                          ? ` · <span class="countdown-pill" data-shift-countdown-end="${escapeHtml(s.planned_end_at)}" data-shift-countdown-id="${s.id}">⏳ Calculating...</span>`
                          : '')
                      : ` · Worked: ${escapeHtml(s.total_hours || 0)}h (OT: ${escapeHtml(s.overtime_hours || 0)}h)`
                  }
                </small><br>
                <small>
                  Regular: ₹${escapeHtml(s.regular_pay || 0)} · Overtime: ₹${escapeHtml(s.overtime_pay || 0)} · Net Payout: <strong>₹${escapeHtml(s.net_payout || 0)}</strong>
                  <span class="status-chip ${payChip}">${escapeHtml((s.payment_status || 'pending_shift').replace(/_/g, ' '))}</span>
                </small>
              </div>
              <div class="card-actions">
                ${isActive ? `<button class="btn btn-outline btn-sm" type="button" data-complete-shift-timer="${s.id}">⏰ Simulate Shift Complete</button>` : ''}
                ${s.status === 'completed' || s.status === 'confirmed' ? `<button class="btn btn-worker btn-sm" type="button" data-quick-nav="vlogs">⭐ Rate Employer</button>` : ''}
              </div>
            </div>`;
        })
        .join('');
    }
  }

  const payBody = document.querySelector('[data-worker-payout-records-body]');
  if (payBody) {
    if (!payouts.length) {
      payBody.innerHTML = '<tr><td colspan="7">No shift payouts released yet.</td></tr>';
    } else {
      payBody.innerHTML = payouts
        .map(
          (p) => `
          <tr>
            <td>${escapeHtml(p.payout_reference)}</td>
            <td>${escapeHtml(p.gig_title)} (${escapeHtml(p.company_name)})</td>
            <td>₹${escapeHtml(p.gross_amount)}</td>
            <td>₹${escapeHtml(p.overtime_amount)}</td>
            <td>₹${escapeHtml(p.commission_amount)}</td>
            <td><strong>₹${escapeHtml(p.net_amount)}</strong></td>
            <td>${escapeHtml(p.paid_at ? new Date(p.paid_at).toLocaleString() : 'Paid')}</td>
          </tr>`
        )
        .join('');
    }
  }

  if (window.WorkBridge.startShiftTimers) window.WorkBridge.startShiftTimers();
}

function renderWorkerRatings(ratingsRes, attHistRes = {}) {
  const sum = ratingsRes?.receivedSummary || { totalReviews: 0, avgStarRating: 0, avgReturnRating: 0, returnPercent: 0 };
  const received = ratingsRes?.receivedRatings || [];
  const given = ratingsRes?.givenRatings || [];
  const pending = ratingsRes?.pendingToRate || [];
  const completedHistory = (attHistRes?.history || []).filter((h) => ['checked_out', 'verified'].includes(h.status));

  const starsEl = document.querySelector('[data-my-avg-stars]');
  const revCountEl = document.querySelector('[data-my-reviews-count]');
  const retEl = document.querySelector('[data-my-return-score]');
  const retSubEl = document.querySelector('[data-my-return-sub]');
  const givenCountEl = document.querySelector('[data-my-given-count]');

  if (starsEl) starsEl.textContent = `⭐ ${sum.avgStarRating || '0.0'}`;
  if (revCountEl) revCountEl.textContent = `${sum.totalReviews} employer review(s)`;
  if (retEl) retEl.textContent = `🔁 ${sum.returnPercent || 0}%`;
  if (retSubEl) retSubEl.textContent = `Would work together again (${sum.avgReturnRating || 0}/5)`;
  if (givenCountEl) givenCountEl.textContent = String(given.length);

  const pendingBox = document.querySelector('[data-home-pending-ratings]');
  const pendingList = document.querySelector('[data-home-pending-ratings-list]');
  if (pendingBox && pendingList) {
    if (pending.length) {
      pendingBox.classList.remove('hidden');
      pendingList.innerHTML = pending
        .slice(0, 3)
        .map(
          (p) => `
          <div class="item-row">
            <div>
              <strong>${escapeHtml(p.gig_title)}</strong> — ${escapeHtml(p.company_name)}<br>
              <small>Shift finished · Share Star Rating (1–5★) &amp; Return Rating</small>
            </div>
            <button class="btn btn-worker btn-sm" type="button" data-quick-nav="vlogs">Rate Employer</button>
          </div>`
        )
        .join('');
    } else {
      pendingBox.classList.add('hidden');
    }
  }

  const rateSel = document.getElementById('rate-gig-select');
  if (rateSel) {
    const optionsMap = new Map();
    pending.forEach((p) =>
      optionsMap.set(Number(p.gig_id), {
        gigId: p.gig_id,
        label: `🆕 ${p.gig_title} — ${p.company_name} (${p.punch_out_at ? 'Shift Complete' : 'Hired — Ready to Rate'})`,
      })
    );
    completedHistory.forEach((h) => {
      if (!optionsMap.has(Number(h.gig_id))) {
        optionsMap.set(Number(h.gig_id), { gigId: h.gig_id, label: `✅ ${h.gig_title} — ${h.company_name} (Update Rating)` });
      }
    });
    const opts = Array.from(optionsMap.values());
    rateSel.innerHTML = opts.length
      ? opts.map((o) => `<option value="${o.gigId}">${escapeHtml(o.label)}</option>`).join('')
      : '<option value="">Apply & get hired on a gig first to rate</option>';
    if (opts.length) rateSel.value = String(opts[0].gigId);
  }

  const recList = document.querySelector('[data-received-ratings-list]');
  if (recList) {
    recList.innerHTML = received.length
      ? received
          .map(
            (r) => `
          <div class="item-row">
            <div>
              <strong>${escapeHtml(r.employer_company)}</strong> · ${escapeHtml(r.gig_title)}<br>
              <small>⭐ ${escapeHtml(r.star_rating)}/5 Stars · 🔁 Return: ${escapeHtml(r.return_rating)}/5 (${Number(r.would_return) === 1 ? 'Would Rehire 👍' : 'No Return 👎'})</small>
              ${r.review_text ? `<p style="margin:4px 0 0;"><small>"${escapeHtml(r.review_text)}"</small></p>` : ''}
            </div>
          </div>`
          )
          .join('')
      : '<small>No employer ratings received yet. Finish a gig shift to build your rating!</small>';
  }

  const givList = document.querySelector('[data-given-ratings-list]');
  if (givList) {
    givList.innerHTML = given.length
      ? given
          .map(
            (r) => `
          <div class="item-row">
            <div>
              <strong>${escapeHtml(r.employer_company)}</strong> · ${escapeHtml(r.gig_title)}<br>
              <small>You gave: ⭐ ${escapeHtml(r.star_rating)}/5 Stars · 🔁 Return: ${escapeHtml(r.return_rating)}/5 (${Number(r.would_return) === 1 ? 'Would Return 👍' : 'No Return 👎'})</small>
              ${r.review_text ? `<p style="margin:4px 0 0;"><small>"${escapeHtml(r.review_text)}"</small></p>` : ''}
            </div>
          </div>`
          )
          .join('')
      : '<small>You have not rated any employers yet.</small>';
  }
}
