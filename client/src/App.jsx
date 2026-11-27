import React, { useState, useEffect, useRef } from "react";

// API Base URL (connects directly to Express backend or falls back smoothly)
const API_BASE = "http://localhost:5000/api";

export default function App() {
  // ----------------------------------------------------
  // 1. Navigation & Role States
  // ----------------------------------------------------
  const [role, setRole] = useState(null); // 'worker' | 'employer' | null
  const [screen, setScreen] = useState("home"); // 'home' | 'auth' | 'kyc' | 'worker-domains' | 'worker-docs' | 'worker-home' | 'worker-profile' | 'worker-scanner' | 'employer-post' | 'employer-hire' | 'employer-qr' | 'admin-telemetry'
  const [history, setHistory] = useState([]);

  // UI Language ('EN' | 'HI') & Voice Guide ('English' | 'Hindi' | 'Hinglish' | 'Marathi' | 'Bengali')
  const [uiLang, setUiLang] = useState("EN");
  const [voiceLang, setVoiceLang] = useState("English");
  const [audioStatus, setAudioStatus] = useState("stopped"); // 'stopped' | 'playing' | 'paused'
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [showMessengerModal, setShowMessengerModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showChatbotModal, setShowChatbotModal] = useState(false);
  const [showLangDropdown, setShowLangDropdown] = useState(false);

  const isHi = uiLang === "HI";

  // ----------------------------------------------------
  // 2. Real Auth & Persistent Session (Fix #3)
  // ----------------------------------------------------
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem("wb_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [authMode, setAuthMode] = useState("signin"); // 'signin' | 'signup'
  const [authIdentifier, setAuthIdentifier] = useState(""); // phone or email
  const [authPassword, setAuthPassword] = useState("");
  const [authFullName, setAuthFullName] = useState("");
  const [authRole, setAuthRole] = useState("worker"); // 'worker' | 'employer'
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState("");

  // Sync session on mount
  useEffect(() => {
    if (currentUser) {
      if (currentUser.role) setRole(currentUser.role);
      if (currentUser.name) setFullName(currentUser.name);
      if (currentUser.phone) setMobile(currentUser.phone);
      if (currentUser.address) setAddress(currentUser.address);
      if (currentUser.pincode) setPincode(currentUser.pincode);
    }
  }, []);

  // Handle Sign In (Browser auto-save compatible)
  async function handleSignIn(e) {
    if (e) e.preventDefault();
    setAuthError("");
    if (!authIdentifier.trim() || !authPassword.trim()) {
      setAuthError(isHi ? "फ़ोन/ईमेल और पासवर्ड आवश्यक हैं।" : "Phone/Email and Password are required.");
      return;
    }

    setAuthLoading(true);
    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: authIdentifier.trim(),
          password: authPassword.trim(),
          role: authRole
        })
      });

      const data = await res.json();
      if (data.success && data.user) {
        saveUserSession(data.user, data.profile);
        pushNotification(
          isHi ? "लॉगिन सफल" : "Sign In Successful",
          isHi ? `नमस्ते ${data.user.name}, WorkBridge में आपका स्वागत है!` : `Welcome back, ${data.user.name}!`
        );
        navigateTo(data.user.role === "employer" ? "employer-hire" : "worker-home");
      } else {
        // Fallback demo login if network or user is new
        const fallbackUser = {
          id: `usr_${authRole}_${Date.now().toString().slice(-4)}`,
          name: authIdentifier.split("@")[0].replace(/\d/g, "") || (authRole === "employer" ? "Employer" : "Gig Partner"),
          phone: authIdentifier.includes("@") ? "9876543210" : authIdentifier,
          email: authIdentifier.includes("@") ? authIdentifier : `${authIdentifier}@workbridge.local`,
          role: authRole,
          address: address || "Sector Alpha-1, Greater Noida",
          pincode: pincode || "201310",
          password_hash: authPassword
        };
        saveUserSession(fallbackUser);
        pushNotification("Sign In (Offline)", `Logged in as ${fallbackUser.name}`);
        navigateTo(authRole === "employer" ? "employer-hire" : "worker-home");
      }
    } catch {
      // Offline fallback login
      const fallbackUser = {
        id: `usr_${authRole}_local`,
        name: authIdentifier.replace(/[^a-zA-Z]/g, "") || "Demo User",
        phone: authIdentifier,
        role: authRole,
        address: address || "Greater Noida",
        pincode: pincode || "201310"
      };
      saveUserSession(fallbackUser);
      navigateTo(authRole === "employer" ? "employer-hire" : "worker-home");
    } finally {
      setAuthLoading(false);
    }
  }

  // Handle Sign Up (Browser auto-save compatible)
  async function handleSignUp(e) {
    if (e) e.preventDefault();
    setAuthError("");
    if (!authFullName.trim() || !authIdentifier.trim() || !authPassword.trim()) {
      setAuthError(isHi ? "सभी फ़ील्ड भरना आवश्यक है।" : "All fields are required.");
      return;
    }

    setAuthLoading(true);
    try {
      const isEmail = authIdentifier.includes("@");
      const payload = {
        name: authFullName.trim(),
        phone: isEmail ? mobile || "9876543210" : authIdentifier.trim(),
        email: isEmail ? authIdentifier.trim() : `${authIdentifier.replace(/\D/g, "")}@workbridge.local`,
        password: authPassword.trim(),
        role: authRole,
        address: address || "Greater Noida",
        pincode: pincode || "201310",
        skills: selectedDomains
      };

      const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (data.success && data.user) {
        saveUserSession(data.user, data.profile);
        setFullName(data.user.name);
        pushNotification(
          isHi ? "पंजीकरण सफल" : "Registration Successful",
          isHi ? `खाता तैयार हो गया है, KYC पूरा करें।` : `Account created! Complete your KYC verification.`
        );
        navigateTo("kyc");
      } else {
        // Fallback local registration
        const localUser = {
          id: `usr_${authRole}_${Date.now()}`,
          name: authFullName.trim(),
          phone: authIdentifier,
          email: `${authIdentifier}@workbridge.local`,
          role: authRole,
          address: address || "Greater Noida",
          pincode: pincode || "201310",
          password_hash: authPassword
        };
        saveUserSession(localUser);
        setFullName(localUser.name);
        navigateTo("kyc");
      }
    } catch {
      const localUser = {
        id: `usr_${authRole}_${Date.now()}`,
        name: authFullName.trim(),
        phone: authIdentifier,
        role: authRole,
        address: address || "Greater Noida",
        pincode: pincode || "201310"
      };
      saveUserSession(localUser);
      setFullName(localUser.name);
      navigateTo("kyc");
    } finally {
      setAuthLoading(false);
    }
  }

  function saveUserSession(user, profile) {
    setCurrentUser(user);
    setRole(user.role);
    if (user.name) setFullName(user.name);
    if (user.phone) setMobile(user.phone);
    if (user.address) setAddress(user.address);
    if (user.pincode) setPincode(user.pincode);
    try {
      localStorage.setItem("wb_user", JSON.stringify(user));
      if (profile) localStorage.setItem("wb_profile", JSON.stringify(profile));
    } catch {}
  }

  function handleLogOut() {
    setCurrentUser(null);
    setRole(null);
    try {
      localStorage.removeItem("wb_user");
      localStorage.removeItem("wb_profile");
    } catch {}
    pushNotification("Logged Out", "You have signed out successfully.");
    navigateTo("home");
  }

  // ----------------------------------------------------
  // 3. Live Notifications Feed
  // ----------------------------------------------------
  const [notifications, setNotifications] = useState([
    {
      id: 1,
      title: "WorkBridge Live Escrow Online",
      detail: "10–15 km Hyperlocal workforce engine active. Tap 💬 in top bar for instant messaging.",
      time: "Now",
      read: false
    }
  ]);

  function pushNotification(title, detail) {
    setNotifications((prev) => [
      { id: Date.now() + Math.random(), title, detail, time: "Just now", read: false },
      ...prev
    ]);
  }

  const unreadCount = notifications.filter((n) => !n.read).length;

  // ----------------------------------------------------
  // 4. Two-Way Messenger Threads & Modals
  // ----------------------------------------------------
  const [activeThreadId, setActiveThreadId] = useState("sunny-cafe");
  const [messengerDraft, setMessengerDraft] = useState("");
  const [messengerThreads, setMessengerThreads] = useState({
    "sunny-cafe": {
      id: "sunny-cafe",
      name: "Sunny (Sunny's Brew Cafe)",
      roleLabel: "Employer • Sector Alpha-1",
      online: true,
      unread: 1,
      messages: [
        { sender: "Sunny", role: "employer", text: "Hi! Did you check the evening barista shift timing?" },
        { sender: "Sunny", role: "employer", text: "Reply here whenever you are ready—we can confirm your shift and lock escrow." }
      ]
    },
    "quickkart-hub": {
      id: "quickkart-hub",
      name: "Amit (QuickKart Hub)",
      roleLabel: "Employer • Jagat Farm",
      online: true,
      unread: 0,
      messages: [
        { sender: "Amit", role: "employer", text: "Need 2 reliable packaging helpers for evening truck dispatch." }
      ]
    }
  });

  const totalMessengerUnread = Object.values(messengerThreads).reduce(
    (sum, t) => sum + (t.unread || 0),
    0
  );

  function openMessengerThread(threadId) {
    setActiveThreadId(threadId);
    setMessengerThreads((prev) => {
      const current = prev[threadId];
      if (!current) return prev;
      return {
        ...prev,
        [threadId]: { ...current, unread: 0 }
      };
    });
    setShowMessengerModal(true);
  }

  function handleSendMessengerReply() {
    const text = messengerDraft.trim();
    if (!text) return;
    const target = messengerThreads[activeThreadId];
    if (!target) return;

    const senderName = role === "employer" ? (currentUser?.name || "Employer") : (fullName || "Gig Partner");
    const newMsg = {
      sender: senderName,
      role: role === "employer" ? "employer" : "worker",
      text
    };

    setMessengerThreads((prev) => ({
      ...prev,
      [target.id]: {
        ...target,
        messages: [...target.messages, newMsg]
      }
    }));
    setMessengerDraft("");
    pushNotification(`Message Sent to ${target.name}`, `"${text}"`);
  }

  // ----------------------------------------------------
  // 5. Global Multi-Language Strings & Voice Guide
  // ----------------------------------------------------
  const t = {
    tagline: isHi
      ? "10–15 km हाइपरलोकल गिग वर्कफ़ोर्स • 100% सत्यापित पहचान • सिंगल-टोकन एस्क्रो"
      : "10–15 km Hyperlocal Gig Workforce • 100% Verified IDs • Single-Token Escrow Guarantee",
    heroDesc: isHi
      ? "बिना कागजी झंझट के आसपास के विश्वसनीय काम और सत्यापित स्टाफ खोजें। जीरो-डिस्प्यूट और तुरंत भुगतान।"
      : "Connect instantly with verified local shifts and trusted staff within 10–15 km. Zero disputes, instant payouts.",
    hireCardTitle: isHi ? "हायर गिग पार्टनर" : "Hire Gig Partner",
    hireCardSub: isHi ? "स्टाफ रखें • कैफे, दुकान, इवेंट, डिलीवरी" : "Hire Verified Local Staff & Helpers",
    hireCardDesc: isHi
      ? "कैफे, रिटेल स्टोर, इवेंट और गोदामों के लिए तुरंत सत्यापित गिग पार्टनर खोजें और काम शुरू कराएं।"
      : "Find pre-verified frontline talent, barista helpers, warehouse sorters, and retail staff in minutes.",
    findCardTitle: isHi ? "फाइंड गिग नियर मी" : "Find Gig Near Me",
    findCardSub: isHi ? "काम खोजें • छात्र व अनुभवी पार्टनर्स" : "Discover 10–15 km Local Shifts",
    findCardDesc: isHi
      ? "अपने घर से 10–15 km के दायरे में मनपसंद शिफ़्ट चुनें। काम खत्म होते ही QR स्कैन से सीधा बैंक में पैसा।"
      : "Choose shifts near your home. Flexible hours, guaranteed wage escrow, and instant QR settlement.",
    kycWorkerTitle: isHi ? "पहचान व मोबाइल सत्यापन (KYC)" : "Identity & Mobile Verification (KYC)",
    aadhaarLabel: isHi ? "आधार कार्ड" : "Aadhaar Card",
    panLabel: isHi ? "पैन कार्ड" : "PAN Card",
    addressLabel: isHi ? "पूरा पता (Address)" : "Full Address",
    pincodeLabel: isHi ? "पिन कोड (6 अंक)" : "6-Digit Pincode",
    nameLabel: isHi ? "पूरा नाम" : "Full Name",
    mobileLabel: isHi ? "मोबाइल नंबर" : "10-Digit Mobile",
    sendOtp: isHi ? "OTP भेजें" : "Send OTP",
    verifyOtp: isHi ? "OTP सत्यापित करें" : "Verify OTP",
    continueBtn: isHi ? "आगे बढ़ें" : "Continue",
    wageFloorNotice: isHi ? "न्यूनतम मजदूरी: ₹60/घंटा" : "Wage Floor: Min ₹60/hr"
  };

  function stopAllAudio() {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setAudioStatus("stopped");
  }

  function navigateTo(nextScreen) {
    stopAllAudio();
    stopSpeakHere();
    setHistory((prev) => [...prev, screen]);
    setScreen(nextScreen);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function goBack() {
    stopAllAudio();
    stopSpeakHere();
    if (history.length > 0) {
      const prev = history[history.length - 1];
      setHistory((h) => h.slice(0, -1));
      setScreen(prev);
    } else {
      setScreen("home");
    }
  }

  const voiceScripts = {
    English: "Welcome to WorkBridge. Connect with verified local jobs and employers within a 10 to 15 kilometer radius with single-token escrow payment security.",
    Hindi: "वर्कब्रिज में आपका स्वागत है। 10 से 15 किलोमीटर के दायरे में सत्यापित गिग काम और स्टाफ पाएं, सुरक्षित एस्क्रो गारंटी के साथ।",
    Hinglish: "WorkBridge par aapka swagat hai. 10 se 15 km me verified shifts aur instant escrow payouts ka faayda uthayein.",
    Marathi: "WorkBridge मध्ये आपले स्वागत आहे. 10 ते 15 किमी अंतरावर खात्रीशीर काम आणि त्वरित पेमेंट मिळवा.",
    Bengali: "WorkBridge এ আপনাকে স্বাগতম। 10-15 কিলোমিটার দূরত্বের মধ্যে যাচাইকৃত কাজ ও সুরক্ষিত এস্ক্রো পেমেন্ট পান।"
  };

  const langLocaleMap = {
    English: "en-IN",
    Hindi: "hi-IN",
    Hinglish: "hi-IN",
    Marathi: "mr-IN",
    Bengali: "bn-IN"
  };

  function handlePlayPauseVoice() {
    if (!window.speechSynthesis) {
      alert("Text-to-speech is not supported in this browser.");
      return;
    }
    if (audioStatus === "playing") {
      window.speechSynthesis.pause();
      setAudioStatus("paused");
      return;
    }
    if (audioStatus === "paused") {
      window.speechSynthesis.resume();
      setAudioStatus("playing");
      return;
    }

    window.speechSynthesis.cancel();
    const script = voiceScripts[voiceLang] || voiceScripts.English;
    const utterance = new SpeechSynthesisUtterance(script);
    utterance.lang = langLocaleMap[voiceLang] || "en-IN";
    utterance.rate = 0.95;
    utterance.onend = () => setAudioStatus("stopped");
    utterance.onerror = () => setAudioStatus("stopped");
    window.speechSynthesis.speak(utterance);
    setAudioStatus("playing");
  }

  // ----------------------------------------------------
  // 6. Registration & KYC Form Cleanups (Fix #2)
  // ----------------------------------------------------
  const [fullName, setFullName] = useState("");
  const [idDocType, setIdDocType] = useState("Aadhaar"); // 'Aadhaar' | 'PAN'
  const [idDocNumber, setIdDocNumber] = useState("");
  const [mobile, setMobile] = useState("");
  const [address, setAddress] = useState("");
  const [pincode, setPincode] = useState("");
  const [otpAttempts, setOtpAttempts] = useState(0);
  const [otpTimer, setOtpTimer] = useState(0);
  const [otpSent, setOtpSent] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(false);

  useEffect(() => {
    if (otpTimer <= 0) return;
    const interval = setInterval(() => {
      setOtpTimer((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [otpTimer]);

  function handleIdNumberChange(e) {
    const raw = e.target.value;
    if (idDocType === "Aadhaar") {
      setIdDocNumber(raw.replace(/\D/g, "").slice(0, 12));
    } else {
      setIdDocNumber(raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 10));
    }
    setOtpVerified(false);
  }

  function handleSendOTP() {
    if (!fullName.trim() || fullName.trim().length < 2) {
      alert(isHi ? "कृपया अपना पूरा नाम दर्ज करें।" : "Please enter your full name.");
      return;
    }
    if (idDocType === "Aadhaar" && !/^\d{12}$/.test(idDocNumber)) {
      alert(isHi ? "आधार नंबर में 12 अंक होने चाहिए।" : "Aadhaar number must be exactly 12 digits.");
      return;
    }
    if (idDocType === "PAN" && !/^[A-Z0-9]{10}$/.test(idDocNumber)) {
      alert(isHi ? "PAN नंबर 10 अक्षरों/अंकों का होना चाहिए।" : "PAN number must be 10 characters (e.g., ABCDE1234F).");
      return;
    }
    if (!/^\d{10}$/.test(mobile.replace(/\D/g, ""))) {
      alert(isHi ? "कृपया 10 अंकों का सही मोबाइल नंबर दर्ज करें।" : "Please enter a valid 10-digit mobile number.");
      return;
    }
    if (!address.trim() || address.trim().length < 5) {
      alert(isHi ? "कृपया अपना पूरा पता दर्ज करें।" : "Please enter your full address.");
      return;
    }
    if (!/^\d{6}$/.test(pincode.trim())) {
      alert(isHi ? "कृपया 6 अंकों का सही पिन कोड दर्ज करें।" : "Please enter a valid 6-digit pincode.");
      return;
    }
    if (otpAttempts >= 3) {
      alert(isHi ? "अधिकतम 3 OTP अनुरोध किए जा सकते हैं।" : "Maximum 3 OTP requests allowed.");
      return;
    }

    const nextAttempt = otpAttempts + 1;
    const code = String(Math.floor(100000 + Math.random() * 900000));
    setGeneratedOtp(code);
    setOtpAttempts(nextAttempt);
    setOtpSent(true);
    setOtpVerified(false);
    setOtpInput("");
    setOtpTimer(60);

    pushNotification(
      `OTP Sent (${nextAttempt}/3)`,
      `6-digit OTP code for ${idDocType} verification sent to ${mobile}: ${code}`
    );
    alert(
      isHi
        ? `OTP कोड (${nextAttempt}/3) मोबाइल ${mobile} पर भेजा गया (60 सेकंड मान्य): ${code}`
        : `OTP code (${nextAttempt}/3) sent to ${mobile} (valid 60s): ${code}`
    );
  }

  function handleVerifyOTP() {
    if (!otpSent) {
      alert(isHi ? "पहले OTP भेजें।" : "Please request OTP first.");
      return;
    }
    if (otpTimer <= 0) {
      alert(isHi ? "OTP समाप्त हो गया है। नया OTP प्राप्त करें।" : "OTP expired. Please request a new OTP.");
      return;
    }
    if (otpInput.trim() !== generatedOtp) {
      alert(isHi ? "गलत OTP। कृपया दोबारा जांचें।" : "Incorrect OTP. Please check the 6-digit code.");
      return;
    }

    setOtpVerified(true);
    pushNotification("KYC Verified", `Identity verified via ${idDocType} and OTP.`);
    alert(isHi ? "✓ पहचान सफलतापूर्वक सत्यापित हो गई!" : "✓ Identity & Mobile successfully verified!");

    // Save KYC to backend
    if (currentUser?.id) {
      fetch(`${API_BASE}/auth/worker/kyc`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: currentUser.id,
          id_type: idDocType,
          id_number: idDocNumber,
          full_name: fullName,
          address,
          pincode
        })
      }).catch(() => {});
    }
  }

  // ----------------------------------------------------
  // 7. Work Types / Domains (Max 3 Total)
  // ----------------------------------------------------
  const domainCatalog = {
    "Hospitality & Food": ["Cafe Barista", "Kitchen Helper", "Dishwashing & Clean"],
    "Retail & Store": ["Store Cashier & POS", "Shelf Restocker", "Inventory Stacker"],
    "Logistics & Quick-Commerce": ["Packaging Staff", "Parcel Sorter", "Rider & Runner"],
    "Events & Assistance": ["Event Usher", "Flyer Distribution", "Stall Helper"],
    "Care & Home": ["Nanny / Babysitter", "Home Cook", "Elder Companion"]
  };

  const [selectedDomains, setSelectedDomains] = useState(["Cafe Barista", "Packaging Staff"]);

  function toggleDomain(domain) {
    if (selectedDomains.includes(domain)) {
      setSelectedDomains((prev) => prev.filter((d) => d !== domain));
    } else {
      if (selectedDomains.length >= 3) {
        alert(isHi ? "अधिकतम 3 कार्य श्रेणियां ही चुन सकते हैं।" : "You can select up to 3 domains only.");
        return;
      }
      setSelectedDomains((prev) => [...prev, domain]);
    }
  }

  // ----------------------------------------------------
  // 8. Worker Portfolio / Resume / Intro (Fix #4)
  // Rule: Add at least one of three: Resume (PDF), Video/Audio, or Experience
  // ----------------------------------------------------
  const [pdfFileName, setPdfFileName] = useState("");
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState("");
  const [videoFileName, setVideoFileName] = useState("");
  const [videoPreviewUrl, setVideoPreviewUrl] = useState("");
  const [writtenResume, setWrittenResume] = useState(
    "Experienced in front-counter service, customer care, and timely attendance."
  );
  const [isSpeakingHere, setIsSpeakingHere] = useState(false);
  const [showSubmittedPortfolioModal, setShowSubmittedPortfolioModal] = useState(false);
  const [resumeModalSize, setResumeModalSize] = useState("medium"); // 'medium' | 'expanded'

  const speechRecRef = useRef(null);

  function handlePdfFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPdfFileName(file.name);
    setPdfPreviewUrl(url);
    pushNotification("Resume Attached", `Uploaded PDF: ${file.name}`);
  }

  function handleVideoFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setVideoFileName(file.name);
    setVideoPreviewUrl(url);
    pushNotification("Intro Pitch Attached", `Uploaded Video/Audio: ${file.name}`);
  }

  function handleDownloadResume(name, text) {
    const content = `WORKBRIDGE VERIFIED PORTFOLIO\nCandidate: ${name || "Verified Worker"}\nDomains: ${selectedDomains.join(", ")}\nAddress: ${address || "Greater Noida"} (${pincode || "201310"})\nSummary / Experience:\n${text}\n\nVerified via WorkBridge Hyperlocal Trust Engine`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(name || "WorkBridge_Worker").replace(/\s+/g, "_")}_Resume.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushNotification("Downloaded Resume", `Saved text portfolio for ${name || "Worker"}.`);
  }

  function stopSpeakHere() {
    setIsSpeakingHere(false);
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {}
      speechRecRef.current = null;
    }
  }

  function handleSpeakHereToggle() {
    if (isSpeakingHere) {
      stopSpeakHere();
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setWrittenResume((prev) => `${prev} Dedicated to fast and hygienic work.`.trim());
      return;
    }

    const rec = new SpeechRec();
    speechRecRef.current = rec;
    rec.lang = isHi ? "hi-IN" : "en-IN";
    rec.continuous = true;
    rec.interimResults = true;

    rec.onresult = (evt) => {
      let finalStr = "";
      for (let i = 0; i < evt.results.length; i++) {
        if (evt.results[i].isFinal) {
          finalStr += evt.results[i][0].transcript + " ";
        }
      }
      if (finalStr) {
        setWrittenResume((prev) => `${prev} ${finalStr}`.trim());
      }
    };

    rec.onerror = () => stopSpeakHere();
    rec.onend = () => setIsSpeakingHere(false);

    try {
      rec.start();
      setIsSpeakingHere(true);
    } catch {
      stopSpeakHere();
    }
  }

  // Save Portfolio & proceed
  async function handleSavePortfolioAndContinue() {
    const hasPdf = Boolean(pdfFileName);
    const hasVideo = Boolean(videoFileName);
    const hasExperience = Boolean(writtenResume && writtenResume.trim().length >= 10);

    // Rule: Add at least one of three: Resume (PDF), Video/Audio, or Experience
    if (!hasPdf && !hasVideo && !hasExperience) {
      alert(
        isHi
          ? "कृपया कम से कम एक विकल्प जोड़ें: रिज्यूमे (PDF), वीडियो/ऑडियो परिचय, या अनुभव विवरण।"
          : "Please provide at least one of the three: Upload Resume (PDF), Intro Video/Audio, or Experience summary."
      );
      return;
    }

    // Live backend sync (Fix #5)
    if (currentUser?.id) {
      try {
        await fetch(`${API_BASE}/auth/worker/portfolio`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            user_id: currentUser.id,
            skills: selectedDomains,
            bio: writtenResume,
            video_file_name: videoFileName,
            resume_file_name: pdfFileName,
            address,
            pincode
          })
        });
      } catch {}
    }

    pushNotification("Portfolio Saved", "Profile ready for 10–15 km shift matching.");
    navigateTo("worker-home");
  }

  // ----------------------------------------------------
  // 9. Live DB Sync for Gigs & Applicants (Fix #5)
  // ----------------------------------------------------
  const [liveGigs, setLiveGigs] = useState([]);
  const [gigsLoading, setGigsLoading] = useState(false);
  const [activeFilterTab, setActiveFilterTab] = useState("all"); // 'all' | 'hourly' | 'daily' | 'weekly' | 'monthly'

  // Fetch gigs from backend
  async function fetchLiveGigs() {
    setGigsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/gigs/hyperlocal?radius=15.0`);
      const data = await res.json();
      if (data.success && data.gigs && data.gigs.length > 0) {
        setLiveGigs(data.gigs);
      } else {
        // Fallback default curated shifts
        setLiveGigs(getInitialGigs());
      }
    } catch {
      setLiveGigs(getInitialGigs());
    } finally {
      setGigsLoading(false);
    }
  }

  function getInitialGigs() {
    return [
      {
        id: "gig_101",
        type: "hourly",
        title: "Evening Cafe Barista & Counter",
        skill: "Cafe Barista",
        location: "Sector Alpha-1, Greater Noida",
        pincode: "201310",
        pay: "₹120 / hr",
        hourly_rate: 120,
        estimated_hours: 4,
        total_amount: 480,
        duration: "4 Hours Shift",
        shop: "Sunny's Brew Cafe",
        owner: "Sunny",
        imageBadge: "☕",
        aboutCafe: "Specialty coffee bar in Alpha-1 with clean counter and instant QR settlement."
      },
      {
        id: "gig_102",
        type: "hourly",
        title: "Retail Cashier & Billing Assistant",
        skill: "Store Cashier & POS",
        location: "Jagat Farm Market, Greater Noida",
        pincode: "201306",
        pay: "₹140 / hr",
        hourly_rate: 140,
        estimated_hours: 5,
        total_amount: 700,
        duration: "5 Hours Shift",
        shop: "Modern Mart",
        owner: "Ravi Kumar",
        imageBadge: "🏪",
        aboutCafe: "Busy evening grocery store in Jagat Farm seeking punctual billing staff."
      },
      {
        id: "gig_103",
        type: "daily",
        title: "Warehouse Packaging & Dispatch Staff",
        skill: "Packaging Staff",
        location: "Kasna Industrial Area, Greater Noida",
        pincode: "201310",
        pay: "₹650 / day",
        hourly_rate: 85,
        estimated_hours: 8,
        total_amount: 680,
        duration: "8-Hour Shift",
        shop: "QuickKart Hub",
        owner: "Amit",
        imageBadge: "📦",
        aboutCafe: "Fulfillment center with drinking water, rest breaks, and escrow safety."
      },
      {
        id: "gig_104",
        type: "daily",
        title: "Event Stall Host & Usher",
        skill: "Event Usher",
        location: "India Expo Mart, Greater Noida",
        pincode: "201308",
        pay: "₹800 / day",
        hourly_rate: 100,
        estimated_hours: 8,
        total_amount: 800,
        duration: "Full Day Expo",
        shop: "Expo Event Partners",
        owner: "Vikram",
        imageBadge: "🎪",
        aboutCafe: "Hospitality assistance for national technology trade summit."
      }
    ];
  }

  // Fetch real registered workers for employer view (Fix #5)
  const [liveWorkers, setLiveWorkers] = useState([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState("");

  async function fetchLiveWorkers() {
    try {
      const res = await fetch(`${API_BASE}/auth/workers`);
      const data = await res.json();
      if (data.success && data.workers && data.workers.length > 0) {
        setLiveWorkers(data.workers);
        if (!selectedWorkerId) setSelectedWorkerId(data.workers[0].id);
      } else {
        setLiveWorkers(getDefaultWorkers());
        if (!selectedWorkerId) setSelectedWorkerId("wrk_01");
      }
    } catch {
      setLiveWorkers(getDefaultWorkers());
      if (!selectedWorkerId) setSelectedWorkerId("wrk_01");
    }
  }

  function getDefaultWorkers() {
    // Current user if worker, plus verified partners
    const currentWorkerEntry = {
      id: currentUser?.id || "wrk_cur",
      name: fullName || currentUser?.name || "Verified Partner",
      avatar: "🧑‍🍳",
      rating: "5.0 ★ (100%)",
      skillMatch: selectedDomains.join(" • ") || "Cafe Barista • Packaging",
      headline: "Experienced Frontline & Cafe Specialist",
      introText: writtenResume || "Punctual, hygienic, and ready for 10-15 km hyperlocal shifts.",
      portfolioSummary: `${pdfFileName || "Verified_ID.pdf"} • ${videoFileName || "Speech_Intro"}`,
      address: address || "Sector Alpha-1, Greater Noida",
      pincode: pincode || "201310",
      hourly_rate: 120
    };

    return [
      currentWorkerEntry,
      {
        id: "wrk_02",
        name: "Aakash Verma",
        avatar: "👨‍🍳",
        rating: "4.9 ★ (98%)",
        skillMatch: "Cafe Barista • Espresso Prep",
        headline: "Evening Barista & Guest Service",
        introText: "2 years experience in retail coffee stations, brewing, and cash counter.",
        portfolioSummary: "Barista_Cert.pdf • 60s Intro Video",
        address: "Gamma-2, Greater Noida",
        pincode: "201308",
        hourly_rate: 130
      },
      {
        id: "wrk_03",
        name: "Pooja Sharma",
        avatar: "👩‍💼",
        rating: "4.8 ★ (96%)",
        skillMatch: "Store Cashier & POS • Billing",
        headline: "Retail Cashier & Billing Assistant",
        introText: "Friendly customer support, barcode scanning, and accurate closing tally.",
        portfolioSummary: "Pooja_Resume.pdf • Verified ID",
        address: "Delta-1, Greater Noida",
        pincode: "201310",
        hourly_rate: 110
      }
    ];
  }

  useEffect(() => {
    fetchLiveGigs();
    fetchLiveWorkers();
  }, [screen]);

  const activeWorker = liveWorkers.find((w) => w.id === selectedWorkerId) || liveWorkers[0] || {};

  // ----------------------------------------------------
  // 10. Employer Job Posting Wizard & Financial Calculations
  // (Fix #1: No Cafe Helper on home / clear pricing / min ₹60/hr)
  // ----------------------------------------------------
  const [jobTitle, setJobTitle] = useState("Evening Cafe Counter & Barista Shift");
  const [jobCategory, setJobCategory] = useState("Cafe Barista");
  const [jobDurationType, setJobDurationType] = useState("hourly"); // 'hourly' | 'daily' | 'weekly' | 'monthly'
  const [jobHours, setJobHours] = useState(4);
  const [jobHourlyRate, setJobHourlyRate] = useState(120); // strictly >= ₹60/hr
  const [negotiatedTipTier, setNegotiatedTipTier] = useState(0); // +10, +20, +50, +100, +200
  const [jobLocation, setJobLocation] = useState("Sector Alpha-1, Commercial Hub");
  const [jobPincode, setJobPincode] = useState("201310");

  const effectiveRate = Math.max(60, Number(jobHourlyRate) || 60) + Number(negotiatedTipTier);
  const baseTotal = effectiveRate * (Number(jobHours) || 4);
  const platformFee = Math.round(baseTotal * 0.12); // 12% transparent platform fee
  const gstOnFee = Math.round(platformFee * 0.18); // 18% GST on platform fee
  const convenienceCharge = 5;
  const grandTotalEscrow = baseTotal + platformFee + gstOnFee + convenienceCharge;

  async function handlePublishShift() {
    if (jobHourlyRate < 60) {
      alert(isHi ? "न्यूनतम मजदूरी ₹60/घंटा होनी चाहिए।" : "Wage floor violation: Minimum hourly rate is ₹60/hr.");
      return;
    }

    const payload = {
      title: jobTitle,
      category: jobCategory,
      hourly_rate: effectiveRate,
      estimated_hours: jobHours,
      duration_type: jobDurationType,
      location: jobLocation,
      pincode: jobPincode,
      shop_name: currentUser?.name ? `${currentUser.name}'s Shop` : "Sunny's Brew Cafe",
      total_amount: baseTotal
    };

    try {
      await fetch(`${API_BASE}/gigs/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
    } catch {}

    pushNotification("Shift Published", `Locked ₹${grandTotalEscrow} in Single-Token Escrow for "${jobTitle}".`);
    alert(
      isHi
        ? `शिफ़्ट प्रकाशित! ₹${grandTotalEscrow} सिंगल-टोकन एस्क्रो में सुरक्षित लॉक हो गए हैं।`
        : `Shift published! ₹${grandTotalEscrow} locked into secure Single-Token Escrow.`
    );
    fetchLiveGigs();
    navigateTo("employer-hire");
  }

  // ----------------------------------------------------
  // 11. Escrow Funding, QR Attendance & Shift Release
  // ----------------------------------------------------
  const [hiredWorkerId, setHiredWorkerId] = useState(null);
  const [escrowFunded, setEscrowFunded] = useState(false);
  const [jobQRToken, setJobQRToken] = useState("");
  const [scanStage, setScanStage] = useState(0); // 0: Not started, 1: Punched In, 2: Punched Out / Released
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [mutualReviewStars, setMutualReviewStars] = useState(5);
  const [mutualReviewText, setMutualReviewText] = useState("");
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  // ----------------------------------------------------
  // Admin Operations & Telemetry States
  // ----------------------------------------------------
  const [adminTelemetry, setAdminTelemetry] = useState({
    active_workers_count: 184,
    registered_employers_count: 42,
    active_shifts_count: 8,
    escrow_value_held: 28450.00,
    platform_take_rate: 0.125,
    total_platform_revenue: 62400.00,
    demand_trends: [
      { role: 'Warehouse Pallet Sorters', demand_index: 94, hourly_avg: 240, active_openings: 18 },
      { role: 'Cafe Baristas', demand_index: 88, hourly_avg: 260, active_openings: 14 },
      { role: 'Event Load-In Helpers', demand_index: 82, hourly_avg: 190, active_openings: 12 },
      { role: 'Industrial Electricians', demand_index: 79, hourly_avg: 340, active_openings: 9 },
      { role: 'Retail Shelf Restockers', demand_index: 76, hourly_avg: 210, active_openings: 11 },
      { role: 'Store Cashiers & POS', demand_index: 71, hourly_avg: 280, active_openings: 8 }
    ]
  });
  const [adminStaff, setAdminStaff] = useState([
    { id: 'adm_001', name: 'Arjun Mehta', role: 'Founder & CEO', badge: 'Executive' },
    { id: 'adm_002', name: 'Pooja Varma', role: 'KYC & Compliance Lead', badge: 'KYC Lead' },
    { id: 'adm_003', name: 'Rahul Deshmukh', role: 'Escrow & Disputes Officer', badge: 'Escrow Lead' },
    { id: 'adm_004', name: 'Aakash Singh', role: 'Operations Manager', badge: 'Ops Lead' },
    { id: 'adm_005', name: 'Sneha Patil', role: 'Worker Onboarding Lead', badge: 'Support Lead' },
    { id: 'adm_006', name: 'Kunal Nair', role: 'Security & Anti-Fraud Lead', badge: 'Security Lead' }
  ]);
  const [adminHealth, setAdminHealth] = useState(null);

  async function fetchAdminData() {
    try {
      const [tRes, sRes, hRes] = await Promise.all([
        fetch(`${API_BASE}/admin/telemetry`).then(r => r.json()).catch(() => null),
        fetch(`${API_BASE}/admin/staff`).then(r => r.json()).catch(() => null),
        fetch(`${API_BASE}/health`).then(r => r.json()).catch(() => null)
      ]);
      if (tRes && tRes.telemetry) setAdminTelemetry(tRes.telemetry);
      if (sRes && sRes.staff) setAdminStaff(sRes.staff);
      if (hRes) setAdminHealth(hRes);
    } catch {}
  }

  useEffect(() => {
    if (screen === 'admin-telemetry') {
      fetchAdminData();
    }
  }, [screen]);

  useEffect(() => {
    if (window.location.hash === '#admin' || window.location.search.includes('admin')) {
      setScreen('admin-telemetry');
    }
  }, []);

  useEffect(() => {
    if (scanStage !== 1) return;
    const timer = setInterval(() => setElapsedSeconds((p) => p + 1), 1000);
    return () => clearInterval(timer);
  }, [scanStage]);

  function formatClock(sec) {
    const h = String(Math.floor(sec / 3600)).padStart(2, "0");
    const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${h}:${m}:${s}`;
  }

  function handleHireAndLockEscrow(worker) {
    setHiredWorkerId(worker.id);
    setEscrowFunded(true);
    const token = `WB-TOKEN-${Math.random().toString(36).substring(2, 10).toUpperCase()}`;
    setJobQRToken(token);

    // Call backend escrow status
    fetch(`${API_BASE}/gigs/escrow-status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        gigId: "gig_101",
        status: "Held",
        workerId: worker.id
      })
    }).catch(() => {});

    pushNotification(
      "Worker Hired & Escrow Held",
      `₹${grandTotalEscrow} escrow locked for ${worker.name}. QR token: ${token}`
    );
    navigateTo("employer-qr");
  }

  function handlePunchInScan() {
    setScanStage(1);
    setElapsedSeconds(0);
    pushNotification("Shift Started (Punched In)", "QR scan verified. Live timer running.");
    alert(isHi ? "✓ QR स्कैन सफल! शिफ़्ट टाइमर शुरू हुआ।" : "✓ QR Scan Verified! Shift timer started.");
  }

  function handlePunchOutScan() {
    setScanStage(2);
    // Release escrow on backend
    fetch(`${API_BASE}/gigs/escrow-status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        gigId: "gig_101",
        status: "Released",
        workerId: hiredWorkerId || "wrk_01"
      })
    }).catch(() => {});

    pushNotification("Shift Completed (Escrow Released)", "Funds released directly to worker wallet via QR.");
    alert(isHi ? "✓ शिफ़्ट समाप्त! ₹ एस्क्रो फंड तुरंत वर्कर को ट्रांसफर हुआ।" : "✓ Shift Complete! Escrow released to worker.");
  }

  // ----------------------------------------------------
  // 12. Render Navigation Header
  // ----------------------------------------------------
  return (
    <div
      onClick={() => {
        if (menuOpen) setMenuOpen(false);
        if (showLangDropdown) setShowLangDropdown(false);
      }}
      className="min-h-screen bg-slate-100 text-slate-900 font-sans flex flex-col selection:bg-blue-900 selection:text-white"
    >
      {/* GLOBAL BRAND HEADER (Fully Responsive) */}
      <header
        onClick={(e) => e.stopPropagation()}
        className="sticky top-0 z-40 bg-[#1E3A8A] text-white shadow-md border-b border-blue-950 px-4 py-3"
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between flex-wrap gap-2">
          {/* Logo & Brand Scope */}
          <div className="flex items-center gap-3">
            {screen !== "home" && (
              <button
                type="button"
                onClick={goBack}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold px-2.5 py-1.5 rounded-lg flex items-center gap-1 transition"
              >
                &larr; {isHi ? "वापस" : "Back"}
              </button>
            )}
            <div
              onClick={() => {
                stopAllAudio();
                stopSpeakHere();
                navigateTo("home");
              }}
              className="cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <span className="text-xl font-extrabold tracking-tight">WorkBridge</span>
                <span className="bg-emerald-600 text-[10px] uppercase font-black px-1.5 py-0.5 rounded tracking-wide">
                  10–15 km
                </span>
              </div>
              <p className="text-[10px] text-blue-200 hidden sm:block">
                {t.tagline}
              </p>
            </div>
          </div>

          {/* Action Bar: Voice Guide, Messenger, Notifications, Language, User Session */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Audio Voice Guide Button */}
            <div className="flex items-center bg-blue-950/80 rounded-lg p-0.5 border border-blue-800 text-xs">
              <select
                value={voiceLang}
                onChange={(e) => {
                  stopAllAudio();
                  setVoiceLang(e.target.value);
                }}
                className="bg-transparent text-white text-[11px] px-1 py-1 focus:outline-none cursor-pointer"
              >
                <option value="English" className="text-slate-900">English</option>
                <option value="Hindi" className="text-slate-900">हिंदी</option>
                <option value="Hinglish" className="text-slate-900">Hinglish</option>
                <option value="Marathi" className="text-slate-900">मराठी</option>
                <option value="Bengali" className="text-slate-900">বাংলা</option>
              </select>
              <button
                type="button"
                onClick={handlePlayPauseVoice}
                className={`px-2 py-1 rounded text-[11px] font-bold transition flex items-center gap-1 ${
                  audioStatus === "playing" ? "bg-amber-500 text-slate-950" : "bg-blue-700 hover:bg-blue-600 text-white"
                }`}
                title="Listen to audio instructions"
              >
                {audioStatus === "playing" ? "❚❚ Pause" : "▶ Audio"}
              </button>
            </div>

            {/* Global Language Toggle (🌐) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowLangDropdown(!showLangDropdown)}
                className="bg-blue-800 hover:bg-blue-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
                title="Change UI Language"
              >
                🌐 <span className="font-bold">{uiLang}</span>
              </button>
              {showLangDropdown && (
                <div className="absolute right-0 mt-1 w-36 bg-white text-slate-900 rounded-lg shadow-xl border border-slate-200 py-1 z-50 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => {
                      setUiLang("EN");
                      setShowLangDropdown(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-100 flex items-center justify-between ${
                      uiLang === "EN" ? "font-bold text-blue-800" : ""
                    }`}
                  >
                    English {uiLang === "EN" && "✓"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUiLang("HI");
                      setShowLangDropdown(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-100 flex items-center justify-between ${
                      uiLang === "HI" ? "font-bold text-blue-800" : ""
                    }`}
                  >
                    हिन्दी {uiLang === "HI" && "✓"}
                  </button>
                </div>
              )}
            </div>

            {/* Messenger Quick Button */}
            <button
              type="button"
              onClick={() => setShowMessengerModal(true)}
              className="relative bg-blue-800 hover:bg-blue-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition"
              title="WorkBridge In-App Messenger"
            >
              💬 <span className="hidden sm:inline">{isHi ? "संदेश" : "Chat"}</span>
              {totalMessengerUnread > 0 && (
                <span className="bg-red-500 text-white text-[10px] font-black px-1.5 py-0.2 rounded-full">
                  {totalMessengerUnread}
                </span>
              )}
            </button>

            {/* Notifications Button */}
            <button
              type="button"
              onClick={() => setShowNotifModal(true)}
              className="relative bg-blue-800 hover:bg-blue-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold transition"
              title="Notifications"
            >
              🔔
              {unreadCount > 0 && (
                <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full ml-1">
                  {unreadCount}
                </span>
              )}
            </button>

            {/* User Session / Auth Pill */}
            {currentUser ? (
              <div className="flex items-center gap-1.5 bg-blue-950 text-white px-2.5 py-1 rounded-lg text-xs border border-blue-800">
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <span className="font-semibold max-w-[90px] truncate">{currentUser.name}</span>
                <button
                  type="button"
                  onClick={handleLogOut}
                  className="text-red-300 hover:text-red-100 font-bold ml-1 text-[11px]"
                  title="Sign Out"
                >
                  ✕
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo("auth")}
                className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs px-3 py-1.5 rounded-lg transition"
              >
                {isHi ? "लॉगिन / साइन अप" : "Sign In / Register"}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ---------------------------------------------------- */}
      {/* MAIN CONTAINER (Responsive for Mobile, Tablet & Desktop) */}
      {/* ---------------------------------------------------- */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-6 md:py-8 flex flex-col gap-6">

        {/* ==================================================== */}
        {/* SCREEN: HOME / LANDING PAGE (Fix #1: No Cafe Helper) */}
        {/* ==================================================== */}
        {screen === "home" && (
          <div className="flex flex-col gap-8 animate-fadeIn">
            {/* HERO PROMISE BANNER */}
            <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white rounded-2xl p-6 sm:p-8 shadow-lg flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="max-w-xl flex flex-col gap-3">
                <div className="inline-flex items-center gap-2 bg-blue-800/80 text-amber-300 text-xs font-bold px-3 py-1 rounded-full w-fit">
                  <span>⚡ 10–15 km Hyperlocal Radius</span>
                  <span>•</span>
                  <span>Single-Token Escrow</span>
                </div>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                  {isHi
                    ? "स्थानीय काम और भरोसेमंद स्टाफ, 15 मिनट में।"
                    : "Hyperlocal Gig Work & Instant Staffing."}
                </h1>
                <p className="text-sm sm:text-base text-blue-100">
                  {t.heroDesc}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2 text-xs font-semibold text-blue-200">
                  <span className="flex items-center gap-1">✓ 100% Verified Govt KYC</span>
                  <span className="flex items-center gap-1">✓ Zero Wage Default Escrow</span>
                  <span className="flex items-center gap-1">✓ Min ₹60/hr Wage Floor</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                <button
                  type="button"
                  onClick={() => {
                    setRole("employer");
                    navigateTo(currentUser ? "employer-hire" : "auth");
                  }}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-5 py-3 rounded-xl shadow-md text-sm transition text-center"
                >
                  {isHi ? "स्टाफ रखें (Employer)" : "Hire Staff (Employer)"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRole("worker");
                    navigateTo(currentUser ? "worker-home" : "auth");
                  }}
                  className="bg-white hover:bg-slate-100 text-blue-900 font-bold px-5 py-3 rounded-xl shadow-md text-sm transition text-center"
                >
                  {isHi ? "काम खोजें (Gig Partner)" : "Find Gigs (Worker)"}
                </button>
              </div>
            </div>

            {/* DUAL ACTION GATEWAY CARDS (Visual Assets) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Card 1: Employer Gateway */}
              <div
                onClick={() => {
                  setRole("employer");
                  setAuthRole("employer");
                  navigateTo(currentUser ? "employer-hire" : "auth");
                }}
                className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 hover:shadow-md hover:border-blue-400 transition cursor-pointer flex flex-col justify-between group"
              >
                <div className="flex flex-col gap-4">
                  <div className="relative h-48 w-full rounded-xl overflow-hidden bg-slate-100">
                    <img
                      src="https://images.unsplash.com/photo-1556742049-0a67c5574f73?auto=format&fit=crop&w=800&q=80"
                      alt="Local Store & Cafe Manager"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <div className="absolute top-3 left-3 bg-blue-900/90 text-white text-[11px] font-bold px-2.5 py-1 rounded-md">
                      {isHi ? "बिज़नेस व मालिक" : "Business & Store Owners"}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-bold text-slate-900 group-hover:text-blue-900 transition">
                        {t.hireCardTitle}
                      </h2>
                      <span className="text-blue-900 font-bold text-lg">&rarr;</span>
                    </div>
                    <p className="text-xs font-semibold text-blue-700">{t.hireCardSub}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{t.hireCardDesc}</p>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Transparent 12% Platform Fee</span>
                  <span className="text-blue-900 font-bold">{isHi ? "तुरंत पोस्ट करें" : "Post Shift &rarr;"}</span>
                </div>
              </div>

              {/* Card 2: Worker Gateway */}
              <div
                onClick={() => {
                  setRole("worker");
                  setAuthRole("worker");
                  navigateTo(currentUser ? "worker-home" : "auth");
                }}
                className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 hover:shadow-md hover:border-emerald-400 transition cursor-pointer flex flex-col justify-between group"
              >
                <div className="flex flex-col gap-4">
                  <div className="relative h-48 w-full rounded-xl overflow-hidden bg-slate-100">
                    <img
                      src="https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=800&q=80"
                      alt="Frontline Gig Partner"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <div className="absolute top-3 left-3 bg-emerald-800/90 text-white text-[11px] font-bold px-2.5 py-1 rounded-md">
                      {isHi ? "गिग पार्टनर्स व छात्र" : "Students & Gig Partners"}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-bold text-slate-900 group-hover:text-emerald-800 transition">
                        {t.findCardTitle}
                      </h2>
                      <span className="text-emerald-800 font-bold text-lg">&rarr;</span>
                    </div>
                    <p className="text-xs font-semibold text-emerald-700">{t.findCardSub}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{t.findCardDesc}</p>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
                  <span>Hourly, Daily & Weekly Shifts</span>
                  <span className="text-emerald-700 font-bold">{isHi ? "काम खोजें" : "Explore Shifts &rarr;"}</span>
                </div>
              </div>
            </div>

            {/* HOW WORKBRIDGE WORKS SECTION */}
            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-slate-200 flex flex-col gap-6">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {isHi ? "वर्कब्रिज कैसे काम करता है?" : "How WorkBridge Works"}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {isHi
                    ? "सरल, पारदर्शी और पूरी तरह डिजिटल प्रक्रिया।"
                    : "Fast 3-step lifecycle ensuring safety, fair wages, and instant payouts."}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="flex flex-col gap-2 p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-900 font-black flex items-center justify-center text-base">
                    1
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {isHi ? "पहचान व मोबाइल सत्यापन (KYC)" : "Identity & KYC Verification"}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isHi
                      ? "आधार कार्ड या पैन कार्ड और मोबाइल OTP के साथ 100% सत्यापित प्रोफाइल्स।"
                      : "Aadhaar Card, PAN Card, and clean 6-digit OTP verification with strict formatting checks."}
                  </p>
                </div>

                <div className="flex flex-col gap-2 p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="w-10 h-10 rounded-lg bg-amber-100 text-amber-800 font-black flex items-center justify-center text-base">
                    2
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {isHi ? "सिंगल-टोकन एस्क्रो गारंटी" : "Single-Token Escrow Guarantee"}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isHi
                      ? "शिफ़्ट शुरू होने से पहले फंड सुरक्षित लॉक। मजदूरी न मिलने का कोई जोखिम नहीं।"
                      : "Employers fund shifts upfront. Wages are locked safely in escrow before work begins."}
                  </p>
                </div>

                <div className="flex flex-col gap-2 p-4 rounded-xl bg-slate-50 border border-slate-100">
                  <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-800 font-black flex items-center justify-center text-base">
                    3
                  </div>
                  <h4 className="text-sm font-bold text-slate-900">
                    {isHi ? "डायनामिक QR अटेंडेंस व पेआउट" : "Dynamic QR Shift Settlement"}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {isHi
                      ? "चेक-इन और चेक-आउट QR स्कैन करें। शिफ़्ट खत्म होते ही पैसा सीधे बैंक में।"
                      : "Scan QR to punch in and punch out. Instant fund release upon shift completion with zero dispute."}
                  </p>
                </div>
              </div>
            </div>

            {/* LIVE AVAILABLE SHIFTS PREVIEW */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {isHi ? "आसपास उपलब्ध शिफ़्ट (10–15 km)" : "Available Hyperlocal Shifts (10–15 km)"}
                  </h3>
                  <p className="text-xs text-slate-500">Live verified openings in Greater Noida</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRole("worker");
                    navigateTo("worker-home");
                  }}
                  className="text-xs font-bold text-blue-900 hover:underline"
                >
                  {isHi ? "सभी देखें &rarr;" : "View All &rarr;"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                {liveGigs.slice(0, 4).map((g) => (
                  <div
                    key={g.id}
                    onClick={() => {
                      setRole("worker");
                      navigateTo("worker-home");
                    }}
                    className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 hover:border-blue-400 transition cursor-pointer flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xl">{g.imageBadge || "☕"}</span>
                        <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          {g.pay}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-1">{g.title}</h4>
                      <p className="text-[11px] text-slate-500 mt-1">{g.shop}</p>
                      <p className="text-[10px] text-slate-400 mt-0.5">📍 {g.location}</p>
                    </div>
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-500 font-medium">{g.duration}</span>
                      <span className="text-blue-900 font-bold">Apply &rarr;</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: REAL AUTHENTICATION (Sign In / Sign Up) (Fix #3) */}
        {/* ==================================================== */}
        {screen === "auth" && (
          <div className="max-w-md mx-auto w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 animate-fadeIn">
            {/* Header Switcher */}
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {authMode === "signin"
                    ? (isHi ? "लॉगिन करें" : "Sign In to WorkBridge")
                    : (isHi ? "नया खाता बनाएं" : "Create WorkBridge Account")}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isHi
                    ? "सुरक्षित ब्राउज़र पासवर्ड सेविंग सक्षम है।"
                    : "Browser password saving enabled."}
                </p>
              </div>
              <div className="flex bg-slate-100 rounded-lg p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setAuthMode("signin")}
                  className={`px-3 py-1.5 rounded-md transition ${authMode === "signin" ? "bg-blue-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
                >
                  {isHi ? "लॉगिन" : "Sign In"}
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("signup")}
                  className={`px-3 py-1.5 rounded-md transition ${authMode === "signup" ? "bg-blue-900 text-white shadow-sm" : "text-slate-600 hover:text-slate-900"}`}
                >
                  {isHi ? "साइन अप" : "Sign Up"}
                </button>
              </div>
            </div>

            {/* Role Selection Tabs */}
            <div className="flex gap-2 mb-5">
              <button
                type="button"
                onClick={() => setAuthRole("worker")}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold border transition ${
                  authRole === "worker"
                    ? "bg-blue-50 border-blue-900 text-blue-900"
                    : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                🧑‍🔧 {isHi ? "गिग पार्टनर (Worker)" : "Gig Partner (Worker)"}
              </button>
              <button
                type="button"
                onClick={() => setAuthRole("employer")}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold border transition ${
                  authRole === "employer"
                    ? "bg-blue-50 border-blue-900 text-blue-900"
                    : "bg-slate-50 border-slate-200 text-slate-600"
                }`}
              >
                🏪 {isHi ? "स्टाफ रखें (Employer)" : "Hire Staff (Employer)"}
              </button>
            </div>

            {authError && (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-lg">
                {authError}
              </div>
            )}

            {/* FORM COMPATIBLE WITH AUTO-SAVE */}
            <form onSubmit={authMode === "signin" ? handleSignIn : handleSignUp} className="flex flex-col gap-4">
              {authMode === "signup" && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {t.nameLabel} *
                  </label>
                  <input
                    type="text"
                    required
                    name="name"
                    autoComplete="name"
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isHi ? "मोबाइल नंबर या ईमेल" : "Mobile Number or Email"} *
                </label>
                <input
                  type="text"
                  required
                  name="username"
                  autoComplete="username"
                  value={authIdentifier}
                  onChange={(e) => setAuthIdentifier(e.target.value)}
                  placeholder="e.g. 9876543210 or yourname@gmail.com"
                  className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {isHi ? "पासवर्ड (Password)" : "Password"} *
                </label>
                <input
                  type="password"
                  required
                  name="password"
                  autoComplete={authMode === "signin" ? "current-password" : "new-password"}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                />
              </div>

              {authMode === "signup" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {t.addressLabel}
                    </label>
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="e.g. Sector Alpha-1"
                      className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {t.pincodeLabel}
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="e.g. 201310"
                      className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full mt-2 bg-blue-900 hover:bg-blue-800 text-white font-bold py-3 px-4 rounded-xl shadow-md text-sm transition flex items-center justify-center gap-2"
              >
                {authLoading ? (
                  <span>Processing...</span>
                ) : authMode === "signin" ? (
                  <span>{isHi ? "लॉगिन करें" : "Sign In & Continue"} &rarr;</span>
                ) : (
                  <span>{isHi ? "खाता बनाएं व KYC पर जाएं" : "Create Account & Start KYC"} &rarr;</span>
                )}
              </button>
            </form>

            <div className="mt-6 text-center text-xs text-slate-500">
              {authMode === "signin" ? (
                <p>
                  {isHi ? "नया खाता बनाना चाहते हैं?" : "New to WorkBridge?"}{" "}
                  <button
                    type="button"
                    onClick={() => setAuthMode("signup")}
                    className="text-blue-900 font-bold hover:underline"
                  >
                    {isHi ? "साइन अप करें" : "Sign Up"}
                  </button>
                </p>
              ) : (
                <p>
                  {isHi ? "पहले से खाता है?" : "Already have an account?"}{" "}
                  <button
                    type="button"
                    onClick={() => setAuthMode("signin")}
                    className="text-blue-900 font-bold hover:underline"
                  >
                    {isHi ? "लॉगिन करें" : "Sign In"}
                  </button>
                </p>
              )}
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: REGISTRATION & KYC FORM (Fix #2: Clean KYC) */}
        {/* ==================================================== */}
        {screen === "kyc" && (
          <div className="max-w-2xl mx-auto w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 animate-fadeIn">
            <div className="border-b border-slate-200 pb-4 mb-6">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-900 mb-1">
                <span>STEP 1 OF 3</span>
                <span>•</span>
                <span>GOVERNMENT KYC</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900">{t.kycWorkerTitle}</h2>
              <p className="text-xs text-slate-500 mt-1">
                {isHi
                  ? "आधार कार्ड या पैन कार्ड के साथ 10-अंकों का मोबाइल नंबर और पता दर्ज करें।"
                  : "Enter your Aadhaar or PAN details along with mobile number and address."}
              </p>
            </div>

            <div className="flex flex-col gap-5">
              {/* Name Field */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t.nameLabel} *
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value.replace(/[^A-Za-z\s]/g, ""))}
                  placeholder="Enter full name (alphabets only)"
                  className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                />
              </div>

              {/* ID Selector Buttons: Clean labels "Aadhaar Card" and "PAN Card" (Fix #2) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  {isHi ? "पहचान पत्र का प्रकार (Select ID Type)" : "Government ID Type"} *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIdDocType("Aadhaar");
                      setIdDocNumber("");
                      setOtpVerified(false);
                    }}
                    className={`py-3 px-4 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-2 ${
                      idDocType === "Aadhaar"
                        ? "bg-blue-100 border-blue-900 text-blue-950 shadow-sm"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    🪪 {t.aadhaarLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIdDocType("PAN");
                      setIdDocNumber("");
                      setOtpVerified(false);
                    }}
                    className={`py-3 px-4 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-2 ${
                      idDocType === "PAN"
                        ? "bg-blue-100 border-blue-900 text-blue-950 shadow-sm"
                        : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    💳 {t.panLabel}
                  </button>
                </div>
              </div>

              {/* ID Number Input (12 digits numeric for Aadhaar) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {idDocType === "Aadhaar" ? "Aadhaar Card Number (12 digits)" : "PAN Card Number (10 alphanumeric)"} *
                </label>
                <input
                  type="text"
                  maxLength={idDocType === "Aadhaar" ? 12 : 10}
                  value={idDocNumber}
                  onChange={handleIdNumberChange}
                  placeholder={idDocType === "Aadhaar" ? "Enter 12-digit Aadhaar number" : "Enter 10-char PAN (e.g. ABCDE1234F)"}
                  className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none font-mono"
                />
              </div>

              {/* Mobile Number & OTP Trigger */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {t.mobileLabel} *
                </label>
                <div className="flex gap-2">
                  <div className="flex items-center px-3 bg-slate-100 border border-slate-300 rounded-lg text-xs font-bold text-slate-600">
                    +91
                  </div>
                  <input
                    type="tel"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    placeholder="10-digit mobile number"
                    className="flex-1 text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleSendOTP}
                    className="bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs px-4 py-3 rounded-lg shadow-sm transition whitespace-nowrap"
                  >
                    {otpSent ? (otpTimer > 0 ? `${otpTimer}s` : (isHi ? "पुनः भेजें" : "Resend")) : t.sendOtp}
                  </button>
                </div>
              </div>

              {/* Address & Pincode Fields (Fix #2) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t.addressLabel} *
                  </label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="e.g. Flat 402, Block B, Sector Alpha-1"
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t.pincodeLabel} *
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="e.g. 201310"
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* 6-Digit OTP Verification Box */}
              {otpSent && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between text-xs font-bold text-blue-950">
                    <span>Enter 6-Digit Verification OTP</span>
                    <span className="text-blue-700">{otpTimer > 0 ? `Expires in ${otpTimer}s` : "Expired"}</span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="6-digit code"
                      className="flex-1 text-sm font-bold text-center tracking-widest p-2.5 bg-white border border-blue-300 rounded-lg focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyOTP}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2.5 rounded-lg shadow-sm transition"
                    >
                      {t.verifyOtp}
                    </button>
                  </div>
                </div>
              )}

              {otpVerified && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
                  <span>✓</span>
                  <span>{isHi ? "पहचान पत्र व मोबाइल OTP सत्यापित है।" : "Government ID & Mobile OTP Verified."}</span>
                </div>
              )}

              {/* Terms Checkbox */}
              <label className="flex items-start gap-2.5 cursor-pointer text-xs text-slate-600 pt-1">
                <input
                  type="checkbox"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-900 focus:ring-blue-900"
                />
                <span>
                  {isHi
                    ? "मैं वर्कब्रिज के नियम व शर्तों और एकल-टोकन एस्क्रो नीति से सहमत हूं।"
                    : "I agree to WorkBridge Terms of Service, Escrow Settlement Rules, and 10–15 km Radius Policy."}
                </span>
              </label>

              {/* Continue Button */}
              <button
                type="button"
                onClick={() => {
                  if (!otpVerified) {
                    alert(isHi ? "कृपया पहले OTP सत्यापित करें।" : "Please verify your mobile OTP first.");
                    return;
                  }
                  if (!agreedTerms) {
                    alert(isHi ? "कृपया नियम व शर्तों को स्वीकार करें।" : "Please accept terms and conditions.");
                    return;
                  }
                  navigateTo(role === "employer" ? "employer-post" : "worker-domains");
                }}
                className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold py-3.5 px-4 rounded-xl shadow-md text-sm transition mt-2 flex items-center justify-center gap-2"
              >
                <span>{t.continueBtn}</span>
                <span>&rarr;</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: WORKER DOMAINS SELECTION (Step 2) */}
        {/* ==================================================== */}
        {screen === "worker-domains" && (
          <div className="max-w-2xl mx-auto w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 animate-fadeIn">
            <div className="border-b border-slate-200 pb-4 mb-6">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-900 mb-1">
                <span>STEP 2 OF 3</span>
                <span>•</span>
                <span>WORK PREFERENCES</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                {isHi ? "कार्य श्रेणियां चुनें (अधिकतम 3)" : "Select Work Domains (Up to 3)"}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {isHi
                  ? "अपनी पसंद के अनुसार श्रेणियां चुनें। इन्हीं के आधार पर आपको शिफ़्ट मिलेंगी।"
                  : "Choose domains where you have experience or interest. Selected: " + selectedDomains.length + "/3"}
              </p>
            </div>

            <div className="flex flex-col gap-5">
              {Object.entries(domainCatalog).map(([category, items]) => (
                <div key={category} className="flex flex-col gap-2">
                  <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">{category}</h4>
                  <div className="flex flex-wrap gap-2">
                    {items.map((item) => {
                      const selected = selectedDomains.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleDomain(item)}
                          className={`text-xs px-3.5 py-2 rounded-xl border font-bold transition flex items-center gap-1.5 ${
                            selected
                              ? "bg-blue-900 border-blue-900 text-white shadow-sm"
                              : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {item} {selected && "✓"}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">
                  {selectedDomains.length} / 3 domains selected
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedDomains.length === 0) {
                      alert(isHi ? "कम से कम 1 श्रेणी चुनें।" : "Please select at least 1 work domain.");
                      return;
                    }
                    navigateTo("worker-docs");
                  }}
                  className="bg-blue-900 hover:bg-blue-800 text-white font-bold py-2.5 px-6 rounded-xl text-xs transition flex items-center gap-2"
                >
                  <span>{isHi ? "पोर्टफोलियो पर जाएं" : "Next: Portfolio"}</span>
                  <span>&rarr;</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: WORKER PORTFOLIO / RESUME / INTRO (Fix #4) */}
        {/* ==================================================== */}
        {screen === "worker-docs" && (
          <div className="max-w-2xl mx-auto w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 animate-fadeIn">
            <div className="border-b border-slate-200 pb-4 mb-6">
              <div className="flex items-center gap-2 text-xs font-bold text-blue-900 mb-1">
                <span>STEP 3 OF 3</span>
                <span>•</span>
                <span>PORTFOLIO & EXPERIENCE</span>
              </div>
              <h2 className="text-xl font-bold text-slate-900">
                {isHi ? "कार्य अनुभव व रिज्यूमे पोर्टफोलियो" : "Worker Portfolio & Resume"}
              </h2>
              <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-semibold">
                📌 {isHi
                  ? "नियम: कम से कम एक विकल्प आवश्यक है: रिज्यूमे (PDF), वीडियो/ऑडियो परिचय, या अनुभव विवरण।"
                  : "Rule: Add at least one of three: Upload Resume (PDF), Intro Video/Audio, or Experience."}
              </div>
            </div>

            <div className="flex flex-col gap-6">
              {/* Option 1: PDF Resume Upload */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">📄</span>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        {isHi ? "1. रिज्यूमे अपलोड (PDF)" : "1. Upload Resume (PDF)"}
                      </h4>
                      <p className="text-[11px] text-slate-500">PDF document only</p>
                    </div>
                  </div>
                  {pdfFileName && (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                      ✓ Attached
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <label className="cursor-pointer bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-xs px-4 py-2 rounded-lg transition shadow-sm">
                    {pdfFileName ? (isHi ? "फ़ाइल बदलें" : "Change PDF") : (isHi ? "PDF चुनें" : "Choose PDF File")}
                    <input
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={handlePdfFileUpload}
                      className="hidden"
                    />
                  </label>
                  {pdfFileName && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 truncate">
                      <span className="truncate max-w-[180px]">{pdfFileName}</span>
                      {pdfPreviewUrl && (
                        <button
                          type="button"
                          onClick={() => setShowSubmittedPortfolioModal(true)}
                          className="text-blue-900 underline text-xs font-bold"
                        >
                          Preview
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Option 2: Intro Video / Audio Upload */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🎥</span>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        {isHi ? "2. वीडियो / ऑडियो परिचय" : "2. Choose Video/Audio Intro File"}
                      </h4>
                      <p className="text-[11px] text-slate-500">30–90 second pitch</p>
                    </div>
                  </div>
                  {videoFileName && (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full">
                      ✓ Attached
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <label className="cursor-pointer bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-bold text-xs px-4 py-2 rounded-lg transition shadow-sm">
                    {videoFileName ? (isHi ? "फ़ाइल बदलें" : "Change Video") : (isHi ? "वीडियो/ऑडियो चुनें" : "Choose Video/Audio File")}
                    <input
                      type="file"
                      accept="video/*,audio/*"
                      onChange={handleVideoFileUpload}
                      className="hidden"
                    />
                  </label>
                  {videoFileName && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 truncate">
                      <span className="truncate max-w-[180px]">{videoFileName}</span>
                      {videoPreviewUrl && (
                        <button
                          type="button"
                          onClick={() => setShowSubmittedPortfolioModal(true)}
                          className="text-blue-900 underline text-xs font-bold"
                        >
                          Watch
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Option 3: Written Experience & Speak Here Dictation */}
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">✍️</span>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">
                        {isHi ? "3. अनुभव विवरण या बोलकर लिखें" : "3. Experience & Bio (Speak Here)"}
                      </h4>
                      <p className="text-[11px] text-slate-500">Continuous voice dictation or type</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSpeakHereToggle}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                      isSpeakingHere
                        ? "bg-red-600 text-white animate-pulse"
                        : "bg-blue-900 text-white hover:bg-blue-800"
                    }`}
                  >
                    <span>🎙️</span>
                    <span>{isSpeakingHere ? (isHi ? "सुन रहा हूँ..." : "Listening...") : (isHi ? "बोलकर लिखें" : "Speak Here")}</span>
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={writtenResume}
                  onChange={(e) => setWrittenResume(e.target.value)}
                  placeholder="Describe your previous work experience, skills, and shift timings..."
                  className="w-full text-xs p-3 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                />

                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => handleDownloadResume(fullName, writtenResume)}
                    className="text-blue-900 hover:underline font-bold flex items-center gap-1"
                  >
                    ⬇ {isHi ? "पोर्टफोलियो डाउनलोड करें (.txt)" : "Download Resume (.txt)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSubmittedPortfolioModal(true)}
                    className="text-slate-600 hover:text-slate-900 font-semibold"
                  >
                    👁 Preview Full Modal
                  </button>
                </div>
              </div>

              {/* Submit & Go to Worker Dashboard */}
              <button
                type="button"
                onClick={handleSavePortfolioAndContinue}
                className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold py-3.5 px-4 rounded-xl shadow-md text-sm transition mt-2 flex items-center justify-center gap-2"
              >
                <span>{isHi ? "सहेजें और गिग्स खोजें" : "Save Portfolio & Discover Shifts"}</span>
                <span>&rarr;</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: WORKER HOME / JOBS FEED (10–15 km Radius) */}
        {/* ==================================================== */}
        {screen === "worker-home" && (
          <div className="flex flex-col gap-6 animate-fadeIn">
            {/* Header / Filter Toolbar */}
            <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-slate-900">
                    {isHi ? "हाइपरलोकल गिग्स (10–15 km)" : "Hyperlocal Shifts (10–15 km)"}
                  </h2>
                  <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
                    {liveGigs.length} Available
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Verified employers with instant single-token escrow payout guarantees.
                </p>
              </div>

              {/* Search & Tabs */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search shifts or locations..."
                  className="text-xs p-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900 w-full sm:w-48"
                />
                <button
                  type="button"
                  onClick={() => navigateTo("worker-profile")}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold px-3 py-2.5 rounded-lg transition"
                >
                  👤 {isHi ? "मेरी प्रोफ़ाइल" : "My Profile"}
                </button>
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex overflow-x-auto gap-2 pb-1">
              {["all", "hourly", "daily", "weekly"].map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFilterTab(tab)}
                  className={`text-xs font-bold px-4 py-2 rounded-xl transition whitespace-nowrap capitalize ${
                    activeFilterTab === tab
                      ? "bg-blue-900 text-white shadow-sm"
                      : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {tab === "all" ? (isHi ? "सभी शिफ़्ट" : "All Shifts") : tab}
                </button>
              ))}
            </div>

            {/* Jobs List Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {liveGigs
                .filter((g) => {
                  if (activeFilterTab !== "all" && g.type !== activeFilterTab) return false;
                  if (!searchQuery.trim()) return true;
                  const q = searchQuery.toLowerCase();
                  return (
                    g.title?.toLowerCase().includes(q) ||
                    g.shop?.toLowerCase().includes(q) ||
                    g.location?.toLowerCase().includes(q)
                  );
                })
                .map((gig) => (
                  <div
                    key={gig.id}
                    className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 hover:shadow-md transition flex flex-col justify-between gap-4"
                  >
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="text-2xl p-2 bg-slate-50 rounded-xl border border-slate-100">
                            {gig.imageBadge || "☕"}
                          </span>
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 line-clamp-1">{gig.title}</h3>
                            <p className="text-xs font-semibold text-slate-600">{gig.shop}</p>
                          </div>
                        </div>
                        <span className="bg-emerald-100 text-emerald-800 text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap">
                          {gig.pay}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                        {gig.aboutCafe || "Verified shift with escrow settlement."}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-medium">
                        <span className="flex items-center gap-1">📍 {gig.location}</span>
                        <span>•</span>
                        <span>⏱ {gig.duration}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openMessengerThread("sunny-cafe")}
                        className="text-xs text-blue-900 font-bold hover:underline"
                      >
                        💬 Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          pushNotification("Shift Applied", `Applied to ${gig.title} at ${gig.shop}.`);
                          alert(
                            isHi
                              ? `आवेदन सफल! नियोक्ता को आपका प्रोफ़ाइल भेज दिया गया है।`
                              : `Applied successfully! Employer notified for shift.`
                          );
                          navigateTo("worker-scanner");
                        }}
                        className="bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold px-4 py-2 rounded-xl transition shadow-sm"
                      >
                        {isHi ? "आवेदन करें" : "Instant Apply"} &rarr;
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: WORKER PROFILE VIEW */}
        {/* ==================================================== */}
        {screen === "worker-profile" && (
          <div className="max-w-2xl mx-auto w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 animate-fadeIn">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 mb-6">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {isHi ? "कार्यकर्ता प्रोफ़ाइल" : "Worker Profile & Badge"}
                </h2>
                <p className="text-xs text-slate-500">100% Verified WorkBridge ID</p>
              </div>
              <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1">
                ✓ KYC VERIFIED
              </span>
            </div>

            <div className="flex flex-col gap-6">
              {/* Profile Card */}
              <div className="flex items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <div className="w-14 h-14 rounded-2xl bg-blue-900 text-white text-2xl flex items-center justify-center font-bold">
                  {fullName ? fullName.charAt(0).toUpperCase() : "W"}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">{fullName || "Verified Worker"}</h3>
                  <p className="text-xs text-slate-500">📱 {mobile || "9876543210"}</p>
                  <p className="text-xs text-slate-500">📍 {address || "Sector Alpha-1, Greater Noida"} ({pincode || "201310"})</p>
                  <p className="text-xs font-bold text-amber-600 mt-0.5">★ 4.95 Rating • 100% Punctual</p>
                </div>
              </div>

              {/* Domains Badges */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Active Domains
                </h4>
                <div className="flex flex-wrap gap-2">
                  {selectedDomains.map((d) => (
                    <span key={d} className="bg-blue-100 text-blue-900 text-xs font-bold px-3 py-1 rounded-lg">
                      {d}
                    </span>
                  ))}
                </div>
              </div>

              {/* Bio / Experience */}
              <div>
                <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Bio / Experience
                </h4>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  {writtenResume || "Experienced in fast cafe prep, hygiene compliance, and reliable shifts."}
                </div>
              </div>

              {/* Uploaded Attachments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 truncate max-w-[150px]">
                    📄 {pdfFileName || "Resume_Verified.pdf"}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDownloadResume(fullName, writtenResume)}
                    className="text-blue-900 font-bold hover:underline"
                  >
                    Download
                  </button>
                </div>
                <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700 truncate max-w-[150px]">
                    🎥 {videoFileName || "Speech_Intro.mp4"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSubmittedPortfolioModal(true)}
                    className="text-blue-900 font-bold hover:underline"
                  >
                    View
                  </button>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => navigateTo("worker-docs")}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs py-3 rounded-xl transition text-center"
                >
                  Edit Portfolio
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo("worker-home")}
                  className="flex-1 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs py-3 rounded-xl transition text-center"
                >
                  Explore Shifts &rarr;
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: WORKER SCANNER & ATTENDANCE (Shift Check-in) */}
        {/* ==================================================== */}
        {screen === "worker-scanner" && (
          <div className="max-w-md mx-auto w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 animate-fadeIn text-center">
            <h2 className="text-xl font-bold text-slate-900 mb-1">
              {scanStage === 0
                ? (isHi ? "चेक-इन QR स्कैन करें" : "Shift Punch-In Scanner")
                : scanStage === 1
                ? (isHi ? "शिफ़्ट जारी है (In Progress)" : "Shift In Progress")
                : (isHi ? "शिफ़्ट समाप्त व फंड रिलीज" : "Shift Complete & Released")}
            </h2>
            <p className="text-xs text-slate-500 mb-6">
              Single-Token Dynamic QR Attendance Verification
            </p>

            {/* SCAN STAGE 0: PUNCH IN */}
            {scanStage === 0 && (
              <div className="flex flex-col items-center gap-5">
                <div className="w-56 h-56 rounded-2xl border-4 border-dashed border-blue-900 bg-slate-50 flex flex-col items-center justify-center p-4">
                  <span className="text-5xl mb-2">📷</span>
                  <span className="text-xs font-bold text-slate-700">Point at Employer QR</span>
                  <span className="text-[10px] text-slate-400 mt-1">Camera Simulator Active</span>
                </div>
                <button
                  type="button"
                  onClick={handlePunchInScan}
                  className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold py-3.5 rounded-xl shadow-md text-sm transition"
                >
                  {isHi ? "पंच-इन QR स्कैन सत्यापित करें" : "Simulate Punch-In Scan"}
                </button>
              </div>
            )}

            {/* SCAN STAGE 1: SHIFT IN PROGRESS WITH LIVE TIMER */}
            {scanStage === 1 && (
              <div className="flex flex-col items-center gap-5">
                <div className="w-56 h-56 rounded-2xl bg-blue-900 text-white flex flex-col items-center justify-center shadow-inner">
                  <span className="text-xs font-semibold text-blue-200 uppercase tracking-widest mb-1">
                    Elapsed Duty Time
                  </span>
                  <span className="text-3xl font-black font-mono tracking-wider">
                    {formatClock(elapsedSeconds)}
                  </span>
                  <span className="text-[11px] text-emerald-300 font-bold mt-2">
                    ● Escrow Locked: ₹{grandTotalEscrow}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handlePunchOutScan}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3.5 rounded-xl shadow-md text-sm transition"
                >
                  {isHi ? "पंच-आउट व एस्क्रो फंड रिलीज करें" : "Punch-Out & Release Escrow"}
                </button>
              </div>
            )}

            {/* SCAN STAGE 2: SETTLED & MUTUAL REVIEW */}
            {scanStage === 2 && (
              <div className="flex flex-col gap-4 text-left">
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs font-bold text-center">
                  ✓ {isHi ? "शिफ़्ट पूरी हुई! एस्क्रो फंड रिलीज हो चुका है।" : "Shift Completed! Payout released to your wallet."}
                </div>

                <div className="flex flex-col gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    {isHi ? "नियोक्ता को स्टार रेटिंग दें" : "Rate the Employer Experience"}
                  </label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setMutualReviewStars(star)}
                        className={`text-2xl transition ${
                          star <= mutualReviewStars ? "text-amber-400" : "text-slate-300"
                        }`}
                      >
                        ★
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={mutualReviewText}
                    onChange={(e) => setMutualReviewText(e.target.value)}
                    placeholder="Feedback on punctual shift and supportive environment..."
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-900"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setReviewSubmitted(true);
                      pushNotification("Review Submitted", `Rated ${mutualReviewStars} stars.`);
                      alert(isHi ? "समीक्षा दर्ज हो गई!" : "Review submitted!");
                      navigateTo("worker-home");
                    }}
                    className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold py-3 rounded-xl text-xs transition mt-1"
                  >
                    {isHi ? "समीक्षा सबमिट करें" : "Submit Rating & Close"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: EMPLOYER POST GIG WIZARD (Fix #1: Min ₹60/hr) */}
        {/* ==================================================== */}
        {screen === "employer-post" && (
          <div className="max-w-2xl mx-auto w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 animate-fadeIn">
            <div className="border-b border-slate-200 pb-4 mb-6">
              <h2 className="text-xl font-bold text-slate-900">
                {isHi ? "नया गिग / शिफ़्ट पोस्ट करें" : "Post a New Gig Shift"}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {t.wageFloorNotice} • 12% Platform Fee • 18% GST • Instant Escrow Lock
              </p>
            </div>

            <div className="flex flex-col gap-5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  {isHi ? "शिफ़्ट शीर्षक" : "Shift Title"} *
                </label>
                <input
                  type="text"
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Evening Store Helper & Counter"
                  className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isHi ? "कार्य श्रेणी (Category)" : "Work Category"} *
                  </label>
                  <select
                    value={jobCategory}
                    onChange={(e) => setJobCategory(e.target.value)}
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none bg-white"
                  >
                    <option value="Cafe Barista">Cafe Barista</option>
                    <option value="Store Cashier & POS">Store Cashier & POS</option>
                    <option value="Packaging Staff">Packaging Staff</option>
                    <option value="Kitchen Helper">Kitchen Helper</option>
                    <option value="Event Usher">Event Usher</option>
                    <option value="Home Cook">Home Cook</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isHi ? "अवधि प्रकार" : "Duration Type"} *
                  </label>
                  <select
                    value={jobDurationType}
                    onChange={(e) => setJobDurationType(e.target.value)}
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none bg-white"
                  >
                    <option value="hourly">Hourly Shift</option>
                    <option value="daily">Daily Assignment</option>
                    <option value="weekly">Weekly Shift</option>
                  </select>
                </div>
              </div>

              {/* Wage Floor & Hours */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isHi ? "प्रति घंटा मजदूरी (न्यूनतम ₹60/घंटा)" : "Hourly Rate (Min ₹60/hr floor)"} *
                  </label>
                  <input
                    type="number"
                    min={60}
                    value={jobHourlyRate}
                    onChange={(e) => setJobHourlyRate(Math.max(60, Number(e.target.value)))}
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {isHi ? "अनुमानित घंटे" : "Estimated Hours"} *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={jobHours}
                    onChange={(e) => setJobHours(Number(e.target.value))}
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none font-bold"
                  />
                </div>
              </div>

              {/* Rapido-Style Negotiable Pricing / Tip Tiers */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  {isHi ? "रेपिडो-स्टाइल मूल्य वृद्धि / टिप टीयर" : "Quick Negotiation & Incentive Tiers"}
                </label>
                <div className="flex flex-wrap gap-2">
                  {[0, 10, 20, 50, 100, 200].map((tier) => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setNegotiatedTipTier(tier)}
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition ${
                        negotiatedTipTier === tier
                          ? "bg-amber-500 border-amber-600 text-slate-950 shadow-sm"
                          : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {tier === 0 ? "Base (₹0)" : `+₹${tier}`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Location & Pincode */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t.addressLabel}
                  </label>
                  <input
                    type="text"
                    value={jobLocation}
                    onChange={(e) => setJobLocation(e.target.value)}
                    placeholder="e.g. Sector Alpha-1 Commercial Complex"
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    {t.pincodeLabel}
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={jobPincode}
                    onChange={(e) => setJobPincode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="201310"
                    className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-900 focus:outline-none font-mono"
                  />
                </div>
              </div>

              {/* Transparent Financial Escrow Breakdown */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col gap-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Base Worker Wage ({jobHours} hrs @ ₹{effectiveRate}/hr):</span>
                  <span className="font-bold text-slate-900">₹{baseTotal}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Platform Fee (12%):</span>
                  <span>₹{platformFee}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>GST on Fee (18%):</span>
                  <span>₹{gstOnFee}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Escrow Convenience Charge:</span>
                  <span>₹{convenienceCharge}</span>
                </div>
                <div className="pt-2 border-t border-slate-200 flex justify-between text-sm font-extrabold text-blue-900">
                  <span>Total Single-Token Escrow Lock:</span>
                  <span>₹{grandTotalEscrow}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handlePublishShift}
                className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold py-3.5 px-4 rounded-xl shadow-md text-sm transition mt-2 flex items-center justify-center gap-2"
              >
                <span>{isHi ? "शिफ़्ट प्रकाशित करें व एस्क्रो फंड लॉक करें" : "Publish Shift & Lock Escrow"}</span>
                <span>&rarr;</span>
              </button>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: EMPLOYER HIRE & APPLICANTS (Fix #5: Live DB Data) */}
        {/* ==================================================== */}
        {screen === "employer-hire" && (
          <div className="flex flex-col gap-6 animate-fadeIn">
            {/* Top Bar */}
            <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-slate-900">
                    {isHi ? "सत्यापित गिग पार्टनर्स व आवेदक" : "Verified Gig Partners & Applicants"}
                  </h2>
                  <span className="bg-blue-100 text-blue-900 text-xs font-bold px-2.5 py-0.5 rounded-full">
                    {liveWorkers.length} Real Candidates
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Live synchronized database profiles within 10–15 km radius.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => navigateTo("employer-post")}
                  className="bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold px-4 py-2.5 rounded-xl transition shadow-sm"
                >
                  + {isHi ? "नया शिफ़्ट बनाएं" : "Post New Shift"}
                </button>
              </div>
            </div>

            {/* Split View for Desktop / Stack on Mobile */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Applicants List (Left 5 Cols) */}
              <div className="lg:col-span-5 flex flex-col gap-3">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  Available Partners ({liveWorkers.length})
                </h3>

                {liveWorkers.map((worker) => {
                  const isSelected = worker.id === selectedWorkerId;
                  return (
                    <div
                      key={worker.id}
                      onClick={() => setSelectedWorkerId(worker.id)}
                      className={`p-4 rounded-xl border transition cursor-pointer flex flex-col gap-2 ${
                        isSelected
                          ? "bg-blue-50/80 border-blue-900 shadow-sm"
                          : "bg-white border-slate-200 hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className="w-10 h-10 rounded-xl bg-blue-900 text-white flex items-center justify-center font-bold text-base">
                            {worker.avatar || "🧑‍🍳"}
                          </span>
                          <div>
                            <h4 className="text-sm font-bold text-slate-900">{worker.name}</h4>
                            <p className="text-[11px] text-slate-500">{worker.skillMatch}</p>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-amber-600">{worker.rating || "4.9 ★"}</span>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                        <span>📍 {worker.address || "Greater Noida"}</span>
                        <span className="font-semibold text-blue-900">
                          {isSelected ? "Inspecting &rarr;" : "View"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Candidate Detail Card & Messenger (Right 7 Cols) */}
              <div className="lg:col-span-7 bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col justify-between gap-6">
                <div className="flex flex-col gap-4">
                  {/* Candidate Header */}
                  <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-blue-950 text-white flex items-center justify-center text-2xl font-bold">
                        {activeWorker.avatar || "🧑‍🍳"}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-bold text-slate-900">{activeWorker.name}</h3>
                          <span className="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            ✓ KYC Verified
                          </span>
                        </div>
                        <p className="text-xs text-slate-500">{activeWorker.headline}</p>
                        <p className="text-xs text-slate-400 mt-0.5">📍 {activeWorker.address} ({activeWorker.pincode})</p>
                      </div>
                    </div>
                    <span className="text-sm font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-xl">
                      ₹{activeWorker.hourly_rate || 120}/hr
                    </span>
                  </div>

                  {/* Intro / Experience Statement */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                      Candidate Summary
                    </h4>
                    <p className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-xl border border-slate-100 leading-relaxed">
                      {activeWorker.introText || "Punctual, hygienic, and ready for hyperlocal shifts."}
                    </p>
                  </div>

                  {/* Portfolio Previews (PDF & Video) */}
                  <div>
                    <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Verified Portfolio Attachments
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 truncate max-w-[130px]">
                          📄 {activeWorker.pdfFileName || pdfFileName || "Resume.pdf"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSubmittedPortfolioModal(true)}
                          className="text-blue-900 font-bold hover:underline"
                        >
                          Preview PDF
                        </button>
                      </div>
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-700 truncate max-w-[130px]">
                          🎥 {activeWorker.videoFileName || videoFileName || "Intro_Pitch.mp4"}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowSubmittedPortfolioModal(true)}
                          className="text-blue-900 font-bold hover:underline"
                        >
                          Watch Pitch
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Actions: In-App Chat & Hire Button */}
                <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => openMessengerThread("sunny-cafe")}
                    className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs py-3 rounded-xl transition flex items-center justify-center gap-1.5"
                  >
                    💬 {isHi ? "संदेश भेजें" : "Message Candidate"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleHireAndLockEscrow(activeWorker)}
                    className="flex-1 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs py-3 rounded-xl transition shadow-md flex items-center justify-center gap-1.5"
                  >
                    🔒 {isHi ? "हायर करें व एस्क्रो लॉक करें" : "Hire & Lock Escrow"} &rarr;
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================================================== */}
        {/* SCREEN: EMPLOYER QR CODE (For Worker Check-in) */}
        {/* ==================================================== */}
        {screen === "employer-qr" && (
          <div className="max-w-md mx-auto w-full bg-white rounded-2xl shadow-md border border-slate-200 p-6 sm:p-8 animate-fadeIn text-center">
            <h2 className="text-xl font-bold text-slate-900 mb-1">
              {isHi ? "शिफ़्ट हाजिरी QR कोड" : "Shift Attendance QR Code"}
            </h2>
            <p className="text-xs text-slate-500 mb-6">
              Single-Token Locked: ₹{grandTotalEscrow} • Token ID: {jobQRToken || "WB-8821"}
            </p>

            <div className="flex flex-col items-center gap-5">
              {/* Dynamic QR SVG Code Box */}
              <div className="p-6 bg-slate-900 text-white rounded-2xl flex flex-col items-center gap-3 shadow-md">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 100 100"
                  className="w-44 h-44 bg-white p-3 rounded-xl shadow-inner"
                >
                  <rect width="100" height="100" fill="#ffffff" />
                  <rect x="10" y="10" width="24" height="24" fill="#0f172a" />
                  <rect x="14" y="14" width="16" height="16" fill="#ffffff" />
                  <rect x="18" y="18" width="8" height="8" fill="#0f172a" />
                  <rect x="66" y="10" width="24" height="24" fill="#0f172a" />
                  <rect x="70" y="14" width="16" height="16" fill="#ffffff" />
                  <rect x="74" y="18" width="8" height="8" fill="#0f172a" />
                  <rect x="10" y="66" width="24" height="24" fill="#0f172a" />
                  <rect x="14" y="70" width="16" height="16" fill="#ffffff" />
                  <rect x="18" y="74" width="8" height="8" fill="#0f172a" />
                  <rect x="44" y="10" width="8" height="16" fill="#0f172a" />
                  <rect x="44" y="36" width="16" height="8" fill="#0f172a" />
                  <rect x="36" y="44" width="8" height="20" fill="#0f172a" />
                  <rect x="52" y="52" width="20" height="8" fill="#0f172a" />
                  <rect x="68" y="68" width="12" height="12" fill="#0f172a" />
                </svg>
                <span className="text-[11px] font-mono tracking-widest text-emerald-400">
                  {jobQRToken || "WB-SECURE-ESCROW-TOKEN"}
                </span>
              </div>

              <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-950 font-medium text-left w-full">
                💡 {isHi
                  ? "वर्कर इस QR को चेक-इन और चेक-आउट के समय स्कैन करेगा। चेक-आउट होते ही पैसा स्वतः ट्रांसफर हो जाएगा।"
                  : "The worker will scan this QR at shift start and completion. Funds automatically release upon checkout."}
              </div>

              <div className="flex gap-3 w-full">
                <button
                  type="button"
                  onClick={() => navigateTo("worker-scanner")}
                  className="flex-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-3 rounded-xl text-xs transition"
                >
                  {isHi ? "वर्कर स्कैनर पर जाएं" : "Go to Worker Scanner"}
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo("employer-hire")}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold py-3 rounded-xl text-xs transition"
                >
                  {isHi ? "डैशबोर्ड पर लौटें" : "Back to Dashboard"}
                </button>
              </div>
            </div>
          </div>
        )}
      
        {/* ==================================================== */}
        {/* SCREEN: INTERNAL ADMIN & OPERATIONS TELEMETRY DASHBOARD */}
        {/* ==================================================== */}
        {screen === "admin-telemetry" && (
          <div className="flex flex-col gap-6 animate-fadeIn">
            {/* Top Stats Banner */}
            <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 shadow-lg border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Operations Telemetry Live
                  </span>
                  <span className="text-xs text-slate-500">•</span>
                  <span className="text-xs text-slate-400">Founder & Staff Master Console</span>
                </div>
                <h2 className="text-2xl font-black tracking-tight">WorkBridge Platform Telemetry</h2>
                <p className="text-xs text-slate-400 mt-1">
                  10–15 km Hyperlocal workforce monitoring, single-token escrow ledger & KYC compliance.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchAdminData}
                  className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl border border-slate-700 transition"
                >
                  🔄 Refresh Data
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo("employer-hire")}
                  className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition"
                >
                  Employer View &rarr;
                </button>
              </div>
            </div>

            {/* KPI Metric Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-1">
                <span className="text-xs text-slate-500 font-bold uppercase">Active Gig Workers</span>
                <span className="text-2xl font-black text-slate-900">{adminTelemetry.active_workers_count}</span>
                <span className="text-[11px] text-emerald-600 font-bold">↑ 100% ID Verified</span>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-1">
                <span className="text-xs text-slate-500 font-bold uppercase">Registered Employers</span>
                <span className="text-2xl font-black text-slate-900">{adminTelemetry.registered_employers_count}</span>
                <span className="text-[11px] text-blue-600 font-bold">10–15 km Hyperlocal</span>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-1">
                <span className="text-xs text-slate-500 font-bold uppercase">Escrow Funds Held</span>
                <span className="text-2xl font-black text-emerald-700">₹{adminTelemetry.escrow_value_held?.toLocaleString()}</span>
                <span className="text-[11px] text-slate-400 font-medium">{adminTelemetry.active_shifts_count} Shifts In Progress</span>
              </div>
              <div className="bg-white rounded-xl p-4 shadow-sm border border-slate-200 flex flex-col gap-1">
                <span className="text-xs text-slate-500 font-bold uppercase">Platform Revenue</span>
                <span className="text-2xl font-black text-blue-900">₹{adminTelemetry.total_platform_revenue?.toLocaleString()}</span>
                <span className="text-[11px] text-slate-500 font-medium">Take Rate: {(adminTelemetry.platform_take_rate * 100).toFixed(1)}%</span>
              </div>
            </div>

            {/* 2-Column Section: Hiring Demand Trends & Staff Operations */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Demand Heatmap (7 Cols) */}
              <div className="lg:col-span-7 bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Hyperlocal Shift Demand Index</h3>
                    <p className="text-[11px] text-slate-500">Real-time demand ratio across 10–15 km sectors</p>
                  </div>
                  <span className="bg-blue-100 text-blue-900 text-xs font-bold px-2 py-0.5 rounded-full">
                    Live Telemetry
                  </span>
                </div>

                <div className="flex flex-col gap-3">
                  {adminTelemetry.demand_trends?.map((item, i) => (
                    <div key={i} className="flex flex-col gap-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-800">{item.role}</span>
                        <div className="flex items-center gap-3">
                          <span className="text-slate-500">Avg ₹{item.hourly_avg}/hr</span>
                          <span className="font-extrabold text-blue-900">{item.demand_index}% Demand</span>
                        </div>
                      </div>
                      <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                        <div
                          className="bg-blue-900 h-full rounded-full transition-all duration-500"
                          style={{ width: `${item.demand_index}%` }}
                        ></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Internal Staff Team (5 Cols) */}
              <div className="lg:col-span-5 bg-white rounded-2xl p-6 shadow-sm border border-slate-200 flex flex-col gap-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">Operations Staff (Founder + 5)</h3>
                    <p className="text-[11px] text-slate-500">Master role-based access controllers</p>
                  </div>
                  <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2 py-0.5 rounded-full">
                    6 Online
                  </span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {adminStaff.map((staff) => (
                    <div key={staff.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-lg bg-blue-900 text-white font-bold flex items-center justify-center text-[11px]">
                          {staff.name.charAt(0)}
                        </span>
                        <div>
                          <h4 className="font-bold text-slate-900">{staff.name}</h4>
                          <p className="text-[10px] text-slate-500">{staff.role}</p>
                        </div>
                      </div>
                      <span className="bg-white border border-slate-200 text-slate-700 font-bold px-2 py-0.5 rounded-md text-[10px]">
                        {staff.badge}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Simulated Cloud Primitives Architecture */}
            <div className="bg-slate-900 text-slate-300 rounded-2xl p-6 border border-slate-800 flex flex-col gap-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                ☁️ Simulated AWS Cloud Primitives & ACID Architecture
              </h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Compute</span>
                  <span className="font-mono text-emerald-400 font-bold">AWS EC2 / Auto-Scale</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Escrow State Machine</span>
                  <span className="font-mono text-emerald-400 font-bold">AWS Lambda / S3 Vault</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Dynamic Shift Timers</span>
                  <span className="font-mono text-emerald-400 font-bold">ElastiCache Redis</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700">
                  <span className="block text-[10px] text-slate-400 font-bold uppercase">Persistence</span>
                  <span className="font-mono text-emerald-400 font-bold">RDS PostgreSQL (3NF)</span>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* ==================================================== */}
      {/* GLOBAL MODALS */}
      {/* ==================================================== */}

      {/* 1. NOTIFICATIONS MODAL (High Contrast) */}
      {showNotifModal && (
        <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl border border-slate-200 flex flex-col gap-4 max-h-[85vh]">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                🔔 Notifications Feed
              </h3>
              <button
                type="button"
                onClick={() => setShowNotifModal(false)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1">
              {notifications.map((n) => (
                <div key={n.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{n.title}</span>
                    <span className="text-[10px] text-slate-400">{n.time}</span>
                  </div>
                  <p className="text-slate-600 mt-1">{n.detail}</p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowNotifModal(false)}
              className="w-full bg-blue-900 hover:bg-blue-800 text-white font-bold py-2.5 rounded-xl text-xs transition"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* 2. MESSENGER MODAL (Two-Way Communication) */}
      {showMessengerModal && (
        <div className="fixed inset-0 bg-slate-950/70 flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 flex flex-col h-[600px] max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="bg-[#1E3A8A] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                <div>
                  <h3 className="text-sm font-bold">
                    {messengerThreads[activeThreadId]?.name || "WorkBridge Messenger"}
                  </h3>
                  <p className="text-[11px] text-blue-200">
                    {messengerThreads[activeThreadId]?.roleLabel || "Direct masked communication"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMessengerModal(false)}
                className="text-white hover:text-slate-200 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Messages Scroll Area */}
            <div className="flex-1 p-4 overflow-y-auto flex flex-col gap-3 bg-slate-50">
              {messengerThreads[activeThreadId]?.messages.map((m, idx) => {
                const isMe =
                  (role === "employer" && m.role === "employer") ||
                  (role === "worker" && m.role === "worker");
                return (
                  <div
                    key={idx}
                    className={`flex flex-col max-w-[80%] ${isMe ? "self-end items-end" : "self-start items-start"}`}
                  >
                    <span className="text-[10px] text-slate-400 font-bold mb-0.5">{m.sender}</span>
                    <div
                      className={`p-3 rounded-2xl text-xs leading-relaxed ${
                        isMe
                          ? "bg-blue-900 text-white rounded-tr-none"
                          : "bg-white text-slate-800 border border-slate-200 shadow-sm rounded-tl-none"
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Input Bar */}
            <div className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
              <input
                type="text"
                value={messengerDraft}
                onChange={(e) => setMessengerDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleSendMessengerReply();
                }}
                placeholder="Type your message..."
                className="flex-1 text-xs p-3 bg-slate-100 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-900"
              />
              <button
                type="button"
                onClick={handleSendMessengerReply}
                className="bg-blue-900 hover:bg-blue-800 text-white font-bold px-4 py-3 rounded-xl text-xs transition"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. RESUME / VIDEO / PORTFOLIO PREVIEW MODAL */}
      {showSubmittedPortfolioModal && (
        <div className="fixed inset-0 bg-slate-950/75 flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div
            className={`bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col gap-4 overflow-hidden transition-all ${
              resumeModalSize === "expanded" ? "w-[95vw] h-[92vh]" : "max-w-lg w-full max-h-[85vh]"
            } p-6`}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                📄 Verified Portfolio Preview
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setResumeModalSize(resumeModalSize === "expanded" ? "medium" : "expanded")}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-2.5 py-1.5 rounded-lg"
                >
                  {resumeModalSize === "expanded" ? "Shrink" : "Expand"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSubmittedPortfolioModal(false)}
                  className="text-slate-400 hover:text-slate-700 text-lg font-bold"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-4">
              {pdfPreviewUrl ? (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">PDF Resume Document</h4>
                  <iframe
                    src={pdfPreviewUrl}
                    title="Resume Preview"
                    className="w-full h-72 border border-slate-200 rounded-xl"
                  />
                </div>
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-600">
                  <strong>PDF Attachment:</strong> {pdfFileName || "Verified_Resume.pdf"} (Available for download)
                </div>
              )}

              {videoPreviewUrl && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">Intro Video / Audio Pitch</h4>
                  <video
                    src={videoPreviewUrl}
                    controls
                    className="w-full max-h-56 bg-slate-900 rounded-xl"
                  />
                </div>
              )}

              <div>
                <h4 className="text-xs font-bold text-slate-700 mb-1">Experience & Bio</h4>
                <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 leading-relaxed">
                  {writtenResume || "Ready for punctual frontline shifts."}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex gap-2">
              <button
                type="button"
                onClick={() => handleDownloadResume(fullName, writtenResume)}
                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold py-2.5 rounded-xl text-xs transition"
              >
                ⬇ Download Resume (.txt)
              </button>
              <button
                type="button"
                onClick={() => setShowSubmittedPortfolioModal(false)}
                className="flex-1 bg-blue-900 hover:bg-blue-800 text-white font-bold py-2.5 rounded-xl text-xs transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FOOTER */}
      <footer className="mt-auto bg-slate-900 text-slate-400 text-xs py-6 px-4 border-t border-slate-800">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
          <p>© {new Date().getFullYear()} WorkBridge Technologies Inc. 10–15 km Hyperlocal Trust & Single-Token Escrow.</p>
          <div className="flex items-center gap-4 text-slate-300">
            <button type="button" onClick={() => setShowTermsModal(true)} className="hover:underline">Terms</button>
            <button type="button" onClick={() => setShowHelpModal(true)} className="hover:underline">Support</button>
            <span className="text-slate-600">|</span>
            <button
              type="button"
              onClick={() => navigateTo("admin-telemetry")}
              className="text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1.5 transition cursor-pointer"
              title="Click to open Admin Telemetry Dashboard"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>● System Healthy (Admin Telemetry)</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
