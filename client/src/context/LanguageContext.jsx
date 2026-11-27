import React, { createContext, useContext, useState, useEffect } from 'react';

export const SUPPORTED_LANGUAGES = [
  { code: 'hi', label: 'हिन्दी', name: 'Hindi', voiceLang: 'hi-IN' },
  { code: 'en', label: 'English', name: 'English', voiceLang: 'en-IN' },
  { code: 'mr', label: 'मराठी', name: 'Marathi', voiceLang: 'mr-IN' },
  { code: 'bn', label: 'বাংলা', name: 'Bengali', voiceLang: 'bn-IN' },
  { code: 'ta', label: 'தமிழ்', name: 'Tamil', voiceLang: 'ta-IN' },
  { code: 'te', label: 'తెలుగు', name: 'Telugu', voiceLang: 'te-IN' },
  { code: 'gu', label: 'ગુજરાતી', name: 'Gujarati', voiceLang: 'gu-IN' }
];

const translations = {
  en: {
    brand_name: 'WorkBridge',
    tagline: 'Hyperlocal 10–15 km Gig Workforce',
    subtagline: 'Single-Token Dynamic Escrow with automated AI verification and instant zero-dispute UPI payouts.',
    nav_home: 'Home',
    nav_employer: 'Employer Portal',
    nav_worker: 'Worker Portal',
    hero_cta_hire: 'Hire Gig Partner (हायर गिग पार्टनर)',
    hero_cta_work: 'Find Gig Near Me (फाइंड गिग नियर मी)',
    badge_geofence: '10–15 km Hyperlocal Radius Active',
    badge_escrow: 'Single-Token Dynamic Escrow',
    badge_ai: 'AI OCR & Video Pitch Verified',
    badge_privacy: 'Privacy Shield Contact Masking',
    escrow_title: 'Single-Token Dynamic Escrow',
    escrow_desc: 'Funds lock into Held upon QR scan, and disburse instantly to Released upon shift punch-out.',
    state_created: 'CREATED',
    state_held: 'HELD (Escrow Locked)',
    state_released: 'RELEASED (Disbursed)',
    state_created_desc: 'Employer funds deposited in vault. Dynamic QR is strictly locked.',
    state_held_desc: 'Escrow funded! Worker dynamic punch-in QR is unlocked and shift timer running.',
    state_released_desc: 'Punch-out verified. Funds transferred immediately via instant UPI rail.',
    punch_in_btn: 'Punch In (Lock Escrow)',
    punch_out_btn: 'Punch Out (Disburse Escrow)',
    shift_timer: 'Live Shift Timer',
    accrued_payout: 'Accrued Wage',
    hourly_rate: 'Hourly Rate',
    hours_worked: 'Hours Worked',
    privacy_shield: 'Privacy Shield Proxy',
    privacy_desc: 'Personal phone numbers are strictly masked. All calls & messages route via secure proxy.',
    virtual_number: 'Virtual Proxy Line',
    voice_assistant: 'Voice Guidance Assistant',
    voice_listening: 'Voice guidance is active. Click to hear instructions.',
    voice_play: 'Read Page Aloud',
    voice_stop: 'Stop Audio',
    kyc_title: 'Automated AI Identity Verification',
    kyc_ocr: 'Government ID Document OCR',
    kyc_pitch: '30-60s Video Pitch NLP',
    kyc_verified: 'Verified Gig Partner',
    kyc_score: 'AI Reliability Score',
    post_gig_title: 'Post Hyperlocal Gig',
    gig_title: 'Shift Title',
    gig_category: 'Skill Tier',
    gig_hours: 'Shift Duration (Hours)',
    gig_rate: 'Rate per Hour (₹, Min ₹60/hr)',
    gig_publish: 'Fund Escrow & Post Gig',
    open_gigs_near_you: 'Curated Gigs (10–15 km Radius)',
    distance_away: 'away',
    apply_now: 'Accept & Punch In',
    status_active: 'Active Shift in Progress',
    status_completed: 'Shift Settled & Paid',
    audit_trail: 'Tamper-Evident Escrow Audit Ledger',
    negotiation_tags: 'Fast-Closing Negotiation (+₹10 to +₹200)'
  },
  hi: {
    brand_name: 'वर्कब्रिज (WorkBridge)',
    tagline: '१०–१५ किमी के दायरे में हाइपरलोकल कार्यबल',
    subtagline: 'सिंगल-टोकन डायनेमिक एस्क्रो, एआई सत्यापन और शून्य-विवाद तत्काल यूपीआई भुगतान।',
    nav_home: 'होम',
    nav_employer: 'नियोक्ता पोर्टल (Employer)',
    nav_worker: 'श्रमिक पोर्टल (Worker)',
    hero_cta_hire: 'हायर गिग पार्टनर (Hire Staff)',
    hero_cta_work: 'फाइंड गिग नियर मी (Find Work)',
    badge_geofence: '१०–१५ किमी हाइपरलोकल दायरा सक्रिय',
    badge_escrow: 'सिंगल-टोकन एस्क्रो प्रणाली',
    badge_ai: 'एआई ओसीआर एवं वीडियो सत्यापन',
    badge_privacy: 'गोपनीयता शील्ड (नंबर मास्किंग)',
    escrow_title: 'सिंगल-टोकन वित्तीय एस्क्रो',
    escrow_desc: 'पंच-इन पर फंड Held में लॉक होता है और पंच-आउट पर तुरंत Released होकर खाते में पहुंचता है।',
    state_created: 'निर्मित (CREATED)',
    state_held: 'सुरक्षित लॉक्ड (HELD)',
    state_released: 'तुरंत जारी (RELEASED)',
    state_created_desc: 'एस्क्रो फंड जमा होने तक डायनामिक क्यूआर सख्त रूप से लॉक रहता है।',
    state_held_desc: 'फंड लॉक्ड! क्यूआर अनलॉक हो चुका है और शिफ्ट टाइमर चालू है।',
    state_released_desc: 'पंच-आउट सत्यापित। यूपीआई के जरिए पैसे तुरंत कामगार के खाते में भेजे गए।',
    punch_in_btn: 'पंच इन करें (फंड लॉक)',
    punch_out_btn: 'पंच आउट करें (पैसे जारी)',
    shift_timer: 'लाइव शिफ्ट टाइमर',
    accrued_payout: 'कुल अर्जित कमाई',
    hourly_rate: 'प्रति घंटा दर',
    hours_worked: 'काम के घंटे',
    privacy_shield: 'प्राइवेसी शील्ड प्रॉक्सी',
    privacy_desc: 'आपका असली फोन नंबर छिपा रहता है। सभी संपर्क वर्चुअल प्रॉक्सी लाइन से गुजरते हैं।',
    virtual_number: 'वर्चुअल प्रॉक्सी नंबर',
    voice_assistant: 'आवाज़ सहायता (Voice Assistant)',
    voice_listening: 'ध्वनि मार्गदर्शन सक्रिय है। पृष्ठ सुनने के लिए क्लिक करें।',
    voice_play: 'पेज पढ़कर सुनाएं',
    voice_stop: 'ध्वनि रोकें',
    kyc_title: 'स्वचालित एआई पहचान सत्यापन',
    kyc_ocr: 'सरकारी पहचान पत्र ओसीआर',
    kyc_pitch: '३०-६० सेकंड वीडियो पिच विश्लेषण',
    kyc_verified: 'सत्यापित गिग पार्टनर',
    kyc_score: 'एआई विश्वसनीयता स्कोर',
    post_gig_title: 'नया काम पोस्ट करें',
    gig_title: 'काम का नाम',
    gig_category: 'कौशल श्रेणी',
    gig_hours: 'काम के घंटे',
    gig_rate: 'प्रति घंटा दर (₹, न्यूनतम ₹60/घंटा)',
    gig_publish: 'एस्क्रो फंड लॉक करें व पोस्ट करें',
    open_gigs_near_you: '१०–१५ किमी के दायरे में उपलब्ध काम',
    distance_away: 'दूरी पर',
    apply_now: 'काम स्वीकार करें (पंच इन)',
    status_active: 'सक्रिय शिफ्ट जारी है',
    status_completed: 'शिफ्ट संपन्न एवं भुगतान सफल',
    audit_trail: 'अपरिवर्तनीय एस्क्रो ऑडिट लेज़र',
    negotiation_tags: 'शीघ्र सहमति टिप (+₹10 से +₹200)'
  },
  mr: {
    brand_name: 'वर्कब्रिज (WorkBridge)',
    tagline: '१०–१५ किमी परिसरातील स्थानिक गिग कामगार',
    subtagline: 'सिंगल-टोकन डायनॅमिक एस्क्रो आणि झटपट यूपीआई खात्यात जमा रकमेसह विश्वासू गिग कर्मचारी.',
    nav_home: 'मुख्यपृष्ठ',
    nav_employer: 'नियोक्ता पोर्टल (Employer)',
    nav_worker: 'कामगार पोर्टल (Worker)',
    hero_cta_hire: 'हायर गिग पार्टनर (कामगार शोधा)',
    hero_cta_work: 'फाइंड गिग नियर मी (काम शोधा)',
    badge_geofence: '१०–१५ किमी जिओफेन्स कार्यरत',
    badge_escrow: 'सिंगल-टोकन एस्क्रो व्यवस्था',
    badge_ai: 'एआय ओसीआर व ऑडिओ पडताळणी',
    badge_privacy: 'प्रायव्हसी शील्ड (फोन नंबर सुरक्षा)',
    escrow_title: 'सिंगल-टोकन आर्थिक एस्क्रो',
    escrow_desc: 'पंच-इन केल्यावर निधी Held मध्ये सुरक्षित होतो आणि पंच-आउट होताच Released होऊन खात्यात जमा होतो.',
    state_created: 'तयार (CREATED)',
    state_held: 'सुरक्षित लॉक (HELD)',
    state_released: 'खात्यात वर्ग (RELEASED)',
    state_created_desc: 'एस्क्रो जमा होईपर्यंत क्यूआर कोड पूर्णपणे लॉक असतो.',
    state_held_desc: 'निधी लॉक झाला! काम सुरू असून थेट शिफ्ट घड्याळ कार्यरत आहे.',
    state_released_desc: 'पंच-आउट पूर्ण. यूपीआयद्वारे पैसे तत्काळ कामगाराच्या बँक खात्यात जमा झाले.',
    punch_in_btn: 'पंच इन करा (निधी लॉक करा)',
    punch_out_btn: 'पंच आउट करा (पैसे मिळवा)',
    shift_timer: 'थेट शिफ्ट घड्याळ (Timer)',
    accrued_payout: 'मिळालेली कमाई',
    hourly_rate: 'ताशी दर',
    hours_worked: 'कामाचे तास',
    privacy_shield: 'प्रायव्हसी शील्ड प्रॉक्सी',
    privacy_desc: 'तुमचा मूळ फोन नंबर उघड केला जात नाही. संपर्क थेट सुरक्षित व्हर्च्युअल नंबरद्वारे होतो.',
    virtual_number: 'व्हर्च्युअल प्रॉक्सी नंबर',
    voice_assistant: 'आवाज सहाय्यक (Voice Assistant)',
    voice_listening: 'आवाज मार्गदर्शन उपलब्ध आहे. माहिती ऐकण्यासाठी क्लिक करा.',
    voice_play: 'माहिती ऐका',
    voice_stop: 'आवाज बंद करा',
    kyc_title: 'स्वयंचलित एआय ओळख पडताळणी',
    kyc_ocr: 'सरकारी दस्तऐवज ओसीआर तपासणी',
    kyc_pitch: '३०-६० सेकंद व्हिडिओ पिच विश्लेषण',
    kyc_verified: 'पडताळणी झालेले कामगार',
    kyc_score: 'विश्वसनीयता गुणांक',
    post_gig_title: 'नवीन काम नोंदवा',
    gig_title: 'कामाचे नाव',
    gig_category: 'कौशल्य प्रवर्ग',
    gig_hours: 'अपेक्षित तास',
    gig_rate: 'ताशी मानधन (₹, किमान ₹60/तास)',
    gig_publish: 'एस्क्रो रक्कम सुरक्षित करून काम द्या',
    open_gigs_near_you: '१०–१५ किमी परिसरातील उपलब्ध कामे',
    distance_away: 'अंतरावर',
    apply_now: 'काम स्वीकारा (पंच इन)',
    status_active: 'काम चालू आहे',
    status_completed: 'काम पूर्ण आणि पैसे जमा',
    audit_trail: 'पारदर्शक एस्क्रो ऑडिट लेजर',
    negotiation_tags: 'त्वरित सहमती टिप (+₹10 ते +₹200)'
  },
  bn: {
    brand_name: 'ওয়ার্কব্রিজ (WorkBridge)',
    tagline: '১০–১৫ কিমি মধ্যে হাইপারলোকাল গিগ কর্মী',
    subtagline: 'সিঙ্গেল-টোকেন ডায়নামিক এসক্রো ও যাচাইকৃত তাত্ক্ষণিক ইউপিআই পেমেন্ট।',
    nav_home: 'হোম',
    nav_employer: 'নিয়োগকারী পোর্টাল',
    nav_worker: 'কর্মী পোর্টাল',
    hero_cta_hire: 'হায়ার গিগ পার্টনার',
    hero_cta_work: 'নিকটবর্তী কাজ খুঁজুন',
    badge_geofence: '১০–১৫ কিমি জোন সক্রিয়',
    badge_escrow: 'সিঙ্গেল-টোকেন এসক্রো',
    badge_ai: 'এআই ও রক্তব যাচাইকরণ',
    badge_privacy: 'প্রাইভেসি শিল্ড',
    punch_in_btn: 'পাঞ্চ ইন (তহবিল লক)',
    punch_out_btn: 'পাঞ্চ আউট (টাকা প্রদান)',
    shift_timer: 'লাইভ শিফট টাইমার',
    accrued_payout: 'অর্জিত আয়',
    hourly_rate: 'ঘণ্টাপ্রতি হার (ন্যূনতম ₹৬০)',
    hours_worked: 'কাজের ঘণ্টা',
    privacy_shield: 'প্রাইভেসি প্রক্সি',
    voice_assistant: 'ভয়েস সহায়িকা',
    voice_play: 'পৃষ্ঠা শুনে নিন',
    voice_stop: 'ভয়েস বন্ধ করুন',
    kyc_title: 'এআই পরিচয় যাচাইকরণ',
    post_gig_title: 'নতুন কাজ পোস্ট করুন',
    open_gigs_near_you: '১০–১৫ কিমি মধ্যে উপলব্ধ কাজ',
    apply_now: 'কাজ গ্রহণ করুন'
  },
  ta: {
    brand_name: 'ஒர்க்பிரிட்ஜ் (WorkBridge)',
    tagline: '10–15 கிமீ சுற்றளவில் உடனடி கிக் பணியாளர்கள்',
    subtagline: 'ஒற்றை டோக்கன் எஸ்க்ரோ மற்றும் உடனடி UPI பணப் பரிமாற்றம்.',
    nav_home: 'முகப்பு',
    nav_employer: 'முதலாளி போர்ட்டல்',
    nav_worker: 'பணியாளர் போர்ட்டல்',
    hero_cta_hire: 'கிக் பார்ட்னரை நியமிக்கவும்',
    hero_cta_work: 'அருகிலுள்ள வேலைகளைக் கண்டறியவும்',
    badge_geofence: '10–15 கிமீ சுற்றளவு செயலில் உள்ளது',
    badge_escrow: 'டைனமிக் எஸ்க்ரோ',
    punch_in_btn: 'பஞ்ச் இன் (பணம் பூட்டு)',
    punch_out_btn: 'பஞ்ச் அவுட் (பணம் வெளியிடு)',
    shift_timer: 'நேரடி ஷிப்ட் டைமர்',
    hourly_rate: 'மணிநேர ஊதியம் (குறைந்தபட்சம் ₹60)',
    voice_assistant: 'குரல் வழிகாட்டுதல்',
    voice_play: 'கேளுங்கள்',
    voice_stop: 'நிறுத்துங்கள்',
    open_gigs_near_you: '10–15 கிமீ உள்ள வேலைகள்',
    apply_now: 'ஏற்றுக்கொள்ளுங்கள்'
  },
  te: {
    brand_name: 'వర్క్‌బ్రిడ్జ్ (WorkBridge)',
    tagline: '10–15 కిమీ పరిధిలో హైపర్‌లోకల్ గిగ్ వర్క్‌ఫోర్స్',
    subtagline: 'సింగిల్-టోకెన్ డైనమిక్ ఎస్క్రో మరియు తక్షణ UPI చెల్లింపులు.',
    nav_home: 'హోమ్',
    nav_employer: 'ఎంప్లాయర్ పోర్టల్',
    nav_worker: 'వర్కర్ పోర్టల్',
    hero_cta_hire: 'గిగ్ పార్టనర్‌ను నియమించండి',
    hero_cta_work: 'నా దగ్గర పనిని కనుగొనండి',
    badge_geofence: '10–15 కిమీ జియోఫెన్స్ యాక్టివ్',
    punch_in_btn: 'పంచ్ ఇన్ చేయండి',
    punch_out_btn: 'పంచ్ అవుట్ చేయండి',
    shift_timer: 'లైవ్ షిఫ్ట్ టైమర్',
    hourly_rate: 'గంట రేటు (కనీసం ₹60)',
    voice_assistant: 'వాయిస్ అసిస్టెంట్',
    voice_play: 'వినండి',
    voice_stop: 'ఆపండి',
    open_gigs_near_you: '10–15 కిమీ పరిధిలో పనులు',
    apply_now: 'పని ప్రారంభించండి'
  },
  gu: {
    brand_name: 'વર્કબ્રિજ (WorkBridge)',
    tagline: '૧૦–૧૫ કિમી ત્રિજ્યામાં હાઇપરલોકલ ગિગ વર્કફોર્સ',
    subtagline: 'સિંગલ-ટોકન ડાયનેમિક એસ્ક્રો અને ત્વરિત UPI ચૂકવણી.',
    nav_home: 'હોમ',
    nav_employer: 'એમ્પ્લોયર પોર્ટલ',
    nav_worker: 'વર્કર પોર્ટલ',
    hero_cta_hire: 'ગિગ પાર્ટનર હાયર કરો',
    hero_cta_work: 'મારી નજીક કામ શોધો',
    badge_geofence: '૧૦–૧૫ કિમી ઝોન સક્રિય',
    punch_in_btn: 'પંચ ઇન (ફંડ લૉક)',
    punch_out_btn: 'પંચ આઉટ (ચૂકવણી મેળવો)',
    shift_timer: 'લાઇવ શિફ્ટ ટાઈમર',
    hourly_rate: 'કલાક દીઠ દર (ઓછામાં ઓછા ₹60)',
    voice_assistant: 'વોઇસ સહાયક',
    voice_play: 'સાંભળો',
    voice_stop: 'બંધ કરો',
    open_gigs_near_you: '૧૦–૧૫ કિમીમાં ઉપલબ્ધ કામ',
    apply_now: 'કામ સ્વીકારો'
  }
};

const LanguageContext = createContext();

export const LanguageProvider = ({ children }) => {
  const [language, setLanguageState] = useState(() => {
    return localStorage.getItem('wb_language') || 'hi';
  });

  const setLanguage = (lang) => {
    const validCodes = SUPPORTED_LANGUAGES.map((l) => l.code);
    if (validCodes.includes(lang)) {
      setLanguageState(lang);
      localStorage.setItem('wb_language', lang);
    }
  };

  const t = (key) => {
    const langDict = translations[language] || translations.hi || translations.en;
    return langDict[key] || translations.en[key] || translations.hi[key] || key;
  };

  const getVoiceLang = () => {
    const found = SUPPORTED_LANGUAGES.find((l) => l.code === language);
    return found ? found.voiceLang : 'hi-IN';
  };

  // Web Speech API Voice synthesis helper
  const speakText = (textToSpeak) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.lang = getVoiceLang();
    utterance.rate = 0.95;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        supportedLanguages: SUPPORTED_LANGUAGES,
        t,
        speakText,
        stopSpeaking,
        translations: translations[language]
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);
