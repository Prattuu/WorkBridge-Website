/* WorkBridge – Shared Frontend Utilities & Auth Flows (Phase 2) */
function detectPortalRoleHint() {
  if (typeof window === 'undefined') return '';
  const p = String(window.location.pathname || '').toLowerCase();
  if (p.includes('worker')) return 'worker';
  if (p.includes('employer')) return 'employer';
  if (p.includes('admin')) return 'admin';
  return '';
}

async function apiFetch(url, options = {}) {
  const portalHint = detectPortalRoleHint();
  const config = {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(portalHint ? { 'X-WorkBridge-Role': portalHint } : {}),
      ...(options.headers || {}),
    },
    ...options,
  };

  if (options.body instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  const res = await fetch(url, config);
  const data = await res.json().catch(() => ({ ok: false, error: 'Invalid server response' }));
  if (!res.ok) {
    const isRoleMismatch = res.status === 403 && /Required role:/i.test(String(data.error || ''));
    const msg = isRoleMismatch
      ? `${data.error} Please refresh this page & sign in to this portal once (multi-tab isolation is now active!).`
      : data.error || `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

function showMessage(box, text, type) {
  if (!box) return;
  box.textContent = text;
  box.className = `alert alert-${type}`;
  if (text && type) showToast(text, type);
}

function showToast(text, type = 'info') {
  if (!text || typeof document === 'undefined') return;
  let stack = document.querySelector('.toast-stack');
  if (!stack) {
    stack = document.createElement('div');
    stack.className = 'toast-stack';
    document.body.appendChild(stack);
  }
  const toast = document.createElement('div');
  toast.className = `wb-toast ${type}`;
  const icon = type === 'success' ? '✅' : type === 'error' ? '⚠️' : 'ℹ️';
  toast.textContent = `${icon} ${text}`;
  stack.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4000);
}

function switchTab(target) {
  const btn = document.querySelector(`[data-tab-target="${target}"]`);
  if (btn) btn.click();
}

const WB_I18N = {
  en: {
    ux_mode_label: 'View Mode:',
    mode_simple: '✨ Simple View',
    mode_detailed: '📋 Full Detail',
    role_label: 'I am a:',
    role_worker: '🛠️ Worker / Helper',
    role_student: '🎓 Student',
    role_freelancer: '💻 Freelancer',
    lang_label: 'Language:',
    nav_home: '🏠 Home & Quick Actions',
    nav_scanner: '📷 Scan QR (In / Out)',
    nav_find_work: '🔍 Find Work',
    nav_skills: '🎥 30s–1m Video & Max 3 Skills',
    nav_vlogs: '🎬 Worker Vlog & ⭐ Ratings',
    nav_wallet: '💰 Wallet & UPI Payout',
    nav_chat: '💬 Chat',
    nav_profile: '👤 My Profile',
    nav_applications: '📋 My Applications & Gigs',
    nav_availability: '🟢 Availability',
    nav_documents: '🪪 ID & KYC',
    nav_settings: '⚙️ Account Settings',
    nav_shifts: '⏱️ Live Shift Timer',
    nav_negotiations: '🤝 Wage Talks (Pay Offers)',
    profile_edit_btn: '✏️ My Profile (Edit)',
    scanner_hero_title: '📷 Ready to Start or Finish Work? Scan Employer QR',
    scanner_hero_sub: '1-Tap Camera QR Scanner: Punch-In starts your shift, Punch-Out auto-releases money to your Wallet!',
    scanner_hero_btn: '📷 Open QR Scanner Now',
    tile_find_work: 'Find Work',
    tile_find_work_sub: 'Nearby, Online, Part / Full-Time',
    tile_instant: 'Instant Job Now',
    tile_instant_sub: 'Urgent rider & helper shifts',
    tile_gigs: 'My Gigs Section',
    tile_gigs_sub: 'Hired & applied gigs tracker',
    tile_skill_video: '30s–1m Skill Check',
    tile_skill_video_sub: 'Show skill & pick max 3 skills',
    tile_wallet: 'Wallet & UPI',
    tile_wallet_sub: 'Escrow release & withdraw',
    tile_chatbot: 'Ask Helper Chatbot',
    tile_chatbot_sub: 'Instant guide in English / हिंदी',
    home_jobs_title: '🔥 Live Gigs & Instant Work Near You',
    auth_worker_login_title: 'Worker Sign In',
    auth_worker_reg_title: 'Worker Registration',
    auth_otp_tab: '📱 Name & Phone OTP (Fast)',
    auth_pw_tab: '🔑 Email / Phone & Password',
    auth_full_name: 'Full Name (नाम)',
    auth_phone: 'Mobile Number (फोन नंबर)',
    auth_terms_agree: 'I agree to the WorkBridge Terms & Conditions (genuine profile, honest QR attendance & escrow rules).',
    auth_terms_toggle: 'Read Terms & Conditions',
    emp_nav_home: '🏠 Home & Hire Overview',
    emp_nav_post: '⚡ Post Gig / Instant Help',
    emp_nav_listings: '📋 My Posted Jobs',
    emp_nav_workers: '👥 Workers, Resume & Hire',
    emp_nav_escrow: '💳 Razorpay Escrow',
    emp_nav_qr: '📷 Unique Shift QR',
    emp_nav_shifts: '⏱️ Live Shift Timers',
    emp_nav_ratings: '⭐ Rate Workers & Return',
    emp_nav_company: '🏢 My Business Profile',
    adm_nav_overview: '🏠 Overview',
    adm_nav_kyc: '🪪 Aadhaar AI & Fraud KYC',
    adm_nav_employers: '🏢 Employer Management',
    adm_nav_workers: '👷 Worker Management',
  },
  hi: {
    ux_mode_label: 'देखने का तरीका:',
    mode_simple: '✨ आसान व्यू (Simple)',
    mode_detailed: '📋 पूरी जानकारी (Full)',
    role_label: 'मैं हूँ:',
    role_worker: '🛠️ वर्कर / हेल्पर',
    role_student: '🎓 छात्र (Student)',
    role_freelancer: '💻 फ्रीलांसर / ऑनलाइन',
    lang_label: 'भाषा:',
    nav_home: '🏠 होम और मुख्य काम',
    nav_scanner: '📷 QR स्कैन (आना / जाना)',
    nav_find_work: '🔍 काम खोजें (Find Work)',
    nav_skills: '🎥 30s–1m स्किल वीडियो व 3 स्किल',
    nav_vlogs: '🎬 वर्कर व्लॉग व ⭐ रेटिंग',
    nav_wallet: '💰 वॉलेट और UPI पेमेंट',
    nav_chat: '💬 चैट (Chat)',
    nav_profile: '👤 मेरी प्रोफ़ाइल',
    nav_applications: '📋 मेरे आवेदन और गिग्स',
    nav_availability: '🟢 उपलब्धता (Availability)',
    nav_documents: '🪪 पहचान पत्र और KYC',
    nav_settings: '⚙️ अकाउंट सेटिंग्स',
    nav_shifts: '⏱️ लाइव शिफ्ट टाइमर',
    nav_negotiations: '🤝 वेतन बातचीत (Wage Talks)',
    profile_edit_btn: '✏️ मेरी प्रोफ़ाइल बदलें',
    scanner_hero_title: '📷 काम शुरू या ख़त्म करना है? एम्प्लॉयर का QR स्कैन करें',
    scanner_hero_sub: 'QR स्कैन करते ही शिफ्ट शुरू होगी और काम पूरा होते ही पैसे सीधे वॉलेट में आएंगे!',
    scanner_hero_btn: '📷 अभी QR स्कैनर खोलें',
    tile_find_work: 'काम खोजें (Find Work)',
    tile_find_work_sub: 'नज़दीकी, ऑनलाइन, पार्ट/फुल-टाइम',
    tile_instant: 'तुरंत काम (Instant Job)',
    tile_instant_sub: 'राइडर और हेल्पर की तुरंत ज़रूरत',
    tile_gigs: 'मेरा गिग सेक्शन (Gigs)',
    tile_gigs_sub: 'मिले हुए और अप्लाइड काम देखें',
    tile_skill_video: '30s–1m स्किल वीडियो',
    tile_skill_video_sub: 'अपना काम दिखाएं व 3 स्किल चुनें',
    tile_wallet: 'वॉलेट और UPI',
    tile_wallet_sub: 'बैलेंस देखें व बैंक/UPI में निकालें',
    tile_chatbot: 'मदद चैटबॉट (Chatbot)',
    tile_chatbot_sub: 'हिंदी और अंग्रेज़ी में तुरंत मदद',
    home_jobs_title: '🔥 आपके लिए ताज़ा और तुरंत काम',
    auth_worker_login_title: 'वर्कर लॉगिन (Sign In)',
    auth_worker_reg_title: 'वर्कर रजिस्ट्रेशन (Sign Up)',
    auth_otp_tab: '📱 नाम और फोन नंबर OTP से लॉगिन',
    auth_pw_tab: '🔑 ईमेल / फोन और पासवर्ड से',
    auth_full_name: 'पूरा नाम (Full Name)',
    auth_phone: 'मोबाइल नंबर (Mobile Number)',
    auth_terms_agree: 'मैं WorkBridge की नियम व शर्तों (सही जानकारी, ईमानदार QR हाज़िरी और एस्क्रो नियम) से सहमत हूँ।',
    auth_terms_toggle: 'नियम और शर्तें पढ़ें (Terms & Conditions)',
    emp_nav_home: '🏠 होम व हायरिंग',
    emp_nav_post: '⚡ नया काम / तुरंत मदद पोस्ट करें',
    emp_nav_listings: '📋 मेरी पोस्ट की गई नौकरियां',
    emp_nav_workers: '👥 वर्कर, रिज़्यूमे देखें व हायर करें',
    emp_nav_escrow: '💳 Razorpay एस्क्रो पेमेंट',
    emp_nav_qr: '📷 हर वर्कर का अलग QR',
    emp_nav_shifts: '⏱️ लाइव शिफ्ट टाइमर',
    emp_nav_ratings: '⭐ वर्कर को रेटिंग दें',
    emp_nav_company: '🏢 मेरी कंपनी प्रोफ़ाइल',
    adm_nav_overview: '🏠 एडमिन ओवरव्यू',
    adm_nav_kyc: '🪪 आधार AI व फ्रॉड जांच',
    adm_nav_employers: '🏢 एम्प्लॉयर प्रबंधन',
    adm_nav_workers: '👷 वर्कर प्रबंधन',
  },
};

function getCurrentLang() {
  const saved = localStorage.getItem('wb_lang');
  return saved === 'hi' ? 'hi' : 'en';
}

function translateKey(key, fallback = '') {
  const lang = getCurrentLang();
  return WB_I18N[lang]?.[key] || WB_I18N.en?.[key] || fallback || key;
}

function applyLanguage(lang) {
  const clean = lang === 'hi' ? 'hi' : 'en';
  localStorage.setItem('wb_lang', clean);
  document.documentElement.setAttribute('lang', clean);
  document.querySelectorAll('[data-lang-btn]').forEach((b) => {
    b.classList.toggle('active', b.getAttribute('data-lang-btn') === clean);
  });
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const txt = WB_I18N[clean]?.[key] || WB_I18N.en?.[key];
    if (txt) el.textContent = txt;
  });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    const txt = WB_I18N[clean]?.[key] || WB_I18N.en?.[key];
    if (txt) el.setAttribute('placeholder', txt);
  });
  document.dispatchEvent(new CustomEvent('wb:langchange', { detail: { lang: clean } }));
}

function initLanguageToggle() {
  const current = getCurrentLang();
  document.querySelectorAll('[data-lang-btn]').forEach((btn) => {
    if (!btn.dataset.boundLang) {
      btn.dataset.boundLang = '1';
      btn.addEventListener('click', () => {
        const nextLang = btn.getAttribute('data-lang-btn') || 'en';
        applyLanguage(nextLang);
        showToast(nextLang === 'hi' ? 'भाषा हिंदी में बदल गई है' : 'Language switched to English', 'info');
      });
    }
  });
  applyLanguage(current);
}

function initUxModeToggle() {
  const saved = localStorage.getItem('wb_ux_mode') || 'simple';
  document.body.setAttribute('data-ux-mode', saved);
  const btns = document.querySelectorAll('[data-ux-mode-btn]');
  if (!btns.length) return;
  const sync = (mode) => {
    document.body.setAttribute('data-ux-mode', mode);
    localStorage.setItem('wb_ux_mode', mode);
    btns.forEach((b) => b.classList.toggle('active', b.getAttribute('data-ux-mode-btn') === mode));
  };
  sync(saved);
  btns.forEach((b) => {
    b.addEventListener('click', () => {
      const mode = b.getAttribute('data-ux-mode-btn');
      sync(mode);
      const isHi = getCurrentLang() === 'hi';
      showToast(
        mode === 'simple'
          ? isHi
            ? 'आसान व्यू चालू है (सिर्फ ज़रूरी काम)'
            : 'Simple View ON (essential buttons only)'
          : isHi
            ? 'पूरी जानकारी व्यू चालू है'
            : 'Full Detail Mode ON (all tables & logs)',
        'info'
      );
    });
  });
}

function renderVlogFeedWidget(currentUser, onAfterChange) {
  const root = document.querySelector('[data-vlog-root]');
  if (!root) return null;

  root.innerHTML = `
    <div class="card">
      <h3>🎬 Share Work Vlog / Shift Experience / Status</h3>
      <p>Show your work style, completed shift story, or daily status in 1 tap.</p>
      <form data-vlog-post-form>
        <div class="alert hidden" data-vlog-feedback></div>
        <div class="form-row">
          <div class="form-group">
            <label for="vlog-type">Post Type</label>
            <select id="vlog-type" name="postType">
              <option value="experience">⭐ Completed Shift Story</option>
              <option value="vlog">🎬 Short Work Vlog</option>
              <option value="status">🟢 Today's Work Status</option>
              <option value="milestone">🎉 Earnings / Skill Milestone</option>
            </select>
          </div>
          <div class="form-group">
            <label for="vlog-skill">Skill / Work Tag</label>
            <input id="vlog-skill" name="skillTag" type="text" placeholder="e.g. Makeup, Delivery, Kitchen, Canva">
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="vlog-title">Short Headline</label>
            <input id="vlog-title" name="title" type="text" placeholder="e.g. Completed 4-hr cafe rush shift!" required>
          </div>
          <div class="form-group">
            <label for="vlog-city">City / Area</label>
            <input id="vlog-city" name="city" type="text" placeholder="e.g. Bengaluru / Online">
          </div>
        </div>
        <div class="form-group">
          <label for="vlog-content">Your Story or Update</label>
          <textarea id="vlog-content" name="content" rows="2" placeholder="Share what you did, what went well, or your availability today..." required></textarea>
        </div>
        <div class="form-row" style="align-items:end;">
          <div class="form-group" style="margin-bottom:0;">
            <label for="vlog-media">Add Photo or Short Clip (Optional)</label>
            <input id="vlog-media" name="media" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime">
          </div>
          <div>
            <button class="btn btn-worker btn-block" type="submit">Post Update</button>
          </div>
        </div>
      </form>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <h3 style="margin:0;">${currentUser?.role === 'worker' ? '📣 Worker Vlogs &amp; Live Status Feed' : '📣 Community Work Vlogs &amp; Status Feed'}</h3>
        <div class="filter-chip-row" data-vlog-filters>
          <button class="filter-chip active" type="button" data-vlog-filter="">All</button>
          <button class="filter-chip" type="button" data-vlog-filter="mine">🙋 My Posts</button>
          <button class="filter-chip" type="button" data-vlog-filter="experience">⭐ Shift Stories</button>
          <button class="filter-chip" type="button" data-vlog-filter="vlog">🎬 Work Vlogs</button>
          <button class="filter-chip" type="button" data-vlog-filter="status">🟢 Live Status</button>
        </div>
      </div>
      <div class="item-list" data-vlog-feed-list>
        <p>Loading work vlogs and status posts...</p>
      </div>
    </div>`;

  let activeFilter = '';
  const form = root.querySelector('[data-vlog-post-form]');
  const feedback = root.querySelector('[data-vlog-feedback]');
  const feedList = root.querySelector('[data-vlog-feed-list]');

  async function refreshVlogs() {
    try {
      const sp = new URLSearchParams();
      if (currentUser?.role === 'worker') sp.set('authorRole', 'worker');
      if (activeFilter === 'mine') {
        sp.set('mine', '1');
      } else if (activeFilter) {
        sp.set('postType', activeFilter);
      }
      const qs = sp.toString() ? `?${sp.toString()}` : '';
      const res = await apiFetch(`/api/vlogs${qs}`);
      const vlogs = res.vlogs || [];
      if (!vlogs.length) {
        feedList.innerHTML = '<p>No work vlogs posted yet. Be the first to share a shift story!</p>';
        return;
      }
      feedList.innerHTML = vlogs
        .map((v) => {
          const typeLabel =
            v.post_type === 'vlog'
              ? '🎬 Work Vlog'
              : v.post_type === 'status'
                ? '🟢 Live Status'
                : v.post_type === 'milestone'
                  ? '🎉 Milestone'
                  : '⭐ Shift Story';
          const mediaHtml =
            v.media_path && v.media_type === 'video'
              ? `<video class="vlog-media" controls preload="metadata" src="${escapeHtmlSafe(v.media_path)}"></video>`
              : v.media_path && v.media_type === 'image'
                ? `<img class="vlog-media" src="${escapeHtmlSafe(v.media_path)}" alt="Work vlog media">`
                : '';
          return `
            <article class="vlog-card">
              <div class="vlog-header">
                <div>
                  <strong>${escapeHtmlSafe(v.author_name)}</strong>
                  <span class="status-chip chip-muted">${escapeHtmlSafe(v.author_role)}</span>
                  <span class="status-chip chip-ok">${typeLabel}</span>
                </div>
                <small>${escapeHtmlSafe(v.city || 'Local')} · ${escapeHtmlSafe(v.created_at ? new Date(v.created_at).toLocaleString() : 'Just now')}</small>
              </div>
              <h4 style="margin:0;">${escapeHtmlSafe(v.title)}</h4>
              <p style="margin:0;">${escapeHtmlSafe(v.content)}</p>
              ${mediaHtml}
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                <div class="filter-chip-row">
                  ${v.skill_tag ? `<span class="keyword-chip">#${escapeHtmlSafe(v.skill_tag)}</span>` : ''}
                  ${v.gig_title ? `<span class="mode-badge">Gig: ${escapeHtmlSafe(v.gig_title)}</span>` : ''}
                </div>
                <div class="card-actions" style="margin:0;">
                  <button class="btn btn-outline btn-sm" type="button" data-like-vlog="${v.id}">
                    ${v.liked_by_me ? '❤️' : '👏'} Helpful (${Number(v.likes_count || 0)})
                  </button>
                  ${v.is_mine || currentUser?.role === 'admin' ? `<button class="btn btn-outline btn-sm" type="button" data-delete-vlog="${v.id}">Delete</button>` : ''}
                </div>
              </div>
            </article>`;
        })
        .join('');
    } catch (_) {
      feedList.innerHTML = '<p>Unable to load work vlog feed.</p>';
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const fd = new FormData(form);
      const res = await apiFetch('/api/vlogs', { method: 'POST', body: fd });
      showMessage(feedback, res.message, 'success');
      form.reset();
      await refreshVlogs();
      if (typeof onAfterChange === 'function') onAfterChange();
    } catch (err) {
      showMessage(feedback, err.message, 'error');
    }
  });

  root.addEventListener('click', async (e) => {
    const filterBtn = e.target.closest('[data-vlog-filter]');
    if (filterBtn) {
      activeFilter = filterBtn.getAttribute('data-vlog-filter') || '';
      root.querySelectorAll('[data-vlog-filter]').forEach((b) => b.classList.toggle('active', b === filterBtn));
      await refreshVlogs();
      return;
    }
    const likeId = e.target.closest('[data-like-vlog]')?.getAttribute('data-like-vlog');
    if (likeId) {
      await apiFetch(`/api/vlogs/${likeId}/like`, { method: 'POST', body: JSON.stringify({}) });
      await refreshVlogs();
      return;
    }
    const delId = e.target.closest('[data-delete-vlog]')?.getAttribute('data-delete-vlog');
    if (delId) {
      await apiFetch(`/api/vlogs/${delId}`, { method: 'DELETE' });
      showToast('Post removed.', 'info');
      await refreshVlogs();
    }
  });

  refreshVlogs();
  return { refreshVlogs };
}

function hideElement(el) {
  if (el) el.classList.add('hidden');
}

function showElement(el) {
  if (el) el.classList.remove('hidden');
}

document.addEventListener('DOMContentLoaded', () => {
  initMobileNav();
  initLanguageToggle();
  initAuthHelpers();
  highlightActiveNav();
  checkBackendHealth();
  initContactForm();
  initRegisterForms();
  initLoginForms();
  initWorkerOtpLoginForm();
  initForgotPasswordForm();
});

function initAuthHelpers() {
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-auth-tab');
      document.querySelectorAll('[data-auth-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      document.querySelectorAll('[data-auth-pane]').forEach((p) => {
        p.classList.toggle('hidden', p.getAttribute('data-auth-pane') !== target);
      });
    });
  });

  document.querySelectorAll('[data-toggle-terms]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const box = btn.closest('form, .auth-card')?.querySelector('[data-terms-drawer]');
      if (box) box.classList.toggle('hidden');
    });
  });
}

function initMobileNav() {
  const toggleBtn = document.querySelector('[data-nav-toggle]');
  const navMenu = document.querySelector('[data-nav-menu]');
  if (!toggleBtn || !navMenu) return;

  toggleBtn.addEventListener('click', () => {
    const isOpen = navMenu.classList.toggle('open');
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
  });
}

function highlightActiveNav() {
  const current = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.nav-links a').forEach((link) => {
    const target = link.getAttribute('href').split('/').pop();
    if (target === current || (current === '' && target === 'index.html')) {
      link.classList.add('active');
    }
  });
}

async function checkBackendHealth() {
  const badge = document.querySelector('[data-backend-status]');
  if (!badge) return;

  const dot = badge.querySelector('.status-dot');
  const label = badge.querySelector('.status-text');

  try {
    const data = await apiFetch('/api/health');
    if (data.mysql && data.mysql.connected) {
      dot.classList.add('online');
      label.textContent = 'API & MySQL Connected';
    } else {
      dot.classList.add('warn');
      label.textContent = 'API Online · MySQL Pending Config';
    }
  } catch (err) {
    label.textContent = 'Backend Offline (Start node server.js)';
  }
}

function initContactForm() {
  const form = document.querySelector('[data-contact-form]');
  if (!form) return;

  const feedback = document.querySelector('[data-contact-feedback]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(form).entries());

    try {
      const data = await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showMessage(feedback, data.message, 'success');
      form.reset();
    } catch (err) {
      showMessage(feedback, err.message, 'error');
    }
  });
}

function setupOtpVerificationBox(container, initialEmail, devOtp, extra = {}) {
  if (!container) return;
  showElement(container);

  const emailField = container.querySelector('[data-otp-email]');
  const phoneField = container.querySelector('[data-otp-phone]');
  const purposeField = container.querySelector('[data-otp-purpose]');
  const attemptsBadge = container.querySelector('[data-otp-attempts-badge]');
  const devOtpBox = container.querySelector('[data-dev-otp]');
  const otpForm = container.querySelector('[data-otp-verify-form]');
  const resendBtn = container.querySelector('[data-otp-resend]');
  const verifySubmitBtn = otpForm?.querySelector('button[type="submit"]');
  const feedback = container.querySelector('[data-otp-feedback]');

  if (emailField) emailField.value = initialEmail || '';
  if (phoneField) phoneField.value = extra.phone || '';
  if (purposeField) purposeField.value = extra.purpose || 'register';

  const setAttemptsDisplay = (remaining, locked = false) => {
    if (!attemptsBadge) return;
    if (locked || remaining === 0) {
      attemptsBadge.className = 'status-chip chip-danger';
      attemptsBadge.textContent = '🔒 Locked (Max 3 OTP tries reached on this number)';
      if (verifySubmitBtn) verifySubmitBtn.disabled = true;
      if (resendBtn) resendBtn.disabled = true;
    } else {
      const rem = remaining !== undefined ? Number(remaining) : 3;
      attemptsBadge.className = 'status-chip chip-pending';
      attemptsBadge.textContent = `Security: ${rem} / 3 OTP tries left on this number`;
      if (verifySubmitBtn) verifySubmitBtn.disabled = false;
      if (resendBtn) resendBtn.disabled = false;
    }
  };
  setAttemptsDisplay(extra.remainingAttempts ?? 3, false);

  if (devOtpBox) {
    if (devOtp) {
      devOtpBox.textContent = `Dev OTP Preview: ${devOtp} (valid 10 min · max 3 tries per number)`;
      showElement(devOtpBox);
    } else {
      hideElement(devOtpBox);
    }
  }

  if (otpForm && !otpForm.dataset.bound) {
    otpForm.dataset.bound = '1';
    otpForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(otpForm).entries());
      try {
        const data = await apiFetch('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({
            email: payload.email || undefined,
            phone: payload.phone || undefined,
            otp: payload.otp,
            purpose: payload.purpose || 'register',
          }),
        });
        showMessage(feedback, data.message, 'success');
        setTimeout(() => {
          window.location.href = data.redirectTo;
        }, 500);
      } catch (err) {
        showMessage(feedback, err.message, 'error');
        if (err.data && (err.data.locked || err.status === 429)) {
          setAttemptsDisplay(0, true);
        } else if (err.data && err.data.remainingAttempts !== undefined) {
          setAttemptsDisplay(err.data.remainingAttempts, false);
        }
      }
    });
  }

  if (resendBtn && !resendBtn.dataset.bound) {
    resendBtn.dataset.bound = '1';
    resendBtn.addEventListener('click', async () => {
      const targetEmail = emailField ? emailField.value : initialEmail;
      const targetPhone = phoneField ? phoneField.value : extra.phone || '';
      const targetPurpose = purposeField ? purposeField.value : extra.purpose || 'register';
      try {
        const data = await apiFetch('/api/auth/otp/send', {
          method: 'POST',
          body: JSON.stringify({ email: targetEmail || undefined, phone: targetPhone || undefined, purpose: targetPurpose }),
        });
        showMessage(feedback, data.message, 'info');
        if (data.remainingAttempts !== undefined) {
          setAttemptsDisplay(data.remainingAttempts, false);
        }
        if (devOtpBox && data.devOtp) {
          devOtpBox.textContent = `Dev OTP Preview: ${data.devOtp} (valid 10 min · max 3 tries per number)`;
          showElement(devOtpBox);
        }
      } catch (err) {
        showMessage(feedback, err.message, 'error');
        if (err.status === 429 || err.data?.locked) setAttemptsDisplay(0, true);
      }
    });
  }
}

function initRegisterForms() {
  document.querySelectorAll('[data-register-role]').forEach((form) => {
    const role = form.getAttribute('data-register-role');
    const feedback = form.querySelector('[data-form-feedback]');
    const otpContainer = document.querySelector('[data-otp-container]');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const fd = new FormData(form);
      const payload = Object.fromEntries(fd.entries());

      if (form.querySelector('[name="terms"], [name="termsAccepted"]') && !fd.get('terms') && !fd.get('termsAccepted')) {
        showMessage(feedback, 'Please accept the Terms & Conditions to create your account.', 'error');
        return;
      }
      if (String(payload.password || '').length < 6) {
        showMessage(feedback, 'Password must be at least 6 characters.', 'error');
        return;
      }
      if (payload.password !== payload.confirmPassword) {
        showMessage(feedback, 'Passwords do not match.', 'error');
        return;
      }
      payload.termsAccepted = true;

      try {
        const data = await apiFetch(`/api/auth/register/${role}`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showMessage(feedback, data.message, 'success');
        setupOtpVerificationBox(otpContainer, data.email, data.devOtp, {
          phone: data.phone || payload.phone,
          purpose: 'register',
          remainingAttempts: data.remainingAttempts,
        });
      } catch (err) {
        showMessage(feedback, err.message, 'error');
      }
    });
  });
}

function initLoginForms() {
  document.querySelectorAll('[data-login-role]').forEach((form) => {
    const role = form.getAttribute('data-login-role');
    const feedback = form.querySelector('[data-form-feedback]');
    const otpContainer = document.querySelector('[data-otp-container]');

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const formData = new FormData(form);
      const termsInput = form.querySelector('[name="termsAccepted"], [name="terms"]');
      if (termsInput && !formData.get('termsAccepted') && !formData.get('terms')) {
        showMessage(feedback, 'Please tick Terms & Conditions before signing in.', 'error');
        return;
      }
      const payload = {
        identifier: formData.get('identifier') || formData.get('email'),
        password: formData.get('password'),
        remember: Boolean(formData.get('remember')),
        termsAccepted: true,
      };

      try {
        const data = await apiFetch(`/api/auth/login/${role}`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showMessage(feedback, data.message, 'success');
        window.location.href = data.redirectTo;
      } catch (err) {
        showMessage(feedback, err.message, 'error');
        if (err.data && err.data.requiresOtp && otpContainer) {
          setupOtpVerificationBox(otpContainer, err.data.email, err.data.devOtp, {
            phone: err.data.phone,
            purpose: 'register',
            remainingAttempts: err.data.remainingAttempts,
          });
        }
      }
    });
  });
}

function initWorkerOtpLoginForm() {
  const form = document.querySelector('[data-worker-otp-login-form]');
  if (!form) return;
  const feedback = form.querySelector('[data-form-feedback]');
  const otpContainer = document.querySelector('[data-otp-container]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const fd = new FormData(form);
    if (!fd.get('termsAccepted')) {
      showMessage(feedback, 'Please accept the Terms & Conditions before requesting OTP.', 'error');
      return;
    }
    const payload = {
      fullName: String(fd.get('fullName') || '').trim(),
      phone: String(fd.get('phone') || '').trim(),
      termsAccepted: true,
    };

    try {
      const data = await apiFetch('/api/auth/login/worker-otp', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showMessage(feedback, data.message, 'success');
      setupOtpVerificationBox(otpContainer, data.email, data.devOtp, {
        phone: data.phone || payload.phone,
        purpose: 'login',
        remainingAttempts: data.remainingAttempts,
      });
    } catch (err) {
      showMessage(feedback, err.message, 'error');
    }
  });
}

function initForgotPasswordForm() {
  const requestForm = document.querySelector('[data-forgot-form]');
  const resetContainer = document.querySelector('[data-reset-container]');
  if (!requestForm || !resetContainer) return;

  const reqFeedback = requestForm.querySelector('[data-form-feedback]');
  const resetForm = resetContainer.querySelector('[data-reset-form]');
  const resetEmail = resetContainer.querySelector('[data-reset-email]');
  const devOtpBox = resetContainer.querySelector('[data-dev-otp]');
  const resetFeedback = resetContainer.querySelector('[data-reset-feedback]');

  requestForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = new FormData(requestForm).get('email');

    try {
      const data = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      showMessage(reqFeedback, data.message, 'success');
      showElement(resetContainer);
      if (resetEmail) resetEmail.value = email;
      if (devOtpBox) {
        if (data.devOtp) {
          devOtpBox.textContent = `Dev Reset OTP Preview: ${data.devOtp} (valid for 10 minutes)`;
          showElement(devOtpBox);
        } else {
          hideElement(devOtpBox);
        }
      }
    } catch (err) {
      showMessage(reqFeedback, err.message, 'error');
    }
  });

  if (resetForm) {
    resetForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(resetForm).entries());
      if (payload.newPassword !== payload.confirmPassword) {
        showMessage(resetFeedback, 'New passwords do not match.', 'error');
        return;
      }

      try {
        const data = await apiFetch('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            email: payload.email,
            otp: payload.otp,
            newPassword: payload.newPassword,
          }),
        });
        showMessage(resetFeedback, data.message, 'success');
        resetForm.reset();
      } catch (err) {
        showMessage(resetFeedback, err.message, 'error');
      }
    });
  }
}

async function initDashboard(expectedRole, onReady) {
  const loginUrl = `/${expectedRole}-login.html`;

  try {
    const meData = await apiFetch('/api/auth/me');
    const user = meData.user;

    if (!user || user.role !== expectedRole) {
      window.location.href = loginUrl;
      return;
    }

    initDashboardTabs();
    initUxModeToggle();
    initLanguageToggle();
    initNotificationBell(expectedRole);
    initLogoutButton(loginUrl);
    initProfileForm(user);

    if (typeof onReady === 'function') {
      await onReady(user);
    }
  } catch (err) {
    window.location.href = loginUrl;
  }
}

function initDashboardTabs() {
  const buttons = document.querySelectorAll('[data-tab-target]');
  const panels = document.querySelectorAll('[data-tab-panel]');
  if (!buttons.length) return;

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-tab-target');
      buttons.forEach((b) => b.classList.toggle('active', b === btn));
      panels.forEach((p) => {
        p.classList.toggle('hidden', p.getAttribute('data-tab-panel') !== target);
      });
    });
  });
}

function initLogoutButton(redirectUrl) {
  document.querySelectorAll('[data-logout-btn]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } finally {
        window.location.href = redirectUrl;
      }
    });
  });
}

function initProfileForm(user) {
  const form = document.querySelector('[data-profile-form]');
  if (!form) return;

  const feedback = form.querySelector('[data-profile-feedback]');

  if (form.phone) form.phone.value = user.phone || '';
  if (form.fullName && user.profile?.full_name) form.fullName.value = user.profile.full_name;
  if (form.primarySkill && user.profile?.primary_skill) form.primarySkill.value = user.profile.primary_skill;
  if (form.companyName && user.profile?.company_name) form.companyName.value = user.profile.company_name;
  if (form.contactName && user.profile?.contact_name) form.contactName.value = user.profile.contact_name;
  if (form.city && user.profile?.city) form.city.value = user.profile.city;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(new FormData(form).entries());

    if (!payload.newPassword) {
      delete payload.currentPassword;
      delete payload.newPassword;
    }

    try {
      const data = await apiFetch('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      showMessage(feedback, data.message, 'success');
      if (form.currentPassword) form.currentPassword.value = '';
      if (form.newPassword) form.newPassword.value = '';
      const nameHeader = document.querySelector('[data-user-display-name]');
      if (nameHeader && data.user?.profile) {
        nameHeader.textContent =
          data.user.profile.full_name || data.user.profile.company_name || data.user.email;
      }
    } catch (err) {
      showMessage(feedback, err.message, 'error');
    }
  });
}

function escapeHtmlSafe(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initChatWidget(currentUser) {
  const root = document.querySelector('[data-chat-root]');
  if (!root) return null;

  root.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div>
          <h3 style="margin:0;">💬 Direct Chat with People</h3>
          <p style="margin:4px 0 0;font-size:0.88rem;">Select any person below to open their chat directly. Messaging unlocks only after picking a person.</p>
        </div>
        <span class="status-chip chip-muted" data-chat-active-pill>No person selected</span>
      </div>
      <div class="alert hidden" data-chat-feedback style="margin-top:10px;"></div>
    </div>

    <div class="chat-layout">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <h4 style="margin:0;">👥 People &amp; Chats</h4>
        </div>
        <input type="text" placeholder="🔍 Search person by name..." data-chat-search>
        <div class="item-list" data-chat-conv-list>
          <p>Loading people &amp; chats...</p>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <h4 data-chat-partner-header style="margin:0;">🔒 Select a person on the left</h4>
          <button class="btn btn-outline btn-sm hidden" type="button" data-chat-block-btn>Block User</button>
        </div>
        <div class="chat-thread" data-chat-messages>
          <p>Tap any person from the <strong>People &amp; Chats</strong> list to open their direct chat.</p>
        </div>
        <form class="hidden" data-chat-send-form>
          <div class="form-group">
            <label for="chat-msg-body">Message</label>
            <input id="chat-msg-body" name="body" type="text" placeholder="Write a message to this person..." disabled>
          </div>
          <div class="form-row" style="align-items:end;">
            <div class="form-group" style="margin-bottom:0;">
              <label for="chat-msg-file">Share Image or Document (optional)</label>
              <input id="chat-msg-file" name="attachment" type="file" accept="image/*,.pdf,.doc,.docx,.txt" disabled>
            </div>
            <div>
              <button class="btn btn-primary btn-block" type="submit" disabled>Send Message</button>
            </div>
          </div>
        </form>
      </div>
    </div>`;

  let activeConvId = null;
  let activePartner = null;
  let lastMessageId = 0;
  let cachedConvs = [];
  let cachedContacts = [];

  const feedbackBox = root.querySelector('[data-chat-feedback]');
  const activePill = root.querySelector('[data-chat-active-pill]');
  const searchInput = root.querySelector('[data-chat-search]');
  const convListEl = root.querySelector('[data-chat-conv-list]');
  const partnerHeaderEl = root.querySelector('[data-chat-partner-header]');
  const blockBtn = root.querySelector('[data-chat-block-btn]');
  const threadEl = root.querySelector('[data-chat-messages]');
  const sendForm = root.querySelector('[data-chat-send-form]');
  const unreadBadge = document.querySelector('[data-chat-unread-badge]');

  function renderPeopleAndChats() {
    const q = String(searchInput?.value || '').trim().toLowerCase();
    const convPartnerIds = new Set(cachedConvs.map((c) => Number(c.partner?.user_id)).filter(Boolean));

    const matchedConvs = cachedConvs.filter((c) => {
      if (!q) return true;
      const name = String(c.partner?.name || '').toLowerCase();
      const gig = String(c.gig_title || '').toLowerCase();
      return name.includes(q) || gig.includes(q);
    });

    const otherPeople = cachedContacts.filter((p) => {
      if (convPartnerIds.has(Number(p.user_id))) return false;
      if (!q) return true;
      return String(p.display_name || '').toLowerCase().includes(q);
    });

    const parts = [];
    if (matchedConvs.length) {
      parts.push('<small style="font-weight:700;color:var(--text-muted);text-transform:uppercase;">Recent Chats</small>');
      matchedConvs.forEach((c) => {
        const p = c.partner || {};
        const unread = c.unread_count > 0 ? `<span class="unread-pill">${c.unread_count}</span>` : '';
        const isActive = c.id === activeConvId;
        parts.push(`
          <button class="chat-person-card ${isActive ? 'active' : ''}" type="button" data-open-conv="${c.id}">
            <div>
              <div><strong><span class="online-dot ${p.is_online ? 'online' : ''}"></span>${escapeHtmlSafe(p.name || 'User')}</strong> ${unread}</div>
              <small>${c.gig_title ? `${escapeHtmlSafe(c.gig_title)} · ` : ''}${escapeHtmlSafe(c.last_message?.body || 'Tap to open chat')}</small>
            </div>
            <span class="status-chip ${isActive ? 'chip-ok' : 'chip-muted'}">${isActive ? 'Chatting' : 'Open'}</span>
          </button>
        `);
      });
    }

    if (otherPeople.length) {
      parts.push('<small style="font-weight:700;color:var(--text-muted);text-transform:uppercase;margin-top:6px;">Select Person to Chat</small>');
      otherPeople.forEach((p) => {
        parts.push(`
          <button class="chat-person-card" type="button" data-open-person="${p.user_id}">
            <div>
              <div><strong><span class="online-dot ${p.is_online ? 'online' : ''}"></span>${escapeHtmlSafe(p.display_name || 'User')}</strong></div>
              <small>${p.is_online ? '🟢 Online now' : '⚪ Offline'} ${p.city ? `· ${escapeHtmlSafe(p.city)}` : ''}</small>
            </div>
            <span class="status-chip chip-pending">Start Chat</span>
          </button>
        `);
      });
    }

    if (!parts.length) {
      convListEl.innerHTML = '<p>No matching people found.</p>';
    } else {
      convListEl.innerHTML = parts.join('');
    }
  }

  async function refreshContactsAndConversations() {
    try {
      const [contactsRes, convsRes] = await Promise.all([
        apiFetch('/api/chat/contacts'),
        apiFetch('/api/chat/conversations'),
      ]);
      cachedContacts = contactsRes.contacts || [];
      cachedConvs = convsRes.conversations || [];

      if (unreadBadge) {
        const total = convsRes.totalUnread || 0;
        unreadBadge.textContent = String(total);
        unreadBadge.classList.toggle('hidden', total === 0);
      }
      renderPeopleAndChats();
    } catch (_) {}
  }

  if (searchInput) {
    searchInput.addEventListener('input', renderPeopleAndChats);
  }

  function appendMessages(msgs, reset = false) {
    if (reset) {
      threadEl.innerHTML = msgs.length ? '' : '<p>No messages yet. Say hello!</p>';
    } else if (msgs.length && threadEl.querySelector('p')) {
      threadEl.innerHTML = '';
    }

    msgs.forEach((m) => {
      if (m.id > lastMessageId) lastMessageId = m.id;
      const mine = m.sender_user_id === currentUser.id;
      const attsHtml = (m.attachments || [])
        .map(
          (a) =>
            `<div><a href="${escapeHtmlSafe(a.file_path)}" target="_blank" rel="noopener">📎 ${escapeHtmlSafe(a.file_name)}</a></div>`
        )
        .join('');
      const receipt = mine ? (m.receipt_status === 'read' ? '✓✓ Read' : m.receipt_status === 'delivered' ? '✓✓ Delivered' : '✓ Sent') : '';
      const reportBtn = !mine
        ? `<button class="btn btn-outline btn-sm" style="padding:2px 6px;font-size:0.72rem;" type="button" data-report-msg="${m.id}">Report</button>`
        : '';

      const bubble = document.createElement('div');
      bubble.className = `chat-bubble ${mine ? 'chat-me' : 'chat-them'}`;
      bubble.innerHTML = `
        <div>${escapeHtmlSafe(m.body || '')}</div>
        ${attsHtml}
        <div class="chat-meta">
          <span>${new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ${receipt}</span>
          ${reportBtn}
        </div>`;
      threadEl.appendChild(bubble);
    });

    if (msgs.length) threadEl.scrollTop = threadEl.scrollHeight;
  }

  async function openConversation(conversationId) {
    activeConvId = Number(conversationId);
    lastMessageId = 0;

    const res = await apiFetch(`/api/chat/conversations/${activeConvId}/messages?afterId=0`);
    activePartner = res.partner;
    partnerHeaderEl.innerHTML = `<span class="online-dot ${activePartner.is_online ? 'online' : ''}"></span>${escapeHtmlSafe(activePartner.name)} (${activePartner.is_online ? 'Online' : 'Offline'})`;
    if (activePill) {
      activePill.className = 'status-chip chip-ok';
      activePill.textContent = `Chatting with: ${activePartner.name}`;
    }

    sendForm.classList.remove('hidden');
    sendForm.querySelectorAll('input, button').forEach((el) => {
      el.disabled = Boolean(activePartner.blocked_by_me || activePartner.blocked_me);
    });
    blockBtn.classList.remove('hidden');
    blockBtn.textContent = activePartner.blocked_by_me ? 'Unblock User' : 'Block User';

    appendMessages(res.messages || [], true);
    await apiFetch(`/api/chat/conversations/${activeConvId}/read`, { method: 'POST', body: JSON.stringify({}) });
    await refreshContactsAndConversations();
  }

  async function pollActiveConversation() {
    await refreshContactsAndConversations();
    if (!activeConvId) return;
    try {
      const res = await apiFetch(`/api/chat/conversations/${activeConvId}/messages?afterId=${lastMessageId}`);
      if (res.partner) {
        activePartner = res.partner;
        partnerHeaderEl.innerHTML = `<span class="online-dot ${activePartner.is_online ? 'online' : ''}"></span>${escapeHtmlSafe(activePartner.name)} (${activePartner.is_online ? 'Online' : 'Offline'})`;
      }
      if (res.messages && res.messages.length) {
        appendMessages(res.messages, false);
        await apiFetch(`/api/chat/conversations/${activeConvId}/read`, { method: 'POST', body: JSON.stringify({}) });
      }
    } catch (_) {}
  }

  sendForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeConvId) {
      showMessage(feedbackBox, 'Please select a person first before sending a message.', 'error');
      return;
    }
    const fd = new FormData(sendForm);
    try {
      const res = await apiFetch(`/api/chat/conversations/${activeConvId}/messages`, {
        method: 'POST',
        body: fd,
      });
      sendForm.reset();
      appendMessages([res.message], false);
      await refreshContactsAndConversations();
    } catch (err) {
      showMessage(feedbackBox, err.message, 'error');
    }
  });

  blockBtn.addEventListener('click', async () => {
    if (!activePartner?.user_id) return;
    try {
      if (activePartner.blocked_by_me) {
        await apiFetch(`/api/chat/users/${activePartner.user_id}/block`, { method: 'DELETE' });
        showMessage(feedbackBox, 'User unblocked.', 'info');
      } else {
        await apiFetch(`/api/chat/users/${activePartner.user_id}/block`, {
          method: 'POST',
          body: JSON.stringify({ reason: 'Blocked from chat' }),
        });
        showMessage(feedbackBox, 'User blocked.', 'info');
      }
      await openConversation(activeConvId);
    } catch (err) {
      showMessage(feedbackBox, err.message, 'error');
    }
  });

  root.addEventListener('click', async (e) => {
    const convBtn = e.target.closest('[data-open-conv]');
    if (convBtn) {
      await openConversation(convBtn.getAttribute('data-open-conv'));
      return;
    }
    const personBtn = e.target.closest('[data-open-person]');
    if (personBtn) {
      const targetUserId = Number(personBtn.getAttribute('data-open-person'));
      try {
        const res = await apiFetch('/api/chat/conversations', {
          method: 'POST',
          body: JSON.stringify({ targetUserId }),
        });
        await openConversation(res.conversationId);
      } catch (err) {
        showMessage(feedbackBox, err.message, 'error');
      }
      return;
    }
    const reportId = e.target.getAttribute('data-report-msg');
    if (reportId) {
      const reason = window.prompt('Reason for reporting this message to Operations Admin:', 'Inappropriate content');
      if (!reason) return;
      try {
        const res = await apiFetch(`/api/chat/messages/${reportId}/report`, {
          method: 'POST',
          body: JSON.stringify({ reason }),
        });
        showMessage(feedbackBox, res.message, 'info');
      } catch (err) {
        showMessage(feedbackBox, err.message, 'error');
      }
    }
  });

  refreshContactsAndConversations();
  const pollTimer = setInterval(pollActiveConversation, 4000);
  window.addEventListener('beforeunload', () => clearInterval(pollTimer));

  return {
    openConversation,
    async startConversation(payload) {
      const res = await apiFetch('/api/chat/conversations', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const msgTabBtn = document.querySelector('[data-tab-target="messages"]');
      if (msgTabBtn) msgTabBtn.click();
      await openConversation(res.conversationId);
    },
  };
}

