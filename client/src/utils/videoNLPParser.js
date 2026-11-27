/**
 * WorkBridge Speech-to-Text & NLP Pitch Analyzer
 * Simulates OpenAI Whisper speech transcription + BERT keyword tagger
 * Parses 30-60 second candidate pitch into structured digital resume badges
 */

const KEYWORD_TAXONOMY = [
  {
    skill: 'Latte Art & Brewing',
    regex: /latte|coffee|espresso|barista|cappuccino|brew|steaming/i,
    category: 'Food & Beverage',
    tier: 'Semi-Skilled'
  },
  {
    skill: 'Inventory Management',
    regex: /inventory|stock|audit|count|dispatch|warehouse|godown/i,
    category: 'Logistics',
    tier: 'Semi-Skilled'
  },
  {
    skill: 'Two-Wheeler & Delivery',
    regex: /bike|two-wheeler|delivery|scooter|license|rider/i,
    category: 'Field & Delivery',
    tier: 'Freelance & Field'
  },
  {
    skill: 'POS & Cashier Billing',
    regex: /cashier|billing|pos|counter|scanner|upi|tally/i,
    category: 'Retail & Commercial',
    tier: 'Educated Shift'
  },
  {
    skill: 'Heavy Loading & Pallet',
    regex: /loading|unloading|pallet|heavy|lifting|carton|stacking/i,
    category: 'Warehousing',
    tier: 'Under-Skilled / Semi-Skilled'
  },
  {
    skill: 'Punctual & Reliable',
    regex: /time|punctual|reliable|shift|always on time|committed|responsible/i,
    category: 'Soft Skill',
    tier: 'Universal'
  },
  {
    skill: 'Electrical & Wiring',
    regex: /electric|wiring|panel|circuit|mcb|short circuit|cable/i,
    category: 'Certified Trades',
    tier: 'Certified Trades'
  },
  {
    skill: 'AC & Cooling Maintenance',
    regex: /ac|air conditioner|duct|filter|coil|gas|refrigerant/i,
    category: 'Certified Trades',
    tier: 'Certified Trades'
  },
  {
    skill: 'Customer Service & Greeting',
    regex: /customer|guest|reception|greeting|usher|polite|courtesy/i,
    category: 'Hospitality',
    tier: 'Educated Shift'
  },
  {
    skill: 'Pressure Wash & Deep Clean',
    regex: /cleaning|pressure wash|scrubbing|hose|tank|sweeping/i,
    category: 'Sanitization',
    tier: 'Under-Skilled'
  }
];

export async function parseCandidatePitch(transcript, videoDurationSeconds = 34, candidateName = 'Ramesh Patil') {
  // Simulate whisper transcribing & BERT embedding analysis
  await new Promise((resolve) => setTimeout(resolve, 900));

  const text = transcript || '';
  const detectedSkills = [];

  KEYWORD_TAXONOMY.forEach((item) => {
    if (item.regex.test(text)) {
      if (!detectedSkills.includes(item.skill)) {
        detectedSkills.push(item.skill);
      }
    }
  });

  // Default fallback badges if transcript was brief
  if (detectedSkills.length === 0) {
    detectedSkills.push('General Assistant', 'Hyperlocal Shift Ready', 'Punctual & Reliable');
  }

  const hasPunctual = /time|punctual|always on time|early/i.test(text);
  const wordCount = text.trim().split(/\s+/).length;
  const reliabilityScore = Math.min(99, Math.max(88, 85 + Math.floor(detectedSkills.length * 2.5) + (hasPunctual ? 4 : 0)));

  return {
    success: true,
    engine: 'WorkBridge Whisper-STT + RoBERTa Skill-Tagging v2.1',
    timestamp: new Date().toISOString(),
    candidate_name: candidateName,
    duration_seconds: videoDurationSeconds,
    word_count: wordCount,
    transcription_raw: text,
    nlp_metrics: {
      extracted_skills: detectedSkills,
      reliability_score: reliabilityScore,
      sentiment: 'High Commitment & Trustworthy',
      sentiment_score: 0.94,
      punctuality_intent: hasPunctual ? 'EXCELLENT' : 'GOOD',
      confidence_level: 'AI_VERIFIED',
      recommended_roles: detectedSkills.slice(0, 3)
    },
    digital_card_summary: `${candidateName} has demonstrated proficiency in ${detectedSkills.slice(0, 3).join(', ')} with a verified AI reliability score of ${reliabilityScore}/100.`
  };
}

