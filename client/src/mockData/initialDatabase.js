/**
 * WorkBridge Initial Database Mock
 * Normalized relational schema (mimicking AWS RDS 3NF PostgreSQL architecture)
 * Pre-seeded with Founder, 5 staff admins, verified workers, employers,
 * active escrow tokens, live shifts, and privacy proxy communication logs.
 */

export const ADMIN_STAFF_MEMBERS = [
  {
    id: 'adm_001',
    name: 'Arjun Mehta',
    role_title: 'Founder & CEO',
    email: 'arjun@workbridge.in',
    avatar: 'AM',
    badge: 'Executive',
    permissions: ['all', 'telemetry', 'escrow_override', 'kyc_override', 'staff_manage']
  },
  {
    id: 'adm_002',
    name: 'Pooja Varma',
    role_title: 'KYC & Compliance Lead',
    email: 'pooja.v@workbridge.in',
    avatar: 'PV',
    badge: 'KYC Lead',
    permissions: ['kyc_read', 'kyc_approve', 'kyc_reject', 'audit_view']
  },
  {
    id: 'adm_003',
    name: 'Rahul Deshmukh',
    role_title: 'Escrow & Financial Disputes Officer',
    email: 'rahul.d@workbridge.in',
    avatar: 'RD',
    badge: 'Escrow Officer',
    permissions: ['escrow_view', 'escrow_release', 'escrow_refund', 'disputes_resolve']
  },
  {
    id: 'adm_004',
    name: 'Aakash Singh',
    role_title: 'Hyperlocal Operations Manager',
    email: 'aakash.s@workbridge.in',
    avatar: 'AS',
    badge: 'Ops Manager',
    permissions: ['telemetry', 'shift_monitor', 'demand_analytics', 'geofence_adjust']
  },
  {
    id: 'adm_005',
    name: 'Sneha Patil',
    role_title: 'Worker Onboarding & Voice Support Specialist',
    email: 'sneha.p@workbridge.in',
    avatar: 'SP',
    badge: 'Support Lead',
    permissions: ['worker_view', 'voice_support', 'kyc_review', 'comms_audit']
  },
  {
    id: 'adm_006',
    name: 'Kunal Nair',
    role_title: 'Platform Security & Anti-Fraud Engineer',
    email: 'kunal.n@workbridge.in',
    avatar: 'KN',
    badge: 'Security Lead',
    permissions: ['security_audit', 'proxy_monitor', 'tamper_detection', 'tamper_flag']
  }
];

