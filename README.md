# WorkBridge – Find Jobs. Hire Right.

WorkBridge is a full-stack **hyperlocal & online gig marketplace** connecting **Workers & College Students**, **Employers / Local Businesses**, and **Operations Administrators**. Built with **Node.js, Express.js, MySQL, and Vanilla HTML5 / CSS3 / ES6+ JavaScript**, it runs without any frontend build step and enforces an end-to-end hiring, escrow, attendance, and mutual rating lifecycle.

---

## Core Capabilities

### 1. Three Role-Isolated Portals (Simultaneous Multi-Tab Support)
Each portal issues its own isolated HTTP-only session cookie (`wb_worker_session`, `wb_employer_session`, `wb_admin_session`) scoped via `X-WorkBridge-Role`, allowing Worker, Employer, and Admin dashboards to stay open side-by-side in the same browser:
- **Worker & Student Hub (`/worker/dashboard`):**
  - Dual UX modes (**✨ Simple View** by default, **📋 Full Detail** toggle) and **Dual Language (`EN | हिंदी`)** switcher.
  - Guided **WorkBridge Saathi Chatbot** (`chatbot.js`) in English & Hindi.
  - **4 Core Categories:** Unskilled (helper, cleaning, errands), Semi-Skilled (makeup, cafe/kitchen, bike delivery, student gigs), Skilled (electrician, plumber, carpenter), and Online / Freelancing (remote digital work), with Hourly/Daily/Weekly/Monthly and Part-Time/Full-Time tags plus **Instant Job Now** alerts.
  - **Fair-Access Max-3-Skills Limit** with 1-tap category presets + **30–60s Skill Showcase Video** recording/upload with automated keyword extraction (`skillExtractor.js`).
  - **Aadhaar-Only AI KYC & Anti-Double-Fraud (`aadhaarVerifier.js`):** UIDAI Verhoeff validation, optional OCR.space matching (with clean structural fallback), duplicate Aadhaar hash & duplicate phone blocking (`409 Conflict`), and AI auto-approval without Admin queue delays for clean Aadhaar cards (resumes & videos skip Admin KYC review).
  - **Worker-Only Attendance Scanner (No Worker QR Display):** Camera QR/Barcode scanner OR short Barcode ID entry (`WBQR-...`), with 2 action buttons (**Punch In** / **Punch Out**) and live elapsed + remaining countdown timer banner.
  - **Wallet, UPI/Bank Payout & Mutual Ratings:** Escrow-backed payouts upon Punch-Out, wallet withdrawals, Work Vlog feed, and 2-way **Star Rating (1–5★)** + **Return Rating**.
- **Employer Command Center (`/employer/dashboard`):**
  - Simple 3-step onboarding flow (**1. Post Job → 2. Hire Worker → 3. Show QR In / Out**), `EN | हिंदी`, Simple/Detailed toggle, and **Employer Saathi Chatbot**.
  - **Worker Inspection & Hiring Gate:** Browse/filter workers, watch 30–60s skill videos, open Resumes, check Aadhaar AI badges & ratings, and **Hire** directly on a gig (or create a 1-click quick shift & hire immediately).
  - **Pre-Paid Razorpay Escrow & Employer-Only Unique QR / Barcode:** Hiring is enforced before QR generation (`400` otherwise). Employers pick a gig + hired worker and tap **Show Punch-In QR** or **Show Punch-Out QR** to display a unique per-worker QR SVG + 1D Barcode + short copyable code (`WBQR-...`).
  - **Live Shift Monitoring, Timer Completion & Ratings:** Track checked-in workers' live countdown timers, simulate/detect completion alarms (`complete-timer` + persistent `/api/notifications`), and submit Star & Return ratings right after hiring or shift completion.
- **Operations Admin Dashboard (`/admin/dashboard`):**
  - Rich Employer & Worker cards showing contact, active gigs, QR/escrow totals, and Aadhaar AI verification confidence.
  - **Aadhaar-Only AI KYC & Fraud Queue:** Review flagged mismatches or duplicate Aadhaar/phone fraud alerts (or manually approve/reject), moderate gigs, inspect chat reports, resolve disputes, manage fee/overtime/TTL settings, and inspect audit logs.

