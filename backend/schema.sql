-- WorkBridge MySQL Database Schema (Phases 1–3)

CREATE DATABASE IF NOT EXISTS workbridge
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE workbridge;

-- Phase 2: Authentication and User Management (6 core tables)

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(191) NOT NULL UNIQUE,
  phone VARCHAR(30) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('worker', 'employer', 'admin') NOT NULL,
  status ENUM('pending', 'active', 'suspended') NOT NULL DEFAULT 'pending',
  is_verified TINYINT(1) NOT NULL DEFAULT 0,
  terms_accepted_at DATETIME NULL,
  last_seen_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS workers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  primary_skill VARCHAR(120) NULL,
  city VARCHAR(100) NULL,
  kyc_status ENUM('not_submitted', 'pending', 'approved', 'rejected') NOT NULL DEFAULT 'not_submitted',
  aadhaar_hash CHAR(64) NULL,
  aadhaar_last4 VARCHAR(4) NULL,
  ai_kyc_confidence TINYINT NULL,
  ai_kyc_notes VARCHAR(255) NULL,
  ocr_matched_fields VARCHAR(120) NULL,
  availability_status ENUM('available', 'busy', 'offline') NOT NULL DEFAULT 'available',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_workers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  company_name VARCHAR(180) NOT NULL,
  contact_name VARCHAR(150) NOT NULL,
  city VARCHAR(100) NULL,
  verification_status ENUM('unverified', 'pending', 'verified', 'rejected') NOT NULL DEFAULT 'unverified',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_employers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  admin_level ENUM('super_admin', 'operations') NOT NULL DEFAULT 'operations',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_admins_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS otp_verifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  phone VARCHAR(30) NULL,
  purpose ENUM('register', 'login', 'reset_password') NOT NULL,
  otp_code_hash VARCHAR(255) NOT NULL,
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME NULL,
  attempts INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_otp_user_purpose (user_id, purpose, expires_at),
  INDEX idx_otp_phone (phone, created_at),
  CONSTRAINT fk_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  session_token_hash CHAR(64) NOT NULL UNIQUE,
  role ENUM('worker', 'employer', 'admin') NOT NULL,
  ip_address VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sessions_user (user_id, expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Phase 3: Worker Application (6 core tables)

CREATE TABLE IF NOT EXISTS worker_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL UNIQUE,
  bio TEXT NULL,
  date_of_birth DATE NULL,
  gender ENUM('male', 'female', 'other', 'prefer_not_to_say') NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  pincode VARCHAR(20) NULL,
  profile_photo_path VARCHAR(255) NULL,
  resume_path VARCHAR(255) NULL,
  hourly_rate_min DECIMAL(10, 2) NULL,
  daily_rate_min DECIMAL(10, 2) NULL,
  user_mode ENUM('worker', 'student', 'freelancer') NOT NULL DEFAULT 'worker',
  preferred_work_mode ENUM('physical', 'online', 'both') NOT NULL DEFAULT 'both',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_wp_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL,
  document_type ENUM('gov_id', 'resume', 'certificate') NOT NULL,
  document_name VARCHAR(150) NOT NULL,
  document_number_masked VARCHAR(60) NULL,
  file_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NULL,
  file_size INT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wd_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_skills (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL,
  skill_name VARCHAR(120) NOT NULL,
  proficiency_level ENUM('beginner', 'intermediate', 'expert') NOT NULL DEFAULT 'intermediate',
  years_experience DECIMAL(4, 1) NOT NULL DEFAULT 0.0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ws_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_education (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL,
  institution VARCHAR(180) NOT NULL,
  qualification VARCHAR(150) NOT NULL,
  field_of_study VARCHAR(150) NULL,
  start_year SMALLINT NULL,
  end_year SMALLINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_we_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_availability (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL UNIQUE,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  preferred_shift ENUM('morning', 'afternoon', 'night', 'flexible') NOT NULL DEFAULT 'flexible',
  days_available VARCHAR(120) NOT NULL DEFAULT 'Mon,Tue,Wed,Thu,Fri,Sat',
  notes VARCHAR(255) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_wa_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_experience (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL,
  job_title VARCHAR(150) NOT NULL,
  company_name VARCHAR(180) NOT NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  is_current TINYINT(1) NOT NULL DEFAULT 0,
  description TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wx_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Phase 4: Employer Application (6 core tables)

CREATE TABLE IF NOT EXISTS employer_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employer_id INT NOT NULL UNIQUE,
  company_name VARCHAR(180) NOT NULL,
  business_type VARCHAR(120) NULL,
  registration_number VARCHAR(100) NULL,
  tax_id VARCHAR(100) NULL,
  description TEXT NULL,
  logo_path VARCHAR(255) NULL,
  website VARCHAR(255) NULL,
  address_line VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state VARCHAR(100) NULL,
  pincode VARCHAR(20) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ep_employer FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employer_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employer_id INT NOT NULL,
  document_type ENUM('business_registration', 'tax_certificate', 'address_proof', 'authorization_letter') NOT NULL,
  document_name VARCHAR(150) NOT NULL,
  document_number_masked VARCHAR(60) NULL,
  file_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NULL,
  file_size INT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ed_employer FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS employer_verification (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employer_id INT NOT NULL UNIQUE,
  status ENUM('unverified', 'pending', 'verified', 'rejected') NOT NULL DEFAULT 'unverified',
  submitted_at DATETIME NULL,
  verified_by INT NULL,
  verified_at DATETIME NULL,
  notes VARCHAR(255) NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ev_employer FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS gig_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  core_category ENUM('unskilled', 'semi_skilled', 'skilled', 'online_freelancing') NOT NULL DEFAULT 'semi_skilled',
  icon_key VARCHAR(40) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS gigs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employer_id INT NOT NULL,
  category_id INT NULL,
  core_category ENUM('unskilled', 'semi_skilled', 'skilled', 'online_freelancing') NOT NULL DEFAULT 'semi_skilled',
  work_mode ENUM('physical', 'online') NOT NULL DEFAULT 'physical',
  duration_tag ENUM('hourly', 'daily', 'weekly', 'monthly') NOT NULL DEFAULT 'daily',
  engagement_type ENUM('part_time', 'full_time') NOT NULL DEFAULT 'part_time',
  is_instant TINYINT(1) NOT NULL DEFAULT 0,
  urgency_minutes INT NULL,
  is_replacement TINYINT(1) NOT NULL DEFAULT 0,
  title VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  location_city VARCHAR(100) NOT NULL,
  location_area VARCHAR(120) NULL,
  address VARCHAR(255) NULL,
  base_wage DECIMAL(10, 2) NOT NULL,
  wage_type ENUM('hourly', 'daily', 'weekly', 'monthly', 'fixed') NOT NULL DEFAULT 'daily',
  shift_date DATE NULL,
  start_time TIME NULL,
  end_time TIME NULL,
  shift_duration_hours DECIMAL(5, 2) NOT NULL DEFAULT 4.00,
  workers_needed INT NOT NULL DEFAULT 1,
  status ENUM('pending_review', 'open', 'in_progress', 'completed', 'closed', 'rejected') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_gigs_search (status, location_city, category_id),
  CONSTRAINT fk_gigs_employer FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_gigs_category FOREIGN KEY (category_id) REFERENCES gig_categories(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS gig_requirements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  required_skill VARCHAR(120) NOT NULL,
  min_experience_years DECIMAL(4, 1) NOT NULL DEFAULT 0.0,
  notes VARCHAR(255) NULL,
  CONSTRAINT fk_gr_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE
);

-- Phase 5: KYC Verification System (3 core tables)

CREATE TABLE IF NOT EXISTS kyc_submissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  subject_type ENUM('worker', 'employer') NOT NULL,
  status ENUM('pending', 'under_review', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  rejection_reason VARCHAR(255) NULL,
  ai_confidence TINYINT NULL,
  ocr_summary VARCHAR(255) NULL,
  fraud_flag TINYINT(1) NOT NULL DEFAULT 0,
  fraud_reason VARCHAR(255) NULL,
  resubmission_count INT NOT NULL DEFAULT 0,
  submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by INT NULL,
  reviewed_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_kyc_sub_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_kyc_sub_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS kyc_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  user_id INT NOT NULL,
  document_type VARCHAR(80) NOT NULL,
  document_name VARCHAR(150) NOT NULL,
  document_number_masked VARCHAR(60) NULL,
  file_path VARCHAR(255) NOT NULL,
  status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  rejection_reason VARCHAR(255) NULL,
  reviewed_by INT NULL,
  reviewed_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_kyc_doc_sub FOREIGN KEY (submission_id) REFERENCES kyc_submissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_kyc_doc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS kyc_verification_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  submission_id INT NOT NULL,
  actor_user_id INT NOT NULL,
  action ENUM('submitted', 'resubmitted', 'approved', 'rejected') NOT NULL,
  reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_kyc_log_sub FOREIGN KEY (submission_id) REFERENCES kyc_submissions(id) ON DELETE CASCADE,
  CONSTRAINT fk_kyc_log_actor FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Phase 6: Gig Search and Job Matching (3 new tables + gig_categories)

CREATE TABLE IF NOT EXISTS gig_applications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  worker_id INT NOT NULL,
  cover_note VARCHAR(500) NULL,
  expected_wage DECIMAL(10, 2) NULL,
  status ENUM('applied', 'shortlisted', 'negotiating', 'accepted', 'rejected', 'withdrawn') NOT NULL DEFAULT 'applied',
  decision_note VARCHAR(255) NULL,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_gig_app (gig_id, worker_id),
  CONSTRAINT fk_ga_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_ga_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_matches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  worker_id INT NOT NULL,
  match_score DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
  matched_skills_json TEXT NULL,
  availability_match TINYINT(1) NOT NULL DEFAULT 1,
  computed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_worker_match (gig_id, worker_id),
  CONSTRAINT fk_wm_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_wm_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS gig_shortlists (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  employer_id INT NOT NULL,
  worker_id INT NOT NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_shortlist (gig_id, worker_id),
  CONSTRAINT fk_gs_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_gs_employer FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_gs_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Phase 7: Wage Negotiation System (4 core tables)

CREATE TABLE IF NOT EXISTS negotiations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  application_id INT NULL,
  employer_id INT NOT NULL,
  worker_id INT NOT NULL,
  base_wage DECIMAL(10, 2) NOT NULL,
  current_offer DECIMAL(10, 2) NOT NULL,
  agreed_wage DECIMAL(10, 2) NULL,
  last_actor_role ENUM('employer', 'worker') NOT NULL,
  status ENUM('open', 'countered', 'accepted', 'rejected', 'expired') NOT NULL DEFAULT 'open',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_neg_gig_worker (gig_id, worker_id),
  CONSTRAINT fk_neg_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_neg_app FOREIGN KEY (application_id) REFERENCES gig_applications(id) ON DELETE SET NULL,
  CONSTRAINT fk_neg_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_neg_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS wage_offers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  negotiation_id INT NOT NULL,
  offered_by_role ENUM('employer', 'worker') NOT NULL,
  offered_by_user_id INT NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  offer_type ENUM('base', 'request', 'counteroffer', 'revised', 'final') NOT NULL,
  status ENUM('pending', 'accepted', 'rejected', 'superseded') NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wo_neg FOREIGN KEY (negotiation_id) REFERENCES negotiations(id) ON DELETE CASCADE,
  CONSTRAINT fk_wo_user FOREIGN KEY (offered_by_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS negotiation_messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  negotiation_id INT NOT NULL,
  sender_user_id INT NOT NULL,
  sender_role ENUM('employer', 'worker') NOT NULL,
  message_text VARCHAR(500) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_nm_neg FOREIGN KEY (negotiation_id) REFERENCES negotiations(id) ON DELETE CASCADE,
  CONSTRAINT fk_nm_user FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS gig_agreements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  negotiation_id INT NOT NULL UNIQUE,
  gig_id INT NOT NULL,
  employer_id INT NOT NULL,
  worker_id INT NOT NULL,
  final_wage DECIMAL(10, 2) NOT NULL,
  wage_type ENUM('hourly', 'daily', 'fixed') NOT NULL DEFAULT 'daily',
  status ENUM('active', 'completed', 'cancelled') NOT NULL DEFAULT 'active',
  agreed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_agree_gig_worker (gig_id, worker_id),
  CONSTRAINT fk_ag_neg FOREIGN KEY (negotiation_id) REFERENCES negotiations(id) ON DELETE CASCADE,
  CONSTRAINT fk_ag_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_ag_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_ag_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- Phase 8: Real-Time Chatting System (7 core tables)

CREATE TABLE IF NOT EXISTS conversations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NULL,
  created_by_user_id INT NOT NULL,
  last_message_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_conv_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE SET NULL,
  CONSTRAINT fk_conv_creator FOREIGN KEY (created_by_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS conversation_members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT NOT NULL,
  user_id INT NOT NULL,
  role ENUM('worker', 'employer') NOT NULL,
  last_read_message_id INT NOT NULL DEFAULT 0,
  joined_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_conv_member (conversation_id, user_id),
  CONSTRAINT fk_cm_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_cm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  conversation_id INT NOT NULL,
  sender_user_id INT NOT NULL,
  body TEXT NULL,
  message_type ENUM('text', 'attachment', 'system') NOT NULL DEFAULT 'text',
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_msg_conv (conversation_id, id),
  CONSTRAINT fk_msg_conv FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_msg_sender FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS message_attachments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  message_id INT NOT NULL,
  file_name VARCHAR(180) NOT NULL,
  file_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NULL,
  file_size INT NULL,
  CONSTRAINT fk_ma_msg FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS message_status (
  id INT AUTO_INCREMENT PRIMARY KEY,
  message_id INT NOT NULL,
  recipient_user_id INT NOT NULL,
  status ENUM('sent', 'delivered', 'read') NOT NULL DEFAULT 'sent',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_msg_status (message_id, recipient_user_id),
  CONSTRAINT fk_ms_msg FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_ms_recipient FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS blocked_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  blocker_user_id INT NOT NULL,
  blocked_user_id INT NOT NULL,
  reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_blocked (blocker_user_id, blocked_user_id),
  CONSTRAINT fk_bu_blocker FOREIGN KEY (blocker_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_bu_blocked FOREIGN KEY (blocked_user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS message_reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  message_id INT NOT NULL,
  reported_by_user_id INT NOT NULL,
  reported_user_id INT NOT NULL,
  reason VARCHAR(255) NOT NULL,
  status ENUM('open', 'reviewed', 'action_taken', 'dismissed') NOT NULL DEFAULT 'open',
  admin_notes VARCHAR(255) NULL,
  resolved_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resolved_at DATETIME NULL,
  CONSTRAINT fk_mr_msg FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_mr_reporter FOREIGN KEY (reported_by_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_mr_reported FOREIGN KEY (reported_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_mr_resolver FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL
);

-- Phase 9: Payment and Escrow Management (5 core tables)

CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  agreement_id INT NULL,
  gig_id INT NOT NULL,
  employer_id INT NOT NULL,
  worker_id INT NOT NULL,
  gross_amount DECIMAL(10, 2) NOT NULL,
  commission_rate DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
  commission_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  net_worker_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  payment_reference VARCHAR(64) NOT NULL UNIQUE,
  gateway ENUM('workbridge_escrow', 'razorpay') NOT NULL DEFAULT 'workbridge_escrow',
  razorpay_order_id VARCHAR(100) NULL,
  razorpay_payment_id VARCHAR(100) NULL,
  razorpay_signature VARCHAR(191) NULL,
  escrow_qr_ready TINYINT(1) NOT NULL DEFAULT 0,
  auto_release_on_punchout TINYINT(1) NOT NULL DEFAULT 0,
  shift_verified TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('initiated', 'locked', 'release_pending', 'released', 'refunded', 'disputed', 'failed') NOT NULL DEFAULT 'initiated',
  initiated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_pay_agree FOREIGN KEY (agreement_id) REFERENCES gig_agreements(id) ON DELETE SET NULL,
  CONSTRAINT fk_pay_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_pay_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_pay_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS escrow_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payment_id INT NOT NULL,
  action ENUM('initiate', 'lock', 'verify_shift', 'release', 'refund') NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  status VARCHAR(40) NOT NULL,
  provider_ref VARCHAR(80) NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_et_pay FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS commissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payment_id INT NOT NULL UNIQUE,
  rate_percent DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
  commission_amount DECIMAL(10, 2) NOT NULL,
  net_worker_amount DECIMAL(10, 2) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comm_pay FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_payouts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL,
  payment_id INT NOT NULL UNIQUE,
  gross_amount DECIMAL(10, 2) NOT NULL,
  commission_amount DECIMAL(10, 2) NOT NULL,
  net_amount DECIMAL(10, 2) NOT NULL,
  status ENUM('pending', 'eligible', 'processing', 'paid', 'held') NOT NULL DEFAULT 'pending',
  released_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wpo_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
  CONSTRAINT fk_wpo_pay FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS transaction_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  payment_id INT NOT NULL,
  entry_type ENUM('escrow_initiate', 'escrow_lock', 'escrow_release', 'commission_deduction', 'worker_payout', 'refund') NOT NULL,
  direction ENUM('debit', 'credit') NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_th_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_th_pay FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE CASCADE
);

-- ==========================================
-- Phase 10: Dynamic QR Attendance System
-- ==========================================

CREATE TABLE IF NOT EXISTS qr_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  employer_id INT NOT NULL,
  target_worker_id INT NULL,
  payment_id INT NULL,
  escrow_verified TINYINT(1) NOT NULL DEFAULT 0,
  app_scanner_required TINYINT(1) NOT NULL DEFAULT 1,
  action_type ENUM('punch_in', 'punch_out') NOT NULL DEFAULT 'punch_in',
  token_hash CHAR(64) NOT NULL UNIQUE,
  token_code VARCHAR(80) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  used_by_worker_id INT NULL,
  is_revoked TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_qr_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_qr_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_qr_pay FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL,
  CONSTRAINT fk_qr_worker FOREIGN KEY (used_by_worker_id) REFERENCES workers(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  employer_id INT NOT NULL,
  worker_id INT NOT NULL,
  punch_in_token_id INT NULL,
  punch_out_token_id INT NULL,
  punch_in_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  punch_out_at DATETIME NULL,
  status ENUM('checked_in', 'checked_out', 'verified', 'disputed') NOT NULL DEFAULT 'checked_in',
  shift_notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_att_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_pin_tok FOREIGN KEY (punch_in_token_id) REFERENCES qr_tokens(id) ON DELETE SET NULL,
  CONSTRAINT fk_att_pout_tok FOREIGN KEY (punch_out_token_id) REFERENCES qr_tokens(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS attendance_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  attendance_id INT NULL,
  qr_token_id INT NULL,
  gig_id INT NULL,
  worker_id INT NULL,
  event_type ENUM('punch_in', 'punch_out', 'invalid_attempt', 'token_generated', 'token_revoked') NOT NULL,
  details VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_al_att FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE CASCADE,
  CONSTRAINT fk_al_tok FOREIGN KEY (qr_token_id) REFERENCES qr_tokens(id) ON DELETE SET NULL,
  CONSTRAINT fk_al_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_al_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS shift_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  attendance_id INT NOT NULL UNIQUE,
  gig_id INT NOT NULL,
  employer_id INT NOT NULL,
  worker_id INT NOT NULL,
  scheduled_date DATE NULL,
  scheduled_start VARCHAR(20) NULL,
  scheduled_end VARCHAR(20) NULL,
  actual_minutes INT NOT NULL DEFAULT 0,
  shift_status ENUM('in_progress', 'completed', 'verified') NOT NULL DEFAULT 'in_progress',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sr_att FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE CASCADE,
  CONSTRAINT fk_sr_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_sr_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_sr_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

-- ==========================================
-- Phase 11: Shift Monitoring and Worker Payout
-- ==========================================

CREATE TABLE IF NOT EXISTS shifts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  employer_id INT NOT NULL,
  worker_id INT NOT NULL,
  attendance_id INT NULL UNIQUE,
  scheduled_hours DECIMAL(5, 2) NOT NULL DEFAULT 8.00,
  standard_hours DECIMAL(5, 2) NOT NULL DEFAULT 8.00,
  overtime_multiplier DECIMAL(4, 2) NOT NULL DEFAULT 1.50,
  punch_in_at DATETIME NULL,
  punch_out_at DATETIME NULL,
  planned_end_at DATETIME NULL,
  total_minutes INT NOT NULL DEFAULT 0,
  total_hours DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  overtime_hours DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  status ENUM('scheduled', 'active', 'completed', 'confirmed', 'disputed') NOT NULL DEFAULT 'active',
  employer_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  confirmed_at DATETIME NULL,
  confirmation_notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sh_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_sh_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_sh_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
  CONSTRAINT fk_sh_att FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS shift_attendance (
  id INT AUTO_INCREMENT PRIMARY KEY,
  shift_id INT NOT NULL UNIQUE,
  attendance_id INT NULL,
  punch_in_time DATETIME NOT NULL,
  punch_out_time DATETIME NULL,
  worked_minutes INT NOT NULL DEFAULT 0,
  regular_hours DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  overtime_hours DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  attendance_state ENUM('on_shift', 'clocked_out', 'employer_verified') NOT NULL DEFAULT 'on_shift',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sa_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
  CONSTRAINT fk_sa_att FOREIGN KEY (attendance_id) REFERENCES attendance(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS shift_payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  shift_id INT NOT NULL UNIQUE,
  payment_id INT NULL,
  gig_id INT NOT NULL,
  employer_id INT NOT NULL,
  worker_id INT NOT NULL,
  agreed_base_wage DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  wage_type ENUM('hourly', 'daily', 'fixed') NOT NULL DEFAULT 'daily',
  regular_pay DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  overtime_hours DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
  overtime_pay DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  gross_wage DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  commission_rate DECIMAL(5, 2) NOT NULL DEFAULT 10.00,
  commission_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  net_payout DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  release_eligible TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('pending_shift', 'pending_confirmation', 'eligible', 'released') NOT NULL DEFAULT 'pending_shift',
  calculated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_sp_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
  CONSTRAINT fk_sp_pay FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL,
  CONSTRAINT fk_sp_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_sp_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE,
  CONSTRAINT fk_sp_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payout_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  shift_payment_id INT NOT NULL UNIQUE,
  shift_id INT NOT NULL,
  worker_id INT NOT NULL,
  employer_id INT NOT NULL,
  payout_reference VARCHAR(64) NOT NULL UNIQUE,
  gross_amount DECIMAL(10, 2) NOT NULL,
  overtime_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  commission_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  net_amount DECIMAL(10, 2) NOT NULL,
  status ENUM('eligible', 'processing', 'paid', 'failed') NOT NULL DEFAULT 'paid',
  paid_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_pr_sp FOREIGN KEY (shift_payment_id) REFERENCES shift_payments(id) ON DELETE CASCADE,
  CONSTRAINT fk_pr_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE CASCADE,
  CONSTRAINT fk_pr_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
  CONSTRAINT fk_pr_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE
);

-- ==========================================
-- Phase 12: Operations Admin Dashboard Tables
-- ==========================================

CREATE TABLE IF NOT EXISTS admin_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(80) NOT NULL UNIQUE,
  setting_value VARCHAR(255) NOT NULL,
  description VARCHAR(255) NULL,
  updated_by_admin_id INT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_admset_admin FOREIGN KEY (updated_by_admin_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  admin_user_id INT NULL,
  actor_role VARCHAR(24) NOT NULL DEFAULT 'admin',
  action_type VARCHAR(80) NOT NULL,
  target_type VARCHAR(48) NOT NULL,
  target_id INT NULL,
  details VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_admin FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS disputes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  raised_by_user_id INT NOT NULL,
  against_user_id INT NULL,
  gig_id INT NULL,
  shift_id INT NULL,
  payment_id INT NULL,
  category ENUM('wage_dispute', 'attendance_dispute', 'safety_conduct', 'payment_hold', 'other') NOT NULL DEFAULT 'wage_dispute',
  subject VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('open', 'investigating', 'resolved', 'dismissed') NOT NULL DEFAULT 'open',
  resolution_notes TEXT NULL,
  resolved_by_admin_id INT NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_disp_raised FOREIGN KEY (raised_by_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_disp_against FOREIGN KEY (against_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_disp_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE SET NULL,
  CONSTRAINT fk_disp_shift FOREIGN KEY (shift_id) REFERENCES shifts(id) ON DELETE SET NULL,
  CONSTRAINT fk_disp_pay FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL,
  CONSTRAINT fk_disp_admin FOREIGN KEY (resolved_by_admin_id) REFERENCES users(id) ON DELETE SET NULL
);

-- ==========================================
-- Phase 15–18: Skill Videos, Work Vlogs & Worker Wallets / Payout Methods
-- ==========================================

CREATE TABLE IF NOT EXISTS worker_skill_videos (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NULL,
  spoken_transcript TEXT NULL,
  video_path VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NULL,
  file_size INT NULL,
  duration_seconds INT NOT NULL DEFAULT 45,
  core_category ENUM('unskilled', 'semi_skilled', 'skilled', 'online_freelancing') NOT NULL DEFAULT 'semi_skilled',
  extracted_keywords_json TEXT NULL,
  assigned_skills_json TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wsv_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS work_vlogs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  author_role ENUM('worker', 'employer', 'admin') NOT NULL DEFAULT 'worker',
  worker_id INT NULL,
  employer_id INT NULL,
  gig_id INT NULL,
  post_type ENUM('vlog', 'experience', 'status', 'milestone') NOT NULL DEFAULT 'experience',
  title VARCHAR(180) NOT NULL,
  content TEXT NOT NULL,
  media_path VARCHAR(255) NULL,
  media_type ENUM('none', 'image', 'video') NOT NULL DEFAULT 'none',
  skill_tag VARCHAR(100) NULL,
  city VARCHAR(100) NULL,
  likes_count INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wv_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_wv_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE SET NULL,
  CONSTRAINT fk_wv_emp FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE SET NULL,
  CONSTRAINT fk_wv_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS work_vlog_likes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vlog_id INT NOT NULL,
  user_id INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vlog_like (vlog_id, user_id),
  CONSTRAINT fk_wvl_vlog FOREIGN KEY (vlog_id) REFERENCES work_vlogs(id) ON DELETE CASCADE,
  CONSTRAINT fk_wvl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_payout_methods (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL UNIQUE,
  method_type ENUM('upi', 'bank_account') NOT NULL DEFAULT 'upi',
  upi_id VARCHAR(120) NULL,
  account_holder_name VARCHAR(150) NULL,
  bank_name VARCHAR(120) NULL,
  account_number_masked VARCHAR(60) NULL,
  ifsc_code VARCHAR(20) NULL,
  payout_status ENUM('not_configured', 'ready', 'verified') NOT NULL DEFAULT 'not_configured',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_wpm_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS worker_wallets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL UNIQUE,
  available_balance DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_earned DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_withdrawn DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ww_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS wallet_withdrawals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  worker_id INT NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  method_type ENUM('upi', 'bank_account') NOT NULL,
  destination_masked VARCHAR(120) NOT NULL,
  reference_code VARCHAR(64) NOT NULL UNIQUE,
  status ENUM('processing', 'completed', 'failed') NOT NULL DEFAULT 'completed',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_wdw_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  role VARCHAR(20) NOT NULL,
  gig_id INT NULL,
  shift_id INT NULL,
  notif_type VARCHAR(60) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message VARCHAR(500) NOT NULL,
  action_tab VARCHAR(60) NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user_read (user_id, is_read, id),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS work_ratings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  gig_id INT NOT NULL,
  attendance_id INT NULL,
  rater_user_id INT NOT NULL,
  rater_role ENUM('worker', 'employer') NOT NULL,
  target_user_id INT NOT NULL,
  target_role ENUM('worker', 'employer') NOT NULL,
  worker_id INT NOT NULL,
  employer_id INT NOT NULL,
  star_rating TINYINT NOT NULL,
  return_rating TINYINT NOT NULL DEFAULT 5,
  would_return TINYINT(1) NOT NULL DEFAULT 1,
  review_text VARCHAR(400) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_work_rating_pair (gig_id, rater_user_id, target_user_id),
  CONSTRAINT fk_wr_gig FOREIGN KEY (gig_id) REFERENCES gigs(id) ON DELETE CASCADE,
  CONSTRAINT fk_wr_rater FOREIGN KEY (rater_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_wr_target FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_wr_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE,
  CONSTRAINT fk_wr_employer FOREIGN KEY (employer_id) REFERENCES employers(id) ON DELETE CASCADE
);

-- Seed default platform admin settings
INSERT IGNORE INTO admin_settings (setting_key, setting_value, description) VALUES
('commission_rate_percent', '10', 'Platform commission percentage deducted from worker payouts'),
('overtime_multiplier', '1.5', 'Default overtime wage multiplier beyond standard shift hours'),
('qr_token_ttl_minutes', '15', 'Default expiry duration in minutes for dynamic attendance QR tokens'),
('platform_support_email', 'support@workbridge.local', 'Primary Operations Admin support email address');

-- Seed default gig categories across all 4 Core Categories (Phases 4 & 16)
INSERT IGNORE INTO gig_categories (id, name, slug, description, core_category, icon_key) VALUES
(1, 'Delivery & Logistics', 'delivery-logistics', 'Last-mile delivery, bike rider, courier, and transport shifts', 'semi_skilled', 'bike'),
(2, 'Warehouse & Packaging', 'warehouse-packaging', 'Sorting, packing, loading, and inventory helpers', 'unskilled', 'box'),
(3, 'Electrical & Plumbing', 'electrical-plumbing', 'Certified maintenance, wiring, and plumbing gigs', 'skilled', 'wrench'),
(4, 'Retail & Sales', 'retail-sales', 'In-store promoters, cashiers, and floor assistants', 'semi_skilled', 'store'),
(5, 'Events & Hospitality', 'events-hospitality', 'Catering staff, event setup, ushers, and stewards', 'semi_skilled', 'sparkles'),
(6, 'Construction & Maintenance', 'construction-maintenance', 'Site helpers, painting, carpentry, and repairs', 'skilled', 'hammer'),
(7, 'Cleaning & Facility', 'cleaning-facility', 'Housekeeping, sanitization, and facility upkeep', 'unskilled', 'broom'),
(8, 'Office & Data Entry', 'office-data-entry', 'Remote admin support, spreadsheets, and data tasks', 'online_freelancing', 'laptop'),
(9, 'Pet Care & Errands', 'pet-care-errands', 'Dog walking, local errands, and household helper tasks', 'unskilled', 'paw'),
(10, 'Beauty, Makeup & Salon', 'beauty-makeup-salon', 'Makeup artists, bridal styling, mehendi, and grooming', 'semi_skilled', 'palette'),
(11, 'Cafe & Kitchen Support', 'cafe-kitchen-support', 'Kitchen helpers, home cooks, baristas, and stall assistants', 'semi_skilled', 'coffee'),
(12, 'Online & Freelancing', 'online-freelancing', 'Design, Canva, video editing, tutoring, and remote digital work', 'online_freelancing', 'globe');

-- Default Operations Admin seed (Email: admin@workbridge.local | Password: Admin@123)
INSERT IGNORE INTO users (id, email, phone, password_hash, role, status, is_verified)
VALUES (1, 'admin@workbridge.local', '+91 9000000000', '$2a$10$o2fYezJ3/rp/R2NbGsG.V.tHQ7JX8xPd7M4o96fdzYbVvO3vd5Ps.', 'admin', 'active', 1);

INSERT IGNORE INTO admins (user_id, full_name, admin_level)
VALUES (1, 'WorkBridge Operations Admin', 'super_admin');
