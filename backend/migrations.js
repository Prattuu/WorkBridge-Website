const { pool } = require('./db');

async function columnExists(executor, tableName, columnName) {
  const [rows] = await executor.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [tableName, columnName]
  );
  return rows.length > 0;
}

async function addColumnIfMissing(executor, tableName, columnName, alterSql) {
  const exists = await columnExists(executor, tableName, columnName);
  if (!exists) {
    await executor.query(`ALTER TABLE \`${tableName}\` ADD COLUMN ${alterSql}`);
  }
}

async function ensurePhase14To18Schema(executor = pool) {
  // 1. Extend existing tables safely (non-breaking)
  await addColumnIfMissing(
    executor,
    'worker_profiles',
    'user_mode',
    "user_mode ENUM('worker', 'student', 'freelancer') NOT NULL DEFAULT 'worker'"
  );
  await addColumnIfMissing(
    executor,
    'worker_profiles',
    'preferred_work_mode',
    "preferred_work_mode ENUM('physical', 'online', 'both') NOT NULL DEFAULT 'both'"
  );

  await addColumnIfMissing(
    executor,
    'gig_categories',
    'core_category',
    "core_category ENUM('unskilled', 'semi_skilled', 'skilled', 'online_freelancing') NOT NULL DEFAULT 'semi_skilled'"
  );
  await addColumnIfMissing(
    executor,
    'gig_categories',
    'icon_key',
    'icon_key VARCHAR(40) NULL'
  );

  await addColumnIfMissing(
    executor,
    'gigs',
    'core_category',
    "core_category ENUM('unskilled', 'semi_skilled', 'skilled', 'online_freelancing') NOT NULL DEFAULT 'semi_skilled'"
  );
  await addColumnIfMissing(
    executor,
    'gigs',
    'work_mode',
    "work_mode ENUM('physical', 'online') NOT NULL DEFAULT 'physical'"
  );
  await addColumnIfMissing(
    executor,
    'gigs',
    'duration_tag',
    "duration_tag ENUM('hourly', 'daily', 'weekly', 'monthly') NOT NULL DEFAULT 'daily'"
  );
  await addColumnIfMissing(
    executor,
    'gigs',
    'engagement_type',
    "engagement_type ENUM('part_time', 'full_time') NOT NULL DEFAULT 'part_time'"
  );
  await addColumnIfMissing(
    executor,
    'gigs',
    'is_instant',
    'is_instant TINYINT(1) NOT NULL DEFAULT 0'
  );
  await addColumnIfMissing(
    executor,
    'gigs',
    'urgency_minutes',
    'urgency_minutes INT NULL'
  );
  await addColumnIfMissing(
    executor,
    'gigs',
    'is_replacement',
    'is_replacement TINYINT(1) NOT NULL DEFAULT 0'
  );
  await addColumnIfMissing(
    executor,
    'gigs',
    'shift_duration_hours',
    'shift_duration_hours DECIMAL(5,2) NOT NULL DEFAULT 4.00'
  );

  await addColumnIfMissing(executor, 'workers', 'aadhaar_hash', 'aadhaar_hash CHAR(64) NULL');
  await addColumnIfMissing(executor, 'workers', 'aadhaar_last4', 'aadhaar_last4 VARCHAR(4) NULL');
  await addColumnIfMissing(executor, 'workers', 'ai_kyc_confidence', 'ai_kyc_confidence TINYINT NULL');
  await addColumnIfMissing(executor, 'workers', 'ai_kyc_notes', 'ai_kyc_notes VARCHAR(255) NULL');
  await addColumnIfMissing(executor, 'workers', 'ocr_matched_fields', 'ocr_matched_fields VARCHAR(120) NULL');

  await addColumnIfMissing(executor, 'kyc_submissions', 'ai_confidence', 'ai_confidence TINYINT NULL');
  await addColumnIfMissing(executor, 'kyc_submissions', 'ocr_summary', 'ocr_summary VARCHAR(255) NULL');
  await addColumnIfMissing(executor, 'kyc_submissions', 'fraud_flag', 'fraud_flag TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing(executor, 'kyc_submissions', 'fraud_reason', 'fraud_reason VARCHAR(255) NULL');

  await addColumnIfMissing(executor, 'shifts', 'scheduled_hours', 'scheduled_hours DECIMAL(5,2) NOT NULL DEFAULT 4.00');
  await addColumnIfMissing(executor, 'shifts', 'planned_end_at', 'planned_end_at DATETIME NULL');

  await addColumnIfMissing(executor, 'qr_tokens', 'target_worker_id', 'target_worker_id INT NULL');
  await addColumnIfMissing(
    executor,
    'qr_tokens',
    'app_scanner_required',
    'app_scanner_required TINYINT(1) NOT NULL DEFAULT 1'
  );

  // Expand gigs.wage_type ENUM safely if needed
  await executor.query(
    "ALTER TABLE gigs MODIFY COLUMN wage_type ENUM('hourly', 'daily', 'weekly', 'monthly', 'fixed') NOT NULL DEFAULT 'daily'"
  );

  await addColumnIfMissing(
    executor,
    'payments',
    'gateway',
    "gateway ENUM('workbridge_escrow', 'razorpay') NOT NULL DEFAULT 'workbridge_escrow'"
  );
  await addColumnIfMissing(executor, 'payments', 'razorpay_order_id', 'razorpay_order_id VARCHAR(100) NULL');
  await addColumnIfMissing(executor, 'payments', 'razorpay_payment_id', 'razorpay_payment_id VARCHAR(100) NULL');
  await addColumnIfMissing(executor, 'payments', 'razorpay_signature', 'razorpay_signature VARCHAR(191) NULL');
  await addColumnIfMissing(executor, 'payments', 'escrow_qr_ready', 'escrow_qr_ready TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing(executor, 'payments', 'auto_release_on_punchout', 'auto_release_on_punchout TINYINT(1) NOT NULL DEFAULT 0');

  await addColumnIfMissing(executor, 'qr_tokens', 'payment_id', 'payment_id INT NULL');
  await addColumnIfMissing(executor, 'qr_tokens', 'escrow_verified', 'escrow_verified TINYINT(1) NOT NULL DEFAULT 0');
  await addColumnIfMissing(executor, 'users', 'terms_accepted_at', 'terms_accepted_at DATETIME NULL');
  await addColumnIfMissing(executor, 'otp_verifications', 'phone', 'phone VARCHAR(30) NULL');

  // 2. Create new Phase 15-18 tables
  await executor.query(`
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
    )
  `);

  await executor.query(`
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
    )
  `);

  await executor.query(`
    CREATE TABLE IF NOT EXISTS work_vlog_likes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      vlog_id INT NOT NULL,
      user_id INT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_vlog_like (vlog_id, user_id),
      CONSTRAINT fk_wvl_vlog FOREIGN KEY (vlog_id) REFERENCES work_vlogs(id) ON DELETE CASCADE,
      CONSTRAINT fk_wvl_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);

  await executor.query(`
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
    )
  `);

  await executor.query(`
    CREATE TABLE IF NOT EXISTS worker_wallets (
      id INT AUTO_INCREMENT PRIMARY KEY,
      worker_id INT NOT NULL UNIQUE,
      available_balance DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      total_earned DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      total_withdrawn DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
      currency VARCHAR(10) NOT NULL DEFAULT 'INR',
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_ww_worker FOREIGN KEY (worker_id) REFERENCES workers(id) ON DELETE CASCADE
    )
  `);

  await executor.query(`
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
    )
  `);

  await executor.query(`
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
    )
  `);

  await executor.query(`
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
    )
  `);

  // 3. Seed & update core category metadata cleanly
  const categoryUpdates = [
    [1, 'semi_skilled', 'bike'],
    [2, 'unskilled', 'box'],
    [3, 'skilled', 'wrench'],
    [4, 'semi_skilled', 'store'],
    [5, 'semi_skilled', 'sparkles'],
    [6, 'skilled', 'hammer'],
    [7, 'unskilled', 'broom'],
    [8, 'online_freelancing', 'laptop'],
  ];
  for (const [id, coreCat, icon] of categoryUpdates) {
    await executor.query('UPDATE gig_categories SET core_category = ?, icon_key = ? WHERE id = ?', [
      coreCat,
      icon,
      id,
    ]);
  }

  await executor.query(`
    INSERT IGNORE INTO gig_categories (id, name, slug, description, core_category, icon_key) VALUES
    (9, 'Pet Care & Errands', 'pet-care-errands', 'Dog walking, local errands, and household helper tasks', 'unskilled', 'paw'),
    (10, 'Beauty, Makeup & Salon', 'beauty-makeup-salon', 'Makeup artists, bridal styling, mehendi, and grooming', 'semi_skilled', 'palette'),
    (11, 'Cafe & Kitchen Support', 'cafe-kitchen-support', 'Kitchen helpers, home cooks, baristas, and stall assistants', 'semi_skilled', 'coffee'),
    (12, 'Online & Freelancing', 'online-freelancing', 'Design, Canva, video editing, tutoring, and remote digital work', 'online_freelancing', 'globe')
  `);
}

module.exports = {
  ensurePhase14To18Schema,
};
