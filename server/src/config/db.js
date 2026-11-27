import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DB_FILE = path.join(__dirname, '../../data/workbridge_db.json');

// Initial seed data for fresh start
const initialSeedData = {
  users: [
    {
      id: 'usr_emp_001',
      full_name: 'Sunny Chawla',
      name: 'Sunny Chawla',
      phone: '9811223344',
      phone_masked: '+91 98XXX-WB001',
      email: 'sunny@sunnyscafe.in',
      password_hash: 'workbridge123',
      address: 'Shop 14, Commercial Complex, Sector Alpha-1, Greater Noida',
      pincode: '201310',
      kyc_verified: true,
      role_flags: 'employer',
      role: 'employer',
      rating: 4.9,
      total_gigs_completed: 18,
      created_at: new Date(Date.now() - 7 * 86400000).toISOString()
    },
    {
      id: 'usr_emp_002',
      full_name: 'Amit Agarwal',
      name: 'Amit Agarwal',
      phone: '9822334455',
      phone_masked: '+91 98XXX-WB002',
      email: 'amit@quickkart.in',
      password_hash: 'workbridge123',
      address: 'Plot 8, Jagat Farm Market, Greater Noida',
      pincode: '201306',
      kyc_verified: true,
      role_flags: 'employer',
      role: 'employer',
      rating: 4.8,
      total_gigs_completed: 24,
      created_at: new Date(Date.now() - 5 * 86400000).toISOString()
    },
    {
      id: 'usr_wrk_001',
      full_name: 'Ramesh Patil',
      name: 'Ramesh Patil',
      phone: '9833445566',
      phone_masked: '+91 98XXX-WB101',
      email: 'ramesh.patil@gmail.com',
      password_hash: 'workbridge123',
      address: 'Pocket 3, Sector Beta-1, Greater Noida',
      pincode: '201308',
      kyc_verified: true,
      role_flags: 'worker',
      role: 'worker',
      rating: 4.95,
      total_gigs_completed: 32,
      created_at: new Date(Date.now() - 12 * 86400000).toISOString()
    },
    {
      id: 'usr_wrk_002',
      full_name: 'Sunita Sharma',
      name: 'Sunita Sharma',
      phone: '9844556677',
      phone_masked: '+91 98XXX-WB102',
      email: 'sunita.sharma@yahoo.com',
      password_hash: 'workbridge123',
      address: 'House 42, Sector Gamma-2, Greater Noida',
      pincode: '201310',
      kyc_verified: true,
      role_flags: 'worker',
      role: 'worker',
      rating: 4.85,
      total_gigs_completed: 19,
      created_at: new Date(Date.now() - 9 * 86400000).toISOString()
    }
  ],
  worker_profiles: [
    {
      worker_id: 'wrk_prf_001',
      id: 'wrk_prf_001',
      user_id: 'usr_wrk_001',
      domains: ['Cafe Barista', 'Packaging Staff'],
      skills: ['Cafe Barista', 'Packaging Staff'],
      experience_bio: 'Experienced in coffee espresso prep, counter billing, and clean hygienic service with punctual attendance.',
      bio: 'Experienced in coffee espresso prep, counter billing, and clean hygienic service with punctual attendance.',
      resume_url: 'Ramesh_Barista_Resume.pdf',
      video_url: 'Ramesh_Pitch_60s.mp4',
      total_earnings: 14850.00,
      hourly_rate: 120.00,
      avg_rating: 4.95,
      verification_score: 98,
      availability_status: 'AVAILABLE',
      is_available: true,
      kyc_status: 'verified',
      ocr_data: {
        document_type: 'Aadhaar Card',
        id_number: '894210834921',
        full_name: 'Ramesh Patil',
        match_confidence: 99.2,
        tamper_risk: 'LOW'
      },
      created_at: new Date(Date.now() - 12 * 86400000).toISOString()
    },
    {
      worker_id: 'wrk_prf_002',
      id: 'wrk_prf_002',
      user_id: 'usr_wrk_002',
      domains: ['Store Cashier & POS', 'Packaging Staff'],
      skills: ['Store Cashier & POS', 'Packaging Staff'],
      experience_bio: 'Retail billing assistant with barcode scanning, stock restocking, and courteous customer support.',
      bio: 'Retail billing assistant with barcode scanning, stock restocking, and courteous customer support.',
      resume_url: 'Sunita_Resume.pdf',
      video_url: 'Sunita_Intro.mp4',
      total_earnings: 9600.00,
      hourly_rate: 110.00,
      avg_rating: 4.85,
      verification_score: 96,
      availability_status: 'ALLOCATED',
      is_available: false,
      kyc_status: 'verified',
      ocr_data: {
        document_type: 'PAN Card',
        id_number: 'ABCDE1234F',
        full_name: 'Sunita Sharma',
        match_confidence: 98.7,
        tamper_risk: 'LOW'
      },
      created_at: new Date(Date.now() - 9 * 86400000).toISOString()
    }
  ],
  employer_profiles: [
    {
      employer_id: 'emp_prf_001',
      id: 'emp_prf_001',
      user_id: 'usr_emp_001',
      business_name: "Sunny's Brew Cafe",
      company_name: "Sunny's Brew Cafe",
      business_address: 'Shop 14, Commercial Complex, Sector Alpha-1, Greater Noida',
      address: 'Shop 14, Commercial Complex, Sector Alpha-1, Greater Noida',
      pincode: '201310',
      total_jobs_posted: 5,
      geo_lat: 28.4744,
      geo_lng: 77.5040,
      is_verified: true,
      created_at: new Date(Date.now() - 7 * 86400000).toISOString()
    },
    {
      employer_id: 'emp_prf_002',
      id: 'emp_prf_002',
      user_id: 'usr_emp_002',
      business_name: 'QuickKart Hub',
      company_name: 'QuickKart Hub',
      business_address: 'Plot 8, Jagat Farm Market, Greater Noida',
      address: 'Plot 8, Jagat Farm Market, Greater Noida',
      pincode: '201306',
      total_jobs_posted: 8,
      geo_lat: 28.4680,
      geo_lng: 77.5110,
      is_verified: true,
      created_at: new Date(Date.now() - 5 * 86400000).toISOString()
    }
  ],
  jobs: [
    {
      job_id: 'job_101',
      id: 'job_101',
      employer_id: 'emp_prf_001',
      title: 'Evening Cafe Barista & Counter Staff',
      domain: 'Cafe Barista',
      category: 'Cafe Barista',
      address: 'Shop 14, Commercial Complex, Sector Alpha-1, Greater Noida',
      location: 'Sector Alpha-1, Greater Noida',
      pincode: '201310',
      pay_amount: 480.00,
      hourly_rate: 120.00,
      estimated_hours: 4.0,
      total_amount: 480.00,
      duration_type: 'hourly',
      duration_label: '4 Hours Shift',
      shop_name: "Sunny's Brew Cafe",
      owner_name: 'Sunny Chawla',
      image_badge: '☕',
      description: 'Specialty evening espresso prep, front billing, and clean hygiene.',
      status: 'OPEN',
      created_at: new Date(Date.now() - 86400000).toISOString()
    },
    {
      job_id: 'job_102',
      id: 'job_102',
      employer_id: 'emp_prf_002',
      title: 'Warehouse Packaging & Dispatch Shift',
      domain: 'Packaging Staff',
      category: 'Packaging Staff',
      address: 'Plot 8, Jagat Farm Market, Greater Noida',
      location: 'Jagat Farm, Greater Noida',
      pincode: '201306',
      pay_amount: 680.00,
      hourly_rate: 85.00,
      estimated_hours: 8.0,
      total_amount: 680.00,
      duration_type: 'daily',
      duration_label: '8 Hours Shift',
      shop_name: 'QuickKart Hub',
      owner_name: 'Amit Agarwal',
      image_badge: '📦',
      description: 'Barcode parcel scanning, carton packing, and dispatch staging.',
      status: 'MATCHED',
      matched_worker_id: 'wrk_prf_002',
      created_at: new Date(Date.now() - 2 * 86400000).toISOString()
    },
    {
      job_id: 'job_103',
      id: 'job_103',
      employer_id: 'emp_prf_001',
      title: 'Retail Store Cashier & POS Assistant',
      domain: 'Store Cashier & POS',
      category: 'Store Cashier & POS',
      address: 'Sector Alpha-1 Commercial Plaza, Greater Noida',
      location: 'Sector Alpha-1, Greater Noida',
      pincode: '201310',
      pay_amount: 550.00,
      hourly_rate: 110.00,
      estimated_hours: 5.0,
      total_amount: 550.00,
      duration_type: 'hourly',
      duration_label: '5 Hours Shift',
      shop_name: "Sunny's Brew Cafe",
      owner_name: 'Sunny Chawla',
      image_badge: '🏪',
      description: 'Evening retail desk cashier and customer billing assistant.',
      status: 'OPEN',
      created_at: new Date(Date.now() - 3600000).toISOString()
    }
  ],
  applications_and_allocations: [
    {
      id: 'alloc_001',
      job_id: 'job_102',
      worker_id: 'wrk_prf_002',
      employer_id: 'emp_prf_002',
      status: 'HIRED/ALLOCATED',
      allocated_at: new Date(Date.now() - 86400000).toISOString(),
      updated_at: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: 'alloc_002',
      job_id: 'job_101',
      worker_id: 'wrk_prf_001',
      employer_id: 'emp_prf_001',
      status: 'APPLIED',
      allocated_at: new Date(Date.now() - 3600000).toISOString(),
      updated_at: new Date(Date.now() - 3600000).toISOString()
    }
  ],
  payments_escrow: [
    {
      id: 'pay_esc_001',
      job_id: 'job_102',
      worker_id: 'wrk_prf_002',
      employer_id: 'emp_prf_002',
      base_pay: 680.00,
      platform_fee: 81.60,
      total_paid: 776.29,
      qr_stage: 1, // 0=LOCKED, 1=PUNCH_IN, 2=RELEASED
      payment_status: 'IN_ESCROW',
      status: 'Held',
      token_hash: '0x9fa41c88c7b822ee40b90e15967dc21f456c7890abcdef1234567890abcdef12',
      amount: 776.29,
      updated_at: new Date(Date.now() - 3600000).toISOString()
    },
    {
      id: 'pay_esc_002',
      job_id: 'job_101',
      worker_id: 'wrk_prf_001',
      employer_id: 'emp_prf_001',
      base_pay: 480.00,
      platform_fee: 57.60,
      total_paid: 547.97,
      qr_stage: 0, // 0=LOCKED
      payment_status: 'LOCKED',
      status: 'Created',
      token_hash: '0x12a41c88c7b822ee40b90e15967dc21f456c7890abcdef1234567890abcdef99',
      amount: 547.97,
      updated_at: new Date(Date.now() - 7200000).toISOString()
    }
  ],
  reviews: [
    {
      id: 'rev_001',
      job_id: 'job_102',
      worker_id: 'wrk_prf_002',
      employer_id: 'emp_prf_002',
      rating: 5,
      comment: 'Sunita arrived on time, was very careful with fragile packages, and stayed until the closing dispatch.',
      created_at: new Date(Date.now() - 86400000).toISOString()
    },
    {
      id: 'rev_002',
      job_id: 'job_101',
      worker_id: 'wrk_prf_001',
      employer_id: 'emp_prf_001',
      rating: 5,
      comment: 'Excellent barista shift handling. Sunny was a supportive employer with instant QR release.',
      created_at: new Date(Date.now() - 3 * 86400000).toISOString()
    }
  ],
  audit_ledger: [
    {
      id: 'ledg_001',
      escrow_token_id: 'pay_esc_001',
      event_type: 'ESCROW_FUNDS_LOCKED',
      previous_state: 'Created',
      new_state: 'Held',
      amount: 776.29,
      initiated_by_user_id: 'usr_emp_002',
      signature: 'sig_ed25519_88a912fc10',
      created_at: new Date(Date.now() - 86400000).toISOString()
    }
  ],
  contact_mask_sessions: [
    {
      id: 'cms_001',
      gig_id: 'job_101',
      employer_id: 'usr_emp_001',
      worker_id: 'usr_wrk_001',
      virtual_proxy_number: '+91 11 6900 8821',
      session_token: 'wb_mask_sess_99a81',
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      is_active: true
    }
  ]
};

