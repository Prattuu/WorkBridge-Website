const CORE_CATEGORIES = [
  {
    key: 'unskilled',
    label: 'Unskilled',
    shortLabel: 'Simple Helper Jobs',
    description: 'Helper, dog walking, basic errands, cleaning, loading & packing',
    examples: ['Helper', 'Dog Walking', 'Cleaning', 'Errands', 'Packing'],
    icon: 'helper',
  },
  {
    key: 'semi_skilled',
    label: 'Semi-Skilled',
    shortLabel: 'Hands-On & Student Gigs',
    description: 'Makeup, cafe/kitchen help, bike delivery, retail & event support',
    examples: ['Makeup Artist', 'Cafe / Kitchen', 'Delivery Rider', 'Student Gigs'],
    icon: 'sparkle',
  },
  {
    key: 'skilled',
    label: 'Skilled',
    shortLabel: 'Trade & Technical Work',
    description: 'Electrician, plumbing, carpentry, AC/appliance repair & site trades',
    examples: ['Electrician', 'Plumber', 'Carpenter', 'AC Repair', 'Technician'],
    icon: 'wrench',
  },
  {
    key: 'online_freelancing',
    label: 'Online / Freelancing',
    shortLabel: 'Work From Home',
    description: 'Remote digital tasks done online without physical travel',
    examples: ['Data Entry', 'Canva Design', 'Video Editing', 'Tutoring', 'Social Media'],
    icon: 'laptop',
  },
];

const SKILL_DICTIONARY = [
  // Unskilled
  { skill: 'Housekeeping & Cleaning', coreCategory: 'unskilled', patterns: ['clean', 'cleaning', 'housekeep', 'sweep', 'mop', 'sanitiz', 'dusting', 'maid'] },
  { skill: 'Dog Walking & Pet Care', coreCategory: 'unskilled', patterns: ['dog', 'pet', 'walk', 'walking', 'puppy'] },
  { skill: 'Errands & Runner', coreCategory: 'unskilled', patterns: ['errand', 'grocery', 'pickup', 'drop', 'runner', 'queue', 'parcel'] },
  { skill: 'Loading & Packing Helper', coreCategory: 'unskilled', patterns: ['load', 'unload', 'pack', 'packing', 'helper', 'warehouse', 'lifting', 'sort', 'stall'] },
  { skill: 'Gardening & Upkeep', coreCategory: 'unskilled', patterns: ['garden', 'plant', 'lawn', 'water'] },

  // Semi-Skilled
  { skill: 'Makeup & Beauty Styling', coreCategory: 'semi_skilled', patterns: ['makeup', 'bridal', 'mehendi', 'mehndi', 'hair', 'salon', 'beauty', 'facial', 'lipstick', 'eyeliner'] },
  { skill: 'Cooking & Kitchen Help', coreCategory: 'semi_skilled', patterns: ['cook', 'cooking', 'kitchen', 'chef', 'tiffin', 'chop', 'baking', 'food', 'roti', 'curry'] },
  { skill: 'Barista & Cafe Service', coreCategory: 'semi_skilled', patterns: ['barista', 'coffee', 'cafe', 'espresso', 'tea', 'counter', 'waiter', 'steward', 'catering'] },
  { skill: 'Bike Delivery Rider', coreCategory: 'semi_skilled', patterns: ['delivery', 'rider', 'bike', 'scooter', 'courier', 'dispatch', 'zomato', 'swiggy', 'route'] },
  { skill: 'Retail & Cashier Support', coreCategory: 'semi_skilled', patterns: ['cashier', 'retail', 'billing', 'pos', 'promoter', 'store', 'shop', 'sales'] },
  { skill: 'Tailoring & Stitching', coreCategory: 'semi_skilled', patterns: ['tailor', 'stitch', 'sewing', 'alteration', 'boutique'] },
  { skill: 'Driving & Transport', coreCategory: 'semi_skilled', patterns: ['driver', 'driving', 'car', 'auto', 'cab'] },

  // Skilled
  { skill: 'Electrical & Wiring', coreCategory: 'skilled', patterns: ['electric', 'wiring', 'switchboard', 'panel', 'inverter', 'mcb', 'bulb'] },
  { skill: 'Plumbing & Pipe Fitting', coreCategory: 'skilled', patterns: ['plumb', 'pipe', 'tap', 'leak', 'bathroom', 'sink'] },
  { skill: 'Carpentry & Woodwork', coreCategory: 'skilled', patterns: ['carpent', 'wood', 'furniture', 'door', 'hinge', 'drill'] },
  { skill: 'AC & Appliance Repair', coreCategory: 'skilled', patterns: ['ac', 'fridge', 'washing machine', 'repair', 'technician', 'appliance', 'cooling'] },
  { skill: 'Painting & Wall Finish', coreCategory: 'skilled', patterns: ['paint', 'wall', 'putty', 'polish', 'brush'] },
  { skill: 'Welding & Fabrication', coreCategory: 'skilled', patterns: ['weld', 'metal', 'iron', 'fabricat'] },

  // Online / Freelancing
  { skill: 'Data Entry & Excel', coreCategory: 'online_freelancing', patterns: ['data entry', 'excel', 'spreadsheet', 'typing', 'sheets', 'ms office', 'word'] },
  { skill: 'Canva & Graphic Design', coreCategory: 'online_freelancing', patterns: ['canva', 'graphic', 'poster', 'logo', 'photoshop', 'figma', 'design', 'thumbnail'] },
  { skill: 'Video Editing & Reels', coreCategory: 'online_freelancing', patterns: ['video edit', 'reels', 'capcut', 'premiere', 'youtube', 'shorts'] },
  { skill: 'Social Media & Content', coreCategory: 'online_freelancing', patterns: ['social media', 'instagram', 'content', 'caption', 'copywrit', 'blog', 'translation'] },
  { skill: 'Online Tutoring & Homework Help', coreCategory: 'online_freelancing', patterns: ['tutor', 'teach', 'tuition', 'math', 'english', 'coding', 'homework'] },
  { skill: 'Customer Support & Telecalling', coreCategory: 'online_freelancing', patterns: ['telecall', 'support', 'chat support', 'remote', 'crm', 'call'] },
];