function renderQrSvg(value, size = 180) {
  const text = String(value || '').trim();
  if (!text) return '';
  const n = 21;
  const grid = Array.from({ length: n }, () => Array(n).fill(false));

  function drawFinder(r0, c0) {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const edge = r === 0 || r === 6 || c === 0 || c === 6;
        const core = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[r0 + r][c0 + c] = edge || core;
      }
    }
  }
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  for (let i = 8; i < n - 8; i += 1) {
    grid[6][i] = i % 2 === 0;
    grid[i][6] = i % 2 === 0;
  }

  let h1 = 2166136261;
  let h2 = 16777619;
  for (let i = 0; i < text.length; i += 1) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (text.charCodeAt(i) + i * 31), 2246822519) >>> 0;
  }

  function inReserved(r, c) {
    if (r < 8 && c < 8) return true;
    if (r < 8 && c >= n - 8) return true;
    if (r >= n - 8 && c < 8) return true;
    return r === 6 || c === 6;
  }

  let bitIdx = 0;
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (inReserved(r, c)) continue;
      const charVal = text.charCodeAt(bitIdx % text.length);
      const mix = ((h1 >>> (bitIdx % 24)) ^ (h2 >>> ((bitIdx + r + c) % 24)) ^ (charVal + r * 17 + c * 31)) & 1;
      grid[r][c] = mix === 1;
      bitIdx += 1;
    }
  }

  const cells = [];
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (grid[r][c]) cells.push(`<rect x="${c + 1}" y="${r + 1}" width="1" height="1" fill="#0f172a"/>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 2} ${n + 2}" width="${size}" height="${size}" role="img" aria-label="Dynamic QR Attendance Code"><rect width="${n + 2}" height="${n + 2}" fill="#ffffff" rx="1"/>${cells.join('')}</svg>`;
}

