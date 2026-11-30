/* WorkBridge Saathi – Bilingual Guided Worker Chatbot (EN / HI) */
(function () {
  function getLang() {
    return window.WorkBridge?.getCurrentLang ? window.WorkBridge.getCurrentLang() : 'en';
  }

  function escapeBotHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildBotReply(queryRaw, ctx = {}) {
    const q = String(queryRaw || '').toLowerCase();
    const isHi = getLang() === 'hi';
    const walletBal = Number(ctx.walletBalance ?? 0);
    const skillsUsed = Number(ctx.skillsCount ?? 0);
    const kycStatus = String(ctx.kycStatus || 'not_submitted').replace('_', ' ');
    const ratingAvg = Number(ctx.avgStarRating ?? 0);
    const retPct = Number(ctx.returnPercent ?? 0);

    if (/qr|scan|punch|attendance|check.?in|check.?out|स्कैन|हाज़िरी/.test(q)) {
      return {
        text: isHi
          ? '📷 काम पर पहुँचकर एम्प्लॉयर का Punch-In QR स्कैन करें (शिफ्ट शुरू होगी)। काम खत्म होने पर Punch-Out QR स्कैन करें — पैसे अपने-आप आपके Wallet में आ जाएंगे!'
          : '📷 At the workplace, tap "Open QR Scanner" to scan the employer\'s Punch-In QR (starts shift). After finishing work, scan Punch-Out QR — escrow money releases automatically into your Wallet!',
        actionTab: 'attendance',
        actionLabel: isHi ? '📷 QR स्कैनर खोलें' : '📷 Open QR Scanner',
      };
    }

    if (/instant|urgent|rider|helper|तुरंत|अर्जेंट/.test(q)) {
      return {
        text: isHi
          ? '⚡ "Instant Job Now" में वो काम दिखते हैं जहाँ कैफे, डिलीवरी या हेल्पर की अभी तुरंत ज़रूरत है।'
          : '⚡ "Instant Jobs Now" shows urgent nearby calls (like delivery riders, cafe helpers, or quick replacement shifts) needed right away.',
        actionTab: 'gigs',
        actionLabel: isHi ? '⚡ तुरंत काम देखें' : '⚡ View Instant Jobs',
        triggerInstant: true,
      };
    }

    if (/job|work|find|gig|category|kaam|काम|नौकरी/.test(q)) {
      return {
        text: isHi
          ? '🔍 "Find Work" में 4 आसान कैटेगरी हैं: 1) Unskilled (हेल्पर/सफाई), 2) Semi-Skilled (मेकअप/डिलीवरी/किचन), 3) Skilled (इलेक्ट्रीशियन/प्लंबर), 4) Online/Freelancing (घर से काम)। घंटे, दिन, हफ्ते या महीने के हिसाब से चुनें।'
          : '🔍 Tap "Find Work" to filter across 4 simple groups: Unskilled (Helper/Cleaning), Semi-Skilled (Makeup/Delivery/Cafe), Skilled (Electrician/Plumber), and Online/Freelancing (Work from home), with Hourly/Daily/Weekly/Monthly options.',
        actionTab: 'gigs',
        actionLabel: isHi ? '🔍 काम खोजें' : '🔍 Open Find Work',
      };
    }

    if (/skill|video|30|60|verify|verification|स्किल|वीडियो/.test(q)) {
      return {
        text: isHi
          ? `🎥 आप ${skillsUsed}/3 स्किल चुन सकते हैं (ताकि सबको बराबर मौका मिले)। अपने काम का 30 सेकंड से 1 मिनट का छोटा वीडियो रिकॉर्ड या अपलोड करें — सिस्टम अपने आप कीवर्ड जोड़ देगा!`
          : `🎥 You currently use ${skillsUsed}/3 skills (strict max 3 so work stays fair for everyone). Record or upload a 30s–1 min work video and pick skills with 1 tap!`,
        actionTab: 'skills',
        actionLabel: isHi ? '🎥 स्किल व वीडियो खोलें' : '🎥 Open Skills & 30s–1m Video',
      };
    }

    if (/wallet|upi|money|pay|withdraw|bank|escrow|पैसे|वॉलेट|बैंक/.test(q)) {
      return {
        text: isHi
          ? `💰 आपके वॉलेट में अभी ₹${walletBal} उपलब्ध हैं। UPI ID या बैंक अकाउंट सेव करें — एम्प्लॉयर पहले Escrow में पैसा लॉक करता है और Punch-Out QR के बाद पैसा सीधे यहाँ आता है।`
          : `💰 Your current Wallet balance is ₹${walletBal}. Employers lock payment safely in Escrow before work starts, and after Punch-Out QR scan you can withdraw directly to your UPI or Bank.`,
        actionTab: 'earnings',
        actionLabel: isHi ? '💰 वॉलेट व UPI खोलें' : '💰 Open Wallet & UPI',
      };
    }

    if (/waystock|wage|negoti|bargain|offer|बातचीत|वेतन/.test(q)) {
      return {
        text: isHi
          ? '🤝 "Wage Talks" (जिसे बातचीत से वेतन तय करना कहते हैं): अगर किसी काम का वेतन ₹700 लिखा है और आप ₹800 चाहते हैं, तो यहाँ ऑफर भेजें। एम्प्लॉयर मान जाए तो पक्का वेतन लॉक हो जाता है।'
          : '🤝 "Wage Talks" is where you ask for higher pay or accept the employer\'s wage offer before starting work. Once both agree, that final rate is locked for Escrow & payout!',
        actionTab: 'negotiations',
        actionLabel: isHi ? '🤝 Wage Talks खोलें' : '🤝 Open Wage Talks',
      };
    }

    if (/timer|shift|clock|घड़ी|टाइमर|शिफ्ट/.test(q)) {
      return {
        text: isHi
          ? '⏱️ "Live Shift Timer" काम के घंटों की लाइव घड़ी है। जब आप Punch-In QR स्कैन करते हैं तो घड़ी शुरू होती है और Punch-Out पर कुल घंटे + ओवरटाइम पेमेंट जुड़ जाते हैं।'
          : '⏱️ "Live Shift Timer" is your running work clock. It starts automatically when you scan Punch-In QR and calculates exact hours & overtime pay when you scan Punch-Out QR.',
        actionTab: 'shifts',
        actionLabel: isHi ? '⏱️ शिफ्ट टाइमर देखें' : '⏱️ View Shift Timer',
      };
    }

    if (/simple|easy|visual|detail|full|आसान|पूरा/.test(q)) {
      return {
        text: isHi
          ? '✨ "Simple View" में बड़े बटन और सिर्फ ज़रूरी विकल्प दिखते हैं। "Full Detail" में सारे टेबल, लॉग्स, वेतन बातचीत और डॉक्यूमेंट हिस्ट्री दिखती है।'
          : '✨ "Simple View" keeps only the big icons and essential buttons so anyone can use it easily. "Full Detail" reveals advanced logs, shift tables, and detailed wage history.',
        actionTab: 'overview',
        actionLabel: isHi ? '🏠 होम देखें' : '🏠 Back to Home',
      };
    }

    if (/rat|star|return|vlog|status|स्टार|रेटिंग|व्लॉग/.test(q)) {
      return {
        text: isHi
          ? `⭐ काम पूरा होने के बाद वर्कर और एम्प्लॉयर दोनों एक-दूसरे को Star Rating (1–5 ★) और Return Rating (क्या दोबारा साथ काम करेंगे?) देते हैं। आपकी रेटिंग: ${ratingAvg || 'नया'}${ratingAvg ? '★' : ''} (${retPct}% Return)।`
          : `⭐ After finishing a job, both Worker and Employer rate each other with a Star Rating (1–5 ★) and Return Rating (Would work together again?). Your stats: ${ratingAvg || 'New'}${ratingAvg ? '★' : ''} (${retPct}% Return).`,
        actionTab: 'vlogs',
        actionLabel: isHi ? '⭐ रेटिंग व व्लॉग खोलें' : '⭐ Open Vlog & Ratings',
      };
    }

    if (/profile|edit|kyc|bio|name|phone|प्रोफ़ाइल|नाम/.test(q)) {
      return {
        text: isHi
          ? `👤 आपकी KYC स्थिति: ${kycStatus}। साइडबार में फोटो और ईमेल के ठीक नीचे "My Profile" बटन दबाकर अपना नाम, फोन, बायो और फोटो बदल सकते हैं।`
          : `👤 Your KYC status is "${kycStatus}". Click "My Profile (Edit)" right below your photo and bio in the sidebar to update your details anytime.`,
        actionTab: 'profile',
        actionLabel: isHi ? '👤 मेरी प्रोफ़ाइल खोलें' : '👤 Open My Profile',
      };
    }

    if (/chat|message|employer|चैट|मैसेज/.test(q)) {
      return {
        text: isHi
          ? '💬 "Chat" में बाईं तरफ से किसी एक व्यक्ति (Employer) को चुनें — तभी उनकी चैट खुलेगी और आप सुरक्षित मैसेज भेज पाएंगे।'
          : '💬 In "Chat", first tap any person from the People & Chats list on the left — their direct conversation opens immediately and you can message them.',
        actionTab: 'messages',
        actionLabel: isHi ? '💬 चैट खोलें' : '💬 Open Direct Chat',
      };
    }

    return {
      text: isHi
        ? `🤖 नमस्ते! मैं WorkBridge साथी हूँ। अभी आपके वॉलेट में ₹${walletBal} हैं और ${skillsUsed}/3 स्किल जुड़े हैं। आप नीचे किसी भी बटन पर क्लिक करके काम खोज सकते हैं, QR स्कैन कर सकते हैं या सवाल पूछ सकते हैं!`
        : `🤖 Hi! I am WorkBridge Saathi. Right now your Wallet has ₹${walletBal} and ${skillsUsed}/3 skills pinned. Tap a quick option below or ask me anything about Jobs, Instant Shifts, QR Scanner, Ratings, or UPI Payouts!`,
      actionTab: 'gigs',
      actionLabel: isHi ? '🔍 काम खोजें' : '🔍 Browse Jobs',
    };
  }

  function initWorkerChatbot(getContextFn) {
    const inlineRoot = document.querySelector('[data-worker-chatbot-inline]');
    const drawerRoot = document.querySelector('[data-worker-chatbot-drawer]');
    const fabBtn = document.querySelector('[data-worker-chatbot-fab]');
    const closeDrawerBtn = document.querySelector('[data-close-chatbot-drawer]');

    const renderBotInside = (container) => {
      if (!container) return;
      const isHi = getLang() === 'hi';
      container.innerHTML = `
        <div class="wb-bot-thread" data-bot-thread></div>
        <div class="filter-chip-row" style="margin-top:8px;">
          <button class="filter-chip" type="button" data-bot-ask="find work">${isHi ? '🔍 काम कैसे खोजें?' : '🔍 Find Work'}</button>
          <button class="filter-chip" type="button" data-bot-ask="instant jobs">${isHi ? '⚡ तुरंत काम' : '⚡ Instant Jobs'}</button>
          <button class="filter-chip" type="button" data-bot-ask="qr scan">${isHi ? '📷 QR स्कैन व पेमेंट' : '📷 QR Scan & Pay'}</button>
          <button class="filter-chip" type="button" data-bot-ask="skill video">${isHi ? '🎥 30s–1m वीडियो' : '🎥 30s–1m Video'}</button>
          <button class="filter-chip" type="button" data-bot-ask="wallet upi">${isHi ? '💰 वॉलेट व UPI' : '💰 Wallet & UPI'}</button>
          <button class="filter-chip" type="button" data-bot-ask="wage talks shift timer">${isHi ? '🤝 Wage Talks / Timer' : '🤝 Wage Talks & Timer'}</button>
          <button class="filter-chip" type="button" data-bot-ask="rating return">${isHi ? '⭐ Star & Return Rating' : '⭐ Star & Return Rating'}</button>
        </div>
        <form data-bot-form style="display:flex;gap:8px;margin-top:8px;">
          <input type="text" name="prompt" placeholder="${isHi ? 'अपना सवाल यहाँ लिखें... (उदा. पैसे कब मिलेंगे?)' : 'Ask anything... (e.g. How do I scan QR or get paid?)'}" required>
          <button class="btn btn-worker btn-sm" type="submit">${isHi ? 'पूछें' : 'Ask'}</button>
        </form>
      `;

      const thread = container.querySelector('[data-bot-thread]');
      const pushMsg = (who, replyObj) => {
        const div = document.createElement('div');
        div.className = `wb-bot-msg ${who}`;
        if (who === 'user') {
          div.textContent = replyObj;
        } else {
          const actionBtn = replyObj.actionTab
            ? `<div style="margin-top:8px;"><button class="btn btn-outline btn-sm" type="button" data-bot-go="${escapeBotHtml(replyObj.actionTab)}" ${replyObj.triggerInstant ? 'data-bot-instant="1"' : ''}>${escapeBotHtml(replyObj.actionLabel)}</button></div>`
            : '';
          div.innerHTML = `<div>${escapeBotHtml(replyObj.text)}</div>${actionBtn}`;
        }
        thread.appendChild(div);
        thread.scrollTop = thread.scrollHeight;
      };

      const ctx = typeof getContextFn === 'function' ? getContextFn() : {};
      pushMsg('bot', buildBotReply('welcome', ctx));

      const handlePrompt = (text) => {
        const clean = String(text || '').trim();
        if (!clean) return;
        pushMsg('user', clean);
        const latestCtx = typeof getContextFn === 'function' ? getContextFn() : {};
        pushMsg('bot', buildBotReply(clean, latestCtx));
      };

      container.querySelectorAll('[data-bot-ask]').forEach((chip) => {
        chip.addEventListener('click', () => handlePrompt(chip.getAttribute('data-bot-ask')));
      });

      const form = container.querySelector('[data-bot-form]');
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = form.prompt.value;
        form.reset();
        handlePrompt(val);
      });

      container.addEventListener('click', (e) => {
        const goBtn = e.target.closest('[data-bot-go]');
        if (!goBtn) return;
        const tab = goBtn.getAttribute('data-bot-go');
        if (goBtn.getAttribute('data-bot-instant') === '1') {
          document.querySelector('[data-quick-instant-gigs]')?.click();
        } else {
          window.WorkBridge?.switchTab(tab);
        }
      });
    };

    const renderBoth = () => {
      renderBotInside(inlineRoot);
      renderBotInside(drawerRoot);
    };

    renderBoth();
    document.addEventListener('wb:langchange', renderBoth);

    if (fabBtn) {
      fabBtn.addEventListener('click', () => {
        const drawerWrap = fabBtn.closest('body')?.querySelector('[data-worker-chatbot-drawer-wrap]');
        if (drawerWrap) drawerWrap.classList.toggle('hidden');
      });
    }
    if (closeDrawerBtn) {
      closeDrawerBtn.addEventListener('click', () => {
        document.querySelector('[data-worker-chatbot-drawer-wrap]')?.classList.add('hidden');
      });
    }
  }

  function buildEmployerBotReply(queryRaw, ctx = {}) {
    const q = String(queryRaw || '').toLowerCase();
    const isHi = getLang() === 'hi';
    const openGigs = Number(ctx.openGigs ?? 0);
    const hiredCount = Number(ctx.hiredCount ?? 0);
    const escrowHeld = Number(ctx.escrowHeld ?? 0);

    if (/hire|resume|video|applicant|worker|चुनें|हायर|रिज़्यूमे/.test(q)) {
      return {
        text: isHi
          ? `👥 "Workers & Hire" टैब में जाकर हर वर्कर का रिज़्यूमे, 30s–1m स्किल वीडियो, आधार AI वेरिफिकेशन और रेटिंग देखें, फिर "Hire" बटन दबाएं। अभी ${hiredCount} वर्कर हायर हैं।`
          : `👥 Open "Workers, Resume & Hire" to watch a worker's 30s–1m skill video, inspect their Resume, Aadhaar AI status & Star/Return Rating, and click "Hire" before locking escrow or generating QR (${hiredCount} hired currently).`,
        actionTab: 'applicants',
        actionLabel: isHi ? '👥 वर्कर देखें व हायर करें' : '👥 View Workers & Hire',
      };
    }

    if (/qr|scanner|unique|punch|चेक|स्कैनर/.test(q)) {
      return {
        text: isHi
          ? '📷 बिना वर्कर को हायर किए QR नहीं बनेगा। हर हायर किए गए वर्कर के लिए अलग Unique QR बनता है जो सिर्फ WorkBridge के इन-ऐप स्कैनर से ही स्कैन होता है।'
          : '📷 You must hire a worker first before generating a QR. Each hired worker gets their own unique QR token, and external phone cameras cannot scan it—only their WorkBridge Worker App Scanner!',
        actionTab: 'attendance',
        actionLabel: isHi ? '📷 Unique QR खोलें' : '📷 Open Unique Shift QR',
      };
    }

    if (/pay|escrow|razorpay|money|एस्क्रो|पेमेंट/.test(q)) {
      return {
        text: isHi
          ? `💳 अभी ₹${escrowHeld} एस्क्रो में सुरक्षित है। Razorpay से प्री-पे करने पर पैसा एस्क्रो में रहता है और काम के बाद Punch-Out QR स्कैन होते ही वर्कर को मिल जाता है।`
          : `💳 Currently ₹${escrowHeld} is locked safely in Escrow. Pre-pay via Razorpay to unlock Punch-In QR — funds stay held safely and auto-release when the worker scans Punch-Out QR!`,
        actionTab: 'payments',
        actionLabel: isHi ? '💳 Razorpay एस्क्रो खोलें' : '💳 Open Razorpay Escrow',
      };
    }

    if (/timer|alarm|rating|rate|टाइमर|अलार्म|रेटिंग/.test(q)) {
      return {
        text: isHi
          ? '⏱️ जैसे ही वर्कर Punch-In QR स्कैन करता है, तय घंटों का लाइव टाइमर चलता है। समय पूरा होने पर दोनों को अलार्म और Punch-Out का नोटिफिकेशन आता है, फिर Thank You और Star/Return रेटिंग होती है!'
          : '⏱️ When your hired worker scans Punch-In QR, both dashboards start a Live Shift Countdown. When work hours end, both get an alarm chime + notification to scan Punch-Out QR, followed by Thank You & Star/Return Rating!',
        actionTab: 'shifts',
        actionLabel: isHi ? '⏱️ लाइव शिफ्ट देखें' : '⏱️ View Live Timers',
      };
    }

    return {
      text: isHi
        ? `नमस्ते! मैं WorkBridge Employer Saathi हूँ। आपके अभी ${openGigs} सक्रिय गिग और ${hiredCount} हायर वर्कर हैं। पूछें: वर्कर कैसे हायर करें, Razorpay Escrow, या Unique QR कैसे बनाएं?`
        : `Hi! I am WorkBridge Employer Saathi (${openGigs} open gigs, ${hiredCount} hired workers). Ask me how to review worker Resumes/Videos, Hire, Lock Razorpay Escrow, Generate Unique QR, or Rate Workers!`,
      actionTab: 'post-gig',
      actionLabel: isHi ? '⚡ नया काम पोस्ट करें' : '⚡ Post Instant / Scheduled Gig',
    };
  }

  function initEmployerChatbot(getContextFn) {
    const inlineRoot = document.querySelector('[data-emp-chatbot-inline]');
    const drawerRoot = document.querySelector('[data-emp-chatbot-drawer]');
    const fabBtn = document.querySelector('[data-emp-chatbot-fab]');
    const closeDrawerBtn = document.querySelector('[data-close-emp-chatbot-drawer]');
    if (!inlineRoot && !drawerRoot) return;

    const renderBotInside = (container) => {
      if (!container) return;
      const isHi = getLang() === 'hi';
      container.innerHTML = `
        <div class="wb-bot-messages" data-emp-bot-thread></div>
        <div class="filter-chip-row" style="margin-top:8px;">
          <button class="filter-chip" type="button" data-emp-bot-ask="hire resume video">${isHi ? '👥 रिज़्यूमे देखें व हायर करें' : '👥 Review Resume & Hire'}</button>
          <button class="filter-chip" type="button" data-emp-bot-ask="unique qr">${isHi ? '📷 अलग QR नियम' : '📷 Unique QR Rules'}</button>
          <button class="filter-chip" type="button" data-emp-bot-ask="razorpay escrow">${isHi ? '💳 एस्क्रो पेमेंट' : '💳 Razorpay Escrow'}</button>
          <button class="filter-chip" type="button" data-emp-bot-ask="timer alarm rating">${isHi ? '⏱️ टाइमर व रेटिंग' : '⏱️ Timer & Ratings'}</button>
        </div>
        <form data-emp-bot-form style="display:flex;gap:8px;margin-top:8px;">
          <input type="text" name="prompt" placeholder="${isHi ? 'सवाल पूछें...' : 'Ask Employer Assistant...'}" required>
          <button class="btn btn-primary btn-sm" type="submit">${isHi ? 'पूछें' : 'Ask'}</button>
        </form>
      `;

      const thread = container.querySelector('[data-emp-bot-thread]');
      const pushMsg = (who, replyObj) => {
        const div = document.createElement('div');
        div.className = `wb-bot-msg ${who}`;
        if (who === 'user') {
          div.textContent = replyObj;
        } else {
          const actionBtn = replyObj.actionTab
            ? `<div style="margin-top:8px;"><button class="btn btn-outline btn-sm" type="button" data-emp-bot-go="${escapeBotHtml(replyObj.actionTab)}">${escapeBotHtml(replyObj.actionLabel)}</button></div>`
            : '';
          div.innerHTML = `<div>${escapeBotHtml(replyObj.text)}</div>${actionBtn}`;
        }
        thread.appendChild(div);
        thread.scrollTop = thread.scrollHeight;
      };

      pushMsg('bot', buildEmployerBotReply('welcome', typeof getContextFn === 'function' ? getContextFn() : {}));
      const handlePrompt = (text) => {
        const clean = String(text || '').trim();
        if (!clean) return;
        pushMsg('user', clean);
        pushMsg('bot', buildEmployerBotReply(clean, typeof getContextFn === 'function' ? getContextFn() : {}));
      };

      container.querySelectorAll('[data-emp-bot-ask]').forEach((chip) => {
        chip.addEventListener('click', () => handlePrompt(chip.getAttribute('data-emp-bot-ask')));
      });
      container.querySelector('[data-emp-bot-form]').addEventListener('submit', (e) => {
        e.preventDefault();
        const val = e.target.prompt.value;
        e.target.reset();
        handlePrompt(val);
      });
      container.addEventListener('click', (e) => {
        const goBtn = e.target.closest('[data-emp-bot-go]');
        if (goBtn) window.WorkBridge?.switchTab(goBtn.getAttribute('data-emp-bot-go'));
      });
    };

    const renderBoth = () => {
      renderBotInside(inlineRoot);
      renderBotInside(drawerRoot);
    };
    renderBoth();
    document.addEventListener('wb:langchange', renderBoth);

    if (fabBtn) {
      fabBtn.addEventListener('click', () => {
        document.querySelector('[data-emp-chatbot-drawer-wrap]')?.classList.toggle('hidden');
      });
    }
    if (closeDrawerBtn) {
      closeDrawerBtn.addEventListener('click', () => {
        document.querySelector('[data-emp-chatbot-drawer-wrap]')?.classList.add('hidden');
      });
    }
  }

  window.WorkBridgeChatbot = {
    initWorkerChatbot,
    initEmployerChatbot,
    buildBotReply,
    buildEmployerBotReply,
  };
})();