export const INITIAL_DATABASE = {
  users: [
    {
      id: 'usr_wrk_001',
      role: 'worker',
      name: 'Ramesh Patil',
      email: 'ramesh.patil@workbridge.in',
      phone_masked: '+91 98XXX-WB101',
      phone_raw: '+91 98201 44892',
      rating: 4.95,
      total_gigs_completed: 68,
      is_active: true,
      language_pref: 'mr',
      upi_id: 'ramesh.patil@okaxis',
      created_at: '2026-09-12T10:00:00Z'
    },
    {
      id: 'usr_wrk_002',
      role: 'worker',
      name: 'Sunita Sharma',
      email: 'sunita.sharma@workbridge.in',
      phone_masked: '+91 97XXX-WB102',
      phone_raw: '+91 97692 88410',
      rating: 4.88,
      total_gigs_completed: 44,
      is_active: true,
      language_pref: 'hi',
      upi_id: 'sunita.s@oksbi',
      created_at: '2026-09-20T11:30:00Z'
    },
    {
      id: 'usr_wrk_003',
      role: 'worker',
      name: 'Amit Shinde',
      email: 'amit.shinde@workbridge.in',
      phone_masked: '+91 91XXX-WB103',
      phone_raw: '+91 91673 22915',
      rating: 4.75,
      total_gigs_completed: 29,
      is_active: true,
      language_pref: 'mr',
      upi_id: 'amit.shinde@okhdfcbank',
      created_at: '2026-10-02T09:15:00Z'
    },
    {
      id: 'usr_wrk_004',
      role: 'worker',
      name: 'Imran Khan',
      email: 'imran.khan@workbridge.in',
      phone_masked: '+91 99XXX-WB104',
      phone_raw: '+91 99302 77123',
      rating: 4.90,
      total_gigs_completed: 52,
      is_active: true,
      language_pref: 'hi',
      upi_id: 'imran.k@okicici',
      created_at: '2026-10-05T14:40:00Z'
    },
    {
      id: 'usr_emp_001',
      role: 'employer',
      name: 'Vikram Joshi',
      company_name: 'Metro Logistics Distribution Center',
      email: 'vikram@metrologistics.in',
      phone_masked: '+91 98XXX-WB201',
      phone_raw: '+91 98200 11984',
      rating: 4.92,
      total_gigs_posted: 58,
      is_active: true,
      language_pref: 'en',
      created_at: '2026-08-15T08:00:00Z'
    },
    {
      id: 'usr_emp_002',
      role: 'employer',
      name: 'Ananya Deshpande',
      company_name: 'Blue Tokai Roastery & Cafe',
      email: 'ananya@bluetokai.in',
      phone_masked: '+91 96XXX-WB202',
      phone_raw: '+91 96191 55670',
      rating: 4.85,
      total_gigs_posted: 24,
      is_active: true,
      language_pref: 'en',
      created_at: '2026-09-01T12:00:00Z'
    }
  ],

  worker_profiles: [
    {
      id: 'wrk_prf_001',
      user_id: 'usr_wrk_001',
      full_name: 'Ramesh Patil',
      kyc_status: 'verified', // 'pending' | 'verified' | 'rejected'
      verification_score: 97,
      document_type: 'Aadhaar Card',
      ocr_data: {
        document_type: 'Aadhaar (UIDAI)',
        id_number: '8942 1083 4921',
        full_name: 'RAMESH DNYANESHWAR PATIL',
        dob: '14/05/1992',
        gender: 'MALE',
        address: 'Room 12, Chawl No. 4, LBS Marg, Kurla West, Mumbai 400070',
        confidence_score: 98.4,
        tamper_probability: 0.012,
        hologram_valid: true
      },
      video_pitch: {
        duration_seconds: 34,
        video_url: 'https://workbridge-assets.s3.ap-south-1.amazonaws.com/pitches/ramesh_patil.webm',
        audio_transcript: 'Namaste! I am Ramesh Patil. I have 4 years experience in pallet warehouse loading, barcode dispatching, and heavy logistics. Always on time and live 1 km away.',
        extracted_skills: ['Heavy Loading', 'Pallet Stacking', 'Barcode Scanning', 'Punctual & Reliable'],
        reliability_score: 96,
        sentiment: 'High Commitment',
        punctuality_intent: 'EXCELLENT'
      },
      skills: ['Warehouse Loading', 'Pallet Stacking', 'Inventory Audit', 'Heavy Lifting'],
      optional_certifications: [
        { title: 'Forklift Safety Basics (NSDC)', issuer: 'National Skill Development Corp', year: 2024, verified: true }
      ],
      hourly_rate: 240,
      current_lat: 19.0760,
      current_lng: 72.8777,
      is_available: true
    },
    {
      id: 'wrk_prf_002',
      user_id: 'usr_wrk_002',
      full_name: 'Sunita Sharma',
      kyc_status: 'verified',
      verification_score: 95,
      document_type: 'Voter ID',
      ocr_data: {
        document_type: 'Election Commission Voter ID',
        id_number: 'MH/04/082/98214',
        full_name: 'SUNITA RADHESHYAM SHARMA',
        dob: '20/11/1995',
        gender: 'FEMALE',
        address: 'Flat 302, Sai Kripa Society, Santacruz East, Mumbai 400055',
        confidence_score: 96.2,
        tamper_probability: 0.024,
        hologram_valid: true
      },
      video_pitch: {
        duration_seconds: 41,
        video_url: 'https://workbridge-assets.s3.ap-south-1.amazonaws.com/pitches/sunita_sharma.webm',
        audio_transcript: 'Hello, my name is Sunita. I am a certified electrical technician and home appliance specialist. I repair circuit breakers, fans, and wiring safely and fast.',
        extracted_skills: ['Electrical Wiring', 'Multimeter Testing', 'Appliance Repair', 'Safety Certified'],
        reliability_score: 94,
        sentiment: 'Courteous & Professional',
        punctuality_intent: 'HIGH'
      },
      skills: ['Electrical Wiring', 'Appliance Repair', 'Panel Diagnostic', 'Safety Compliance'],
      optional_certifications: [
        { title: 'Wireman Certificate Class II', issuer: 'Govt Polytechnic Chembur', year: 2023, verified: true }
      ],
      hourly_rate: 340,
      current_lat: 19.0825,
      current_lng: 72.8835,
      is_available: true
    },
    {
      id: 'wrk_prf_003',
      user_id: 'usr_wrk_003',
      full_name: 'Amit Shinde',
      kyc_status: 'pending', // Pending staff review in KYC Queue
      verification_score: 89,
      document_type: 'PAN Card',
      ocr_data: {
        document_type: 'Income Tax PAN Card',
        id_number: 'BKWPS8192K',
        full_name: 'AMIT PRAKASH SHINDE',
        dob: '08/02/1998',
        gender: 'MALE',
        address: 'Bandra Reclamation Colony, Bandra West, Mumbai 400050',
        confidence_score: 91.5,
        tamper_probability: 0.048,
        hologram_valid: true
      },
      video_pitch: {
        duration_seconds: 29,
        video_url: 'https://workbridge-assets.s3.ap-south-1.amazonaws.com/pitches/amit_shinde.webm',
        audio_transcript: 'Hello sir, I have experience with cafe coffee machines, milk steaming, and cashier billing. I am ready for evening shifts in Bandra or BKC.',
        extracted_skills: ['Latte Art', 'Coffee Brewing', 'POS Billing', 'Two-Wheeler'],
        reliability_score: 91,
        sentiment: 'Enthusiastic',
        punctuality_intent: 'HIGH'
      },
      skills: ['Barista', 'Beverage Prep', 'POS Operation', 'Customer Service'],
      optional_certifications: [],
      hourly_rate: 260,
      current_lat: 19.0550,
      current_lng: 72.8310,
      is_available: true
    }
  ],

  employer_profiles: [
    {
      id: 'emp_prf_001',
      user_id: 'usr_emp_001',
      company_name: 'Metro Logistics Distribution Center',
      business_type: 'Commercial Storefront',
      premise_tag: 'Commercial Warehouse / Storefront',
      address: 'Plot 42, Kurla West Commercial Estate, Mumbai 400070',
      geo_lat: 19.0728,
      geo_lng: 72.8795,
      gstin: '27AABCU9603R1ZM',
      pan: 'AABCU9603R',
      is_verified: true,
      escrow_pool_balance: 24500.00
    },
    {
      id: 'emp_prf_002',
      user_id: 'usr_emp_002',
      company_name: 'Blue Tokai Roastery & Cafe',
      business_type: 'Commercial Storefront',
      premise_tag: 'Commercial Cafe & Eatery',
      address: 'Unit 3, Ground Floor, Godrej BKC, Bandra Kurla Complex 400051',
      geo_lat: 19.0657,
      geo_lng: 72.8686,
      gstin: '27AAGCB4402Q1ZO',
      pan: 'AAGCB4402Q',
      is_verified: true,
      escrow_pool_balance: 18200.00
    },
    {
      id: 'emp_prf_003',
      user_id: 'usr_emp_003',
      company_name: 'Shanti Heights Co-op Housing Society',
      business_type: 'Private Residence/Society',
      premise_tag: 'Private Residence/Society',
      address: 'Near Chunabhatti Railway Crossing, Mumbai 400022',
      geo_lat: 19.0526,
      geo_lng: 72.8718,
      gstin: 'N/A (Co-op Housing Registration: MUM/MH-4421/2012)',
      pan: 'AAATS8812F',
      is_verified: true,
      escrow_pool_balance: 9500.00
    }
  ],

  // Active Shifts
  shifts: [
    {
      id: 'shf_1001',
      gig_id: 'gig_semi_02',
      gig_title: 'Express Warehouse Pallet Sorter',
      worker_id: 'wrk_prf_001',
      worker_name: 'Ramesh Patil',
      employer_id: 'emp_prf_001',
      employer_name: 'Metro Logistics Hub',
      escrow_token_id: 'tok_esc_960',
      status: 'active', // 'active' | 'completed' | 'cancelled'
      punch_in_time: new Date(Date.now() - 38 * 60000).toISOString(),
      punch_out_time: null,
      punch_in_lat: 19.0729,
      punch_in_lng: 72.8794,
      punch_out_lat: null,
      punch_out_lng: null,
      geo_distance_meters: 14.2,
      hourly_rate: 240,
      total_duration_minutes: 38,
      accrued_payout: 152.00,
      max_escrow_wage: 960.00
    }
  ],

  // Escrow Tokens (Lifecycle: Created -> Held -> Released / Refunded)
  escrow_tokens: [
    {
      id: 'tok_esc_960',
      gig_id: 'gig_semi_02',
      shift_id: 'shf_1001',
      employer_id: 'emp_prf_001',
      worker_id: 'wrk_prf_001',
      amount: 960.00,
      platform_fee: 120.00, // 12.5% take rate
      worker_payout_target: 840.00,
      status: 'Held', // STRICT: Dynamic QR code active because status is 'Held'
      token_hash: '0x9fa41c88c7b822ee40b90e15967dc21f456c7890abcdef1234567890abcdef12',
      tx_hash: '0x4f128ab67cde8910fedcba98765432101234567890abcdef1234567890abcdef',
      locked_at: new Date(Date.now() - 38 * 60000).toISOString(),
      released_at: null,
      payout_rail: 'UPI Instant Disbursal (Razorpay Escrow Vault)'
    },
    {
      id: 'tok_esc_1300',
      gig_id: 'gig_semi_01',
      shift_id: null,
      employer_id: 'emp_prf_002',
      worker_id: null,
      amount: 1300.00,
      platform_fee: 162.50,
      worker_payout_target: 1137.50,
      status: 'Created', // Still in Created; QR code locked until employer confirms escrow lock
      token_hash: '0x88bb193efac43210987654321fedcba0987654321fedcba09876543210fedcba',
      tx_hash: '0x55aa431098efac43210987654321fedcba0987654321fedcba09876543210fed',
      locked_at: null,
      released_at: null,
      payout_rail: 'UPI Instant Disbursal'
    }
  ],

  // Tamper-Evident Audit Ledger (Ed25519 & SHA256 simulation)
  audit_ledger: [
    {
      id: 'ledg_001',
      escrow_token_id: 'tok_esc_960',
      event_type: 'ESCROW_FUNDS_LOCKED',
      previous_state: 'Created',
      new_state: 'Held',
      amount: 960.00,
      initiated_by: 'Vikram Joshi (Employer)',
      signature: 'sig_ed25519_f8a9201bcde',
      note: 'INR 960.00 locked in Razorpay Virtual Escrow Vault. Shift punch-in QR enabled.',
      timestamp: new Date(Date.now() - 40 * 60000).toISOString()
    },
    {
      id: 'ledg_002',
      escrow_token_id: 'tok_esc_960',
      event_type: 'SHIFT_PUNCH_IN_VERIFIED',
      previous_state: 'Held',
      new_state: 'Held',
      amount: 960.00,
      initiated_by: 'Ramesh Patil (Worker)',
      signature: 'sig_ed25519_9921bc4f1a0',
      note: 'Worker Ramesh scanned dynamic QR inside 5km hub (14.2m GPS verification). Shift timer running.',
      timestamp: new Date(Date.now() - 38 * 60000).toISOString()
    }
  ],

  // In-App Communication & Privacy Shield Audit Records
  contact_mask_sessions: [
    {
      id: 'cms_001',
      gig_id: 'gig_semi_02',
      employer_name: 'Metro Logistics Hub',
      worker_name: 'Ramesh Patil',
      virtual_proxy_number: '+91 22 6900 4589',
      worker_masked_phone: '+91 98XXX-WB101',
      employer_masked_phone: '+91 98XXX-WB201',
      total_calls: 2,
      total_messages: 5,
      is_flagged_for_dispute: false,
      last_activity: '12 minutes ago',
      messages: [
        { sender: 'employer', text: 'Ramesh, please report to Gate 4 at the Kurla depot.', time: '09:45 AM' },
        { sender: 'worker', text: 'Namaste sir, I am right outside Gate 4 with my safety boots.', time: '09:48 AM' },
        { sender: 'employer', text: 'Great, scan the dynamic QR on the reception tablet to punch in.', time: '09:50 AM' }
      ]
    },
    {
      id: 'cms_002',
      gig_id: 'gig_cert_01',
      employer_name: 'PowerGrid Electro-Works',
      worker_name: 'Sunita Sharma',
      virtual_proxy_number: '+91 22 6900 8912',
      worker_masked_phone: '+91 97XXX-WB102',
      employer_masked_phone: '+91 99XXX-WB304',
      total_calls: 1,
      total_messages: 3,
      is_flagged_for_dispute: false,
      last_activity: '1 hour ago',
      messages: [
        { sender: 'employer', text: 'Do you have your insulated screwdriver set and multimeter?', time: '08:30 AM' },
        { sender: 'worker', text: 'Yes, full 1000V certified tool kit ready.', time: '08:32 AM' }
      ]
    },
    {
      id: 'cms_003',
      gig_id: 'gig_under_02',
      employer_name: 'Shanti Heights Society',
      worker_name: 'Ganesh Kale',
      virtual_proxy_number: '+91 22 6900 3341',
      worker_masked_phone: '+91 91XXX-WB411',
      employer_masked_phone: '+91 98XXX-WB809',
      total_calls: 3,
      total_messages: 8,
      is_flagged_for_dispute: true,
      dispute_reason: 'Employer requested extra terrace area beyond agreed ground parking scope without tip.',
      last_activity: '35 minutes ago',
      messages: [
        { sender: 'employer', text: 'Can you also pressure wash the 7th floor terrace?', time: '10:15 AM' },
        { sender: 'worker', text: 'Sir, our gig scope was only ground parking for 4 hours. Terrace needs +₹100 tip tier.', time: '10:18 AM' },
        { sender: 'employer', text: 'I will report this to support if you do not do it.', time: '10:20 AM' },
        { sender: 'system', text: 'FLAGGED: Conversation automatically marked for WorkBridge Operations Staff Review.', time: '10:21 AM' }
      ]
    }
  ],

  // Platform Telemetry & Market Intelligence
  platform_telemetry: {
    active_workers_count: 184,
    registered_employers_count: 42,
    active_shifts_count: 8,
    escrow_value_held: 28450.00,
    platform_take_rate: 0.125, // 12.5%
    total_platform_revenue: 62400.00,
    kyc_pending_count: 3,
    avg_shift_completion_rate: 98.6,
    avg_geo_proximity_km: 1.8,
    demand_trends: [
      { role: 'Warehouse Pallet Sorters', demand_index: 94, hourly_avg: 240, active_openings: 18 },
      { role: 'Cafe Baristas', demand_index: 88, hourly_avg: 260, active_openings: 14 },
      { role: 'Event Load-In Helpers', demand_index: 82, hourly_avg: 190, active_openings: 12 },
      { role: 'Industrial Electricians', demand_index: 79, hourly_avg: 340, active_openings: 9 },
      { role: 'Retail Shelf Restockers', demand_index: 76, hourly_avg: 210, active_openings: 11 },
      { role: 'Store Cashiers & POS', demand_index: 71, hourly_avg: 280, active_openings: 8 }
    ]
  }
};