function renderBarcodeSvg(value, width = 230, height = 52) {
  const text = String(value || '').trim();
  if (!text) return '';
  let x = 6;
  const bars = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    for (let b = 0; b < 4; b += 1) {
      const bit = (code >> b) & 1;
      const w = bit ? 3 : 1.5;
      if ((i + b) % 2 === 0 || bit) {
        bars.push(`<rect x="${x}" y="4" width="${w}" height="${height - 8}" fill="#0f172a"/>`);
      }
      x += w + 1.8;
    }
  }
  const totalW = Math.max(width, Math.ceil(x + 6));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${height}" width="${width}" height="${height}" role="img" aria-label="Attendance Barcode"><rect width="${totalW}" height="${height}" fill="#ffffff" rx="6"/>${bars.join('')}</svg>`;
}

let shiftTimerInterval = null;
const alarmSoundedSet = new Set();
const seenNotifAlertIds = new Set();

function playShiftAlarmBell() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.35, 0.7].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = idx % 2 === 0 ? 880 : 1046.5;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + offset + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.3);
    });
  } catch (_) {}
}

function formatElapsedMs(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

function updateLiveShiftTimers() {
  const now = Date.now();
  document.querySelectorAll('[data-shift-timer-start]').forEach((el) => {
    const startRaw = el.getAttribute('data-shift-timer-start');
    if (!startRaw) return;
    const startMs = new Date(startRaw).getTime();
    if (!Number.isFinite(startMs)) return;
    el.textContent = formatElapsedMs(now - startMs);
  });

  document.querySelectorAll('[data-shift-countdown-end]').forEach((el) => {
    const endRaw = el.getAttribute('data-shift-countdown-end');
    const shiftKey = el.getAttribute('data-shift-countdown-id') || endRaw;
    if (!endRaw) return;
    const endMs = new Date(endRaw).getTime();
    if (!Number.isFinite(endMs)) return;
    const diff = endMs - now;
    if (diff <= 0) {
      el.textContent = '🔔 Work Time Done — Scan Punch-Out QR!';
      el.classList.add('done');
      if (shiftKey && !alarmSoundedSet.has(shiftKey)) {
        alarmSoundedSet.add(shiftKey);
        playShiftAlarmBell();
        showToast('⏰ Scheduled work time finished! Please scan Punch-Out QR to release payment.', 'info');
        document.dispatchEvent(new CustomEvent('wb:shifttimerdone', { detail: { shiftId: shiftKey } }));
      }
    } else {
      el.textContent = `⏳ ${formatElapsedMs(diff)} left`;
      el.classList.remove('done');
    }
  });
}

async function initNotificationBell(role) {
  if (!role || typeof document === 'undefined') return;
  const topbar = document.querySelector('.dash-topbar');
  if (!topbar || document.querySelector('[data-wb-notif-wrap]')) return;

  const wrap = document.createElement('div');
  wrap.className = 'notif-wrap';
  wrap.setAttribute('data-wb-notif-wrap', '1');
  wrap.innerHTML = `
    <button class="notif-bell-btn" type="button" data-notif-toggle>
      🔔 <span data-notif-label>Alerts</span> <span class="unread-pill hidden" data-notif-count>0</span>
    </button>
    <div class="notif-dropdown hidden" data-notif-dropdown>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <strong>🔔 Notifications</strong>
        <button class="btn btn-outline btn-sm" type="button" data-notif-read-all>Mark All Read</button>
      </div>
      <div data-notif-items><small>Loading notifications...</small></div>
    </div>
  `;

  const actionGroup = topbar.querySelector('.card-actions') || topbar;
  if (actionGroup === topbar) {
    topbar.appendChild(wrap);
  } else {
    actionGroup.prepend(wrap);
  }

  const bellBtn = wrap.querySelector('[data-notif-toggle]');
  const countBadge = wrap.querySelector('[data-notif-count]');
  const dropdown = wrap.querySelector('[data-notif-dropdown]');
  const itemsHost = wrap.querySelector('[data-notif-items]');
  const readAllBtn = wrap.querySelector('[data-notif-read-all]');

  const refreshNotifs = async () => {
    try {
      const res = await apiFetch('/api/notifications?limit=20');
      const notifs = res.notifications || [];
      const unread = Number(res.unreadCount || 0);
      bellBtn.classList.toggle('has-unread', unread > 0);
      if (unread > 0) {
        countBadge.textContent = String(unread);
        countBadge.classList.remove('hidden');
      } else {
        countBadge.classList.add('hidden');
      }

      notifs.forEach((n) => {
        if (!Number(n.is_read) && !seenNotifAlertIds.has(n.id)) {
          seenNotifAlertIds.add(n.id);
          if (['shift_time_complete', 'work_completed_rating', 'hired'].includes(n.notif_type)) {
            if (n.notif_type === 'shift_time_complete') playShiftAlarmBell();
            showToast(`${n.title}`, n.notif_type === 'shift_time_complete' ? 'info' : 'success');
          }
        }
      });

      itemsHost.innerHTML = notifs.length
        ? notifs
            .map(
              (n) => `
              <div class="notif-item ${Number(n.is_read) ? '' : 'unread'}" data-notif-go-tab="${n.action_tab || ''}" data-notif-id="${n.id}">
                <div style="font-size:0.85rem;font-weight:700;">${String(n.title).replace(/</g, '&lt;')}</div>
                <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${String(n.message).replace(/</g, '&lt;')}</div>
              </div>`
            )
            .join('')
        : '<p style="margin:8px 0 0;"><small>No notifications yet.</small></p>';
    } catch (_) {}
  };

  bellBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    dropdown.classList.toggle('hidden');
    if (!dropdown.classList.contains('hidden')) refreshNotifs();
  });

  readAllBtn.addEventListener('click', async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
    await refreshNotifs();
  });

  itemsHost.addEventListener('click', async (e) => {
    const item = e.target.closest('[data-notif-id]');
    if (!item) return;
    const id = item.getAttribute('data-notif-id');
    const tab = item.getAttribute('data-notif-go-tab');
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST', body: JSON.stringify({}) }).catch(() => {});
    dropdown.classList.add('hidden');
    if (tab) switchTab(tab);
    await refreshNotifs();
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) dropdown.classList.add('hidden');
  });

  refreshNotifs();
  const notifTimer = setInterval(refreshNotifs, 12000);
  window.addEventListener('beforeunload', () => clearInterval(notifTimer), { once: true });
  document.addEventListener('wb:refreshnotifs', refreshNotifs);
}

function startShiftTimers() {
  updateLiveShiftTimers();
  if (!shiftTimerInterval) {
    shiftTimerInterval = setInterval(updateLiveShiftTimers, 1000);
    window.addEventListener('beforeunload', () => clearInterval(shiftTimerInterval), { once: true });
  }
}

window.WorkBridge = {
  apiFetch,
  showMessage,
  showToast,
  switchTab,
  initDashboard,
  initChatWidget,
  renderVlogFeedWidget,
  renderQrSvg,
  renderBarcodeSvg,
  startShiftTimers,
  formatElapsedMs,
  playShiftAlarmBell,
  initNotificationBell,
  getCurrentLang,
  applyLanguage,
  initLanguageToggle,
  translateKey,
};