// Persistent Database Class
class PersistentDatabase {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        console.log(`[Database] Loaded persistent storage from ${DB_FILE}`);
        // Ensure all required tables exist
        for (const key of Object.keys(initialSeedData)) {
          if (!parsed[key]) parsed[key] = initialSeedData[key];
        }
        return parsed;
      }
    } catch (err) {
      console.warn(`[Database] Could not read file ${DB_FILE}, seeding fresh:`, err.message);
    }

    // Seed initial data
    this.saveData(initialSeedData);
    console.log(`[Database] Seeded new database at ${DB_FILE}`);
    return JSON.parse(JSON.stringify(initialSeedData));
  }

  saveData(data) {
    try {
      const dir = path.dirname(DB_FILE);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
      console.error(`[Database Error] Failed to persist data:`, err.message);
    }
  }

  save() {
    this.saveData(this.data);
  }

  // Getters for all 7 tables
  get users() { return this.data.users; }
  get worker_profiles() { return this.data.worker_profiles; }
  get employer_profiles() { return this.data.employer_profiles; }
  get jobs() { return this.data.jobs; }
  get applications_and_allocations() { return this.data.applications_and_allocations; }
  get payments_escrow() { return this.data.payments_escrow; }
  get reviews() { return this.data.reviews; }
  get audit_ledger() { return this.data.audit_ledger; }
  get contact_mask_sessions() { return this.data.contact_mask_sessions; }

  // Backward compatibility getters
  get gigs() { return this.data.jobs; }
  get escrow_tokens() { return this.data.payments_escrow; }
}

export const db = new PersistentDatabase();
export default db;
