const path = require('node:path');
const express = require('express');
const cookieParser = require('cookie-parser');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { checkConnection, pool } = require('./db');
const { ensurePhase14To18Schema } = require('./migrations');
const { createS3MediaRouter, getS3Config, uploadsDir } = require('./mediaStorage');
const { router: authRoutes, requireRole } = require('./authRoutes');
const workerRoutes = require('./workerRoutes');
const employerRoutes = require('./employerRoutes');
const { router: kycRoutes } = require('./kycRoutes');
const gigRoutes = require('./gigRoutes');
const negotiationRoutes = require('./negotiationRoutes');
const chatRoutes = require('./chatRoutes');
const paymentRoutes = require('./paymentRoutes');
const attendanceRoutes = require('./attendanceRoutes');
const { router: shiftRoutes } = require('./shiftRoutes');
const { router: adminRoutes } = require('./adminRoutes');
const vlogRoutes = require('./vlogRoutes');
const { router: ratingRoutes } = require('./ratingRoutes');
const { router: notificationRoutes } = require('./notificationRoutes');

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);
const frontendDir = path.join(__dirname, '..', 'frontend');

app.disable('x-powered-by');
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Serve S3 pre-signed media redirects and local uploaded assets
app.use('/uploads/s3', createS3MediaRouter());
app.use(express.static(frontendDir));
app.use('/uploads', express.static(uploadsDir));

// Clean URL aliases for public, auth, and dashboard pages
const pageRoutes = {
  '/': 'index.html',
  '/about': 'about.html',
  '/contact': 'contact.html',
  '/forgot-password': 'forgot-password.html',
  '/worker/login': 'worker-login.html',
  '/worker/register': 'worker-register.html',
  '/worker/dashboard': 'worker-dashboard.html',
  '/employer/login': 'employer-login.html',
  '/employer/register': 'employer-register.html',
  '/employer/dashboard': 'employer-dashboard.html',
  '/admin/login': 'admin-login.html',
  '/admin/dashboard': 'admin-dashboard.html',
};

Object.entries(pageRoutes).forEach(([routePath, fileName]) => {
  app.get(routePath, (req, res) => {
    res.sendFile(path.join(frontendDir, fileName));
  });
});

// Health endpoint verifying Express server + MySQL connection status
app.get('/api/health', async (req, res) => {
  const mysqlStatus = await checkConnection();
  res.json({
    ok: true,
    app: 'WorkBridge',
    tagline: 'Find Jobs. Hire Right.',
    phase: 13,
    latestPhase: 22,
    environment: process.env.NODE_ENV || 'development',
    storage: getS3Config().enabled ? 's3' : 'local',
    mysql: mysqlStatus,
    timestamp: new Date().toISOString(),
  });
});

// Phase 2 Auth & User Management routes
app.use('/api/auth', authRoutes);

// Phase 3 Worker Application routes
app.use('/api/worker', workerRoutes);

// Phase 4 Employer Application routes
app.use('/api/employer', employerRoutes);

// Phase 5 KYC Verification System routes
app.use('/api/kyc', kycRoutes);

// Phase 6 Gig Search and Job Matching routes
app.use('/api/gigs', gigRoutes);

// Phase 7 Wage Negotiation System routes
app.use('/api/negotiations', negotiationRoutes);

// Phase 8 Real-Time Chatting System routes
app.use('/api/chat', chatRoutes);

// Phase 9 Payment and Escrow Management routes
app.use('/api/payments', paymentRoutes);

// Phase 10 Dynamic QR Attendance System routes
app.use('/api/attendance', attendanceRoutes);

// Phase 11 Shift Monitoring and Worker Payout routes
app.use('/api/shifts', shiftRoutes);

// Phase 12 Operations Admin Dashboard routes
app.use('/api/admin', adminRoutes);

// Phase 15 Work Vlogs & Status Feed routes
app.use('/api/vlogs', vlogRoutes);

// Worker & Employer Star Rating + Return Rating routes
app.use('/api/ratings', ratingRoutes);

// Notifications & Shift Completion Alarm routes
app.use('/api/notifications', notificationRoutes);

// Contact Us API endpoint
app.post('/api/contact', (req, res) => {
  const { name, email, role, subject, message } = req.body || {};

  if (!name || !email || !message) {
    return res.status(400).json({
      ok: false,
      error: 'Please fill in your name, email, and message.',
    });
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(String(email).trim())) {
    return res.status(400).json({
      ok: false,
      error: 'Please provide a valid email address.',
    });
  }

  return res.status(201).json({
    ok: true,
    message: 'Thank you for reaching out to WorkBridge. Your message has been received.',
    inquiry: {
      name: String(name).trim(),
      email: String(email).trim(),
      role: role ? String(role).trim() : 'general',
      subject: subject ? String(subject).trim() : 'General Inquiry',
      receivedAt: new Date().toISOString(),
    },
  });
});

// 404 fallback for API routes
app.use('/api', (req, res) => {
  res.status(404).json({ ok: false, error: 'API route not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).json({ ok: false, error: 'Internal server error' });
});

if (require.main === module) {
  const server = app.listen(PORT, async () => {
    const dbState = await checkConnection();
    if (dbState.connected) {
      await ensurePhase14To18Schema().catch((err) => console.error('Schema migration error:', err.message));
    }
    console.log(`WorkBridge server running at http://localhost:${PORT}`);
    console.log(
      dbState.connected
        ? `MySQL connected (${dbState.host}:${dbState.port}/${dbState.database})`
        : `MySQL not yet connected (${dbState.error}) - configure backend/.env and run schema.sql`
    );
  });

  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down WorkBridge server...`);
    server.close(async () => {
      try {
        await pool.end();
      } catch (_) {}
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = app;