---

## Tech Stack & Dependencies

> **What we actually use:** Plain **HTML5 + CSS3 + Vanilla JavaScript** for the frontend (no React, no Python) backed by an **Express.js (`backend/server.js`)** API server on Node.js, a **MySQL** database (`schema.sql`), optional **Amazon S3** storage for videos/KYC, and **Docker / Jenkins** support for AWS cloud deployment behind an ALB.

| Layer | Technologies Used |
| --- | --- |
| **Frontend (3 Portals)** | Semantic **HTML5**, custom responsive **CSS3** ([style.css](frontend/style.css)), Modular Vanilla **ES6+ JavaScript** ([app.js](frontend/app.js), [chatbot.js](frontend/chatbot.js), [worker.js](frontend/worker.js), [employer.js](frontend/employer.js), [admin.js](frontend/admin.js)), WebRTC (`getUserMedia`), Web Audio API chimes, QR & Barcode SVG rendering |
| **Backend Server** | **Express.js** (`^4.21.2`) running via Node.js ([server.js](backend/server.js), [package.json](backend/package.json)), ALB `trust proxy` support, ISO QR generation (`qrcode`) |
| **Database** | **MySQL** via **`mysql2`** (`^3.12.0`) connection pool ([schema.sql](backend/schema.sql) 59 tables + idempotent runtime migrations in [migrations.js](backend/migrations.js)) |
| **Auth & Security** | **`bcryptjs`** (`^2.4.3`), **`cookie-parser`** (`^1.4.7`), SHA-256 session tokens, 3-attempt OTP rate-lock per phone number, Terms & Conditions enforcement, `X-Frame-Options` / `nosniff` security headers |
| **File & Cloud Storage** | **`multer`** (`^2.0.1`) + [mediaStorage.js](backend/mediaStorage.js) supporting local disk or private **Amazon S3** (`@aws-sdk/client-s3`, pre-signed URLs) for photos, logos, Aadhaar KYC docs, resumes, 30–60s skill videos, vlogs & chat attachments |
| **Cloud & CI/CD** | [Dockerfile](Dockerfile), [.dockerignore](.dockerignore), [docker-compose.yml](docker-compose.yml), [Jenkinsfile](Jenkinsfile), **`dotenv`** (`^16.4.7`), **`mysqldump`** backup utility ([backup.js](backend/backup.js)), **`node --test`** integration suite ([test.js](backend/test.js)) |
| **Optional External APIs** | **Razorpay Checkout** (pre-paid escrow with built-in sandbox mode) & **OCR.space** free OCR API (optional with offline verification fallback) |

---

## Project Architecture (Hyperlinked)

### 1. Frontend — The 3 Portals & Shared UI ([`frontend/`](frontend/))
- **Worker & Student Hub:** [worker-dashboard.html](frontend/worker-dashboard.html) · [worker-login.html](frontend/worker-login.html) · [worker-register.html](frontend/worker-register.html) · [worker.js](frontend/worker.js)
- **Employer Command Center:** [employer-dashboard.html](frontend/employer-dashboard.html) · [employer-login.html](frontend/employer-login.html) · [employer-register.html](frontend/employer-register.html) · [employer.js](frontend/employer.js)
- **Operations Admin Dashboard:** [admin-dashboard.html](frontend/admin-dashboard.html) · [admin-login.html](frontend/admin-login.html) · [admin.js](frontend/admin.js)
- **Public Pages & Shared Modules:** [index.html](frontend/index.html) · [about.html](frontend/about.html) · [contact.html](frontend/contact.html) · [forgot-password.html](frontend/forgot-password.html) · [style.css](frontend/style.css) · [app.js](frontend/app.js) · [chatbot.js](frontend/chatbot.js)