const STOP_WORDS = new Set([
  'with', 'that', 'this', 'from', 'your', 'have', 'will', 'work', 'demo', 'video', 'skill',
  'about', 'style', 'into', 'they', 'their', 'what', 'when', 'where', 'here', 'there',
  'very', 'good', 'best', 'fast', 'easy', 'help', 'time', 'years', 'experience', 'using',
]);

/**
 * Extract searchable skill keywords and suggested profile skills from video title/description/transcript/filename.
 */
function extractSkillKeywords({ title = '', description = '', transcript = '', filename = '', hintCategory = '' } = {}) {
  const combined = `${title} ${description} ${transcript} ${filename}`.toLowerCase();
  const matchedSkills = [];
  const keywordSet = new Set();
  const categoryScores = {
    unskilled: 0,
    semi_skilled: 0,
    skilled: 0,
    online_freelancing: 0,
  };

  for (const entry of SKILL_DICTIONARY) {
    const hits = entry.patterns.filter((pat) => combined.includes(pat));
    if (hits.length > 0) {
      matchedSkills.push({
        skill: entry.skill,
        coreCategory: entry.coreCategory,
        score: hits.length,
        matchedTokens: hits,
      });
      categoryScores[entry.coreCategory] += hits.length;
      keywordSet.add(entry.skill.toLowerCase());
      hits.forEach((h) => keywordSet.add(h));
    }
  }

  matchedSkills.sort((a, b) => b.score - a.score);

  // Add clean standalone words from title/description so custom niche skills are also searchable
  const rawTokens = `${title} ${description} ${transcript}`
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  for (const tok of rawTokens) {
    if (keywordSet.size >= 15) break;
    keywordSet.add(tok);
  }

  let detectedCategory = ['unskilled', 'semi_skilled', 'skilled', 'online_freelancing'].includes(hintCategory)
    ? hintCategory
    : 'semi_skilled';

  if (!hintCategory || !categoryScores[hintCategory]) {
    let bestScore = 0;
    for (const [cat, score] of Object.entries(categoryScores)) {
      if (score > bestScore) {
        bestScore = score;
        detectedCategory = cat;
      }
    }
  }

  const suggestedSkills = matchedSkills.map((m) => m.skill);
  if (!suggestedSkills.length && title.trim()) {
    suggestedSkills.push(title.trim().slice(0, 60));
  }

  return {
    coreCategory: detectedCategory,
    keywords: Array.from(keywordSet).slice(0, 15),
    suggestedSkills: suggestedSkills.slice(0, 3),
  };
}

module.exports = {
  CORE_CATEGORIES,
  extractSkillKeywords,
};
