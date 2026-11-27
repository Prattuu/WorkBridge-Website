-- ==============================================================================
-- WorkBridge Relational Database Schema
-- Hyperlocal On-Demand Gig Workforce Platform with Single-Token Dynamic Escrow
-- Real Persistent Storage for Workers, Employers, Jobs, Allocations, Escrow & Reviews
-- ==============================================================================

-- 1. USERS (Core identity & authentication for Workers, Employers, Admins)
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(50) PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(120) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    address TEXT NOT NULL,
    pincode VARCHAR(10) NOT NULL,
    kyc_verified BOOLEAN DEFAULT FALSE,
    role_flags VARCHAR(30) NOT NULL CHECK (role_flags IN ('worker', 'employer', 'admin')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_flags);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- 2. WORKER_PROFILES (Worker skills, bio, resume, video, earnings, rating)
CREATE TABLE IF NOT EXISTS worker_profiles (
    worker_id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    domains TEXT[] DEFAULT '{}',
    experience_bio TEXT,
    resume_url TEXT,
    video_url TEXT,
    total_earnings NUMERIC(12, 2) DEFAULT 0.00,
    avg_rating NUMERIC(3, 2) DEFAULT 5.00,
    availability_status VARCHAR(20) DEFAULT 'AVAILABLE' CHECK (availability_status IN ('AVAILABLE', 'ALLOCATED', 'BUSY', 'OFFLINE')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_worker_user_id ON worker_profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_worker_availability ON worker_profiles(availability_status);

-- 3. EMPLOYER_PROFILES (Business name, business address, pincode, jobs count)
CREATE TABLE IF NOT EXISTS employer_profiles (
    employer_id VARCHAR(50) PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    business_name VARCHAR(150) NOT NULL,
    business_address TEXT NOT NULL,
    pincode VARCHAR(10) NOT NULL,
    total_jobs_posted INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_employer_user_id ON employer_profiles(user_id);

-- 4. JOBS (Hyperlocal jobs within 10-15 km radius)
CREATE TABLE IF NOT EXISTS jobs (
    job_id VARCHAR(50) PRIMARY KEY,
    employer_id VARCHAR(50) NOT NULL REFERENCES employer_profiles(employer_id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    domain VARCHAR(50) NOT NULL,
    address TEXT NOT NULL,
    pincode VARCHAR(10) NOT NULL,
    pay_amount NUMERIC(10, 2) NOT NULL CHECK (pay_amount >= 60.00), -- Minimum wage floor ₹60/hr
    status VARCHAR(30) DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'MATCHED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_domain ON jobs(domain);

-- 5. APPLICATIONS_AND_ALLOCATIONS (Worker applications & admin/employer shift allocation)
CREATE TABLE IF NOT EXISTS applications_and_allocations (
    id VARCHAR(50) PRIMARY KEY,
    job_id VARCHAR(50) NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
    worker_id VARCHAR(50) NOT NULL REFERENCES worker_profiles(worker_id) ON DELETE CASCADE,
    employer_id VARCHAR(50) NOT NULL REFERENCES employer_profiles(employer_id) ON DELETE CASCADE,
    status VARCHAR(30) DEFAULT 'APPLIED' CHECK (status IN ('APPLIED', 'HIRED/ALLOCATED', 'IN_PROGRESS', 'COMPLETED', 'REJECTED')),
    allocated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_allocations_job_worker ON applications_and_allocations(job_id, worker_id);
CREATE INDEX IF NOT EXISTS idx_allocations_status ON applications_and_allocations(status);

-- 6. PAYMENTS_ESCROW (Single-token escrow state machine: 0=LOCKED -> 1=PUNCH_IN -> 2=RELEASED)
CREATE TABLE IF NOT EXISTS payments_escrow (
    id VARCHAR(50) PRIMARY KEY,
    job_id VARCHAR(50) NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
    worker_id VARCHAR(50) REFERENCES worker_profiles(worker_id),
    employer_id VARCHAR(50) NOT NULL REFERENCES employer_profiles(employer_id),
    base_pay NUMERIC(10, 2) NOT NULL,
    platform_fee NUMERIC(10, 2) NOT NULL, -- 12% transparent platform fee
    total_paid NUMERIC(10, 2) NOT NULL,   -- Base + 12% fee + 18% GST + ₹5 convenience
    qr_stage INT DEFAULT 0 CHECK (qr_stage IN (0, 1, 2)), -- 0=LOCKED, 1=PUNCH_IN, 2=RELEASED
    payment_status VARCHAR(30) DEFAULT 'LOCKED' CHECK (payment_status IN ('LOCKED', 'IN_ESCROW', 'RELEASED', 'REFUNDED')),
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_escrow_qr_stage ON payments_escrow(qr_stage);
CREATE INDEX IF NOT EXISTS idx_escrow_status ON payments_escrow(payment_status);

-- 7. REVIEWS (Mutual transparency ratings and feedback)
CREATE TABLE IF NOT EXISTS reviews (
    id VARCHAR(50) PRIMARY KEY,
    job_id VARCHAR(50) NOT NULL REFERENCES jobs(job_id) ON DELETE CASCADE,
    worker_id VARCHAR(50) NOT NULL REFERENCES worker_profiles(worker_id),
    employer_id VARCHAR(50) NOT NULL REFERENCES employer_profiles(employer_id),
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    comment TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reviews_worker ON reviews(worker_id);
CREATE INDEX IF NOT EXISTS idx_reviews_employer ON reviews(employer_id);