### 2. Backend Server, API Routes & MySQL ([`backend/`](backend/))
- **Core Server, Storage & Database:** [server.js](backend/server.js) · [mediaStorage.js](backend/mediaStorage.js) · [db.js](backend/db.js) · [schema.sql](backend/schema.sql) · [migrations.js](backend/migrations.js) · [package.json](backend/package.json) · [.env.example](backend/.env.example) · [.gitignore](.gitignore)
- **Cloud & CI/CD Deployment:** [Dockerfile](Dockerfile) · [.dockerignore](.dockerignore) · [docker-compose.yml](docker-compose.yml) · [Jenkinsfile](Jenkinsfile)
- **Auth, KYC & Skills:** [authRoutes.js](backend/authRoutes.js) · [workerRoutes.js](backend/workerRoutes.js) · [kycRoutes.js](backend/kycRoutes.js) · [aadhaarVerifier.js](backend/aadhaarVerifier.js) · [skillExtractor.js](backend/skillExtractor.js)
- **Jobs, Hiring & Attendance Shifts:** [employerRoutes.js](backend/employerRoutes.js) · [gigRoutes.js](backend/gigRoutes.js) · [negotiationRoutes.js](backend/negotiationRoutes.js) · [attendanceRoutes.js](backend/attendanceRoutes.js) · [shiftRoutes.js](backend/shiftRoutes.js)
- **Escrow Payments, Chat, Vlogs & Admin:** [paymentRoutes.js](backend/paymentRoutes.js) · [chatRoutes.js](backend/chatRoutes.js) · [ratingRoutes.js](backend/ratingRoutes.js) · [vlogRoutes.js](backend/vlogRoutes.js) · [notificationRoutes.js](backend/notificationRoutes.js) · [adminRoutes.js](backend/adminRoutes.js)
- **Tests & Backups:** [test.js](backend/test.js) · [backup.js](backend/backup.js)

### Core End-to-End Flow

```mermaid
flowchart LR
  W["Worker / Student\n(Aadhaar AI KYC + Resume + 30-60s Video)"] -->|Applies or Discovered| E["Employer\n(Posts Gig & Hires Worker)"]
  E -->|Pre-Pays Escrow| R["Razorpay Escrow\n(Funds Locked Safely)"]
  R -->|Generates Unique QR + Barcode ID| Q["Employer QR Display\n(Punch-In / Punch-Out)"]
  Q -->|Scanned via WorkBridge App Scanner or Barcode ID| S["Live Shift Countdown\n(Active Timer + Completion Alarm)"]
  S -->|Punch-Out Scan Auto-Releases Funds| P["Worker Wallet\n(Withdraw to UPI / Bank)"]
  P -->|Thank You Alert| RT["Mutual 2-Way Ratings\n(Star 1-5 + Return Score)"]
```

---

## Local Setup, Running & Testing

### 1. Prerequisites
- **Node.js** 18+ (`node -v`)
- **MySQL Server** 8+ running locally (default `127.0.0.1:3306`)

### 2. Configure Environment
Copy `backend/.env.example` to `backend/.env` and add your MySQL password:

```powershell
Copy-Item backend\.env.example backend\.env
```

Minimal `backend/.env`:

```env
PORT=3000
NODE_ENV=development
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=YOUR_MYSQL_PASSWORD
DB_NAME=workbridge
BACKUP_DIR=backups
BACKUP_RETENTION_DAYS=7
```

### 3. Initialize MySQL Database
Import the schema and seed data (runtime migrations in `backend/migrations.js` also run automatically when the server starts):

```powershell
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS workbridge CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p workbridge < backend\schema.sql
```

### 4. Install Dependencies & Start Server

```powershell
npm.cmd --prefix backend install
npm.cmd --prefix backend start
```

Open in Chrome:
- **Public Home:** http://localhost:3000/
- **Worker Hub:** http://localhost:3000/worker/dashboard (`http://localhost:3000/worker-login.html`)
- **Employer Command Center:** http://localhost:3000/employer/dashboard (`http://localhost:3000/employer-login.html`)
- **Operations Admin:** http://localhost:3000/admin/dashboard (`http://localhost:3000/admin-login.html`)
  - Default seeded Admin login: `admin@workbridge.local` / `Admin@123`

### 5. Run Tests & Database Backups
Run the automated test suite (uses an isolated in-memory database test double — does not modify your MySQL data):

```powershell
npm.cmd --prefix backend test
```

Run an on-demand MySQL backup (requires `mysqldump` in PATH):

```powershell
npm.cmd --prefix backend run backup
```
