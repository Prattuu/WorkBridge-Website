const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const { pool } = require('./db');
const { extractAllSessionTokens, hashSha256 } = require('./authRoutes');

const uploadsDir = path.join(__dirname, 'uploads');

function getS3Config() {
  const bucket = String(process.env.S3_BUCKET_NAME || '').trim();
  const region = String(process.env.AWS_REGION || process.env.AWS_DEFAULT_REGION || '').trim();
  return {
    enabled: Boolean(bucket && region),
    bucket,
    region,
    endpoint: String(process.env.S3_ENDPOINT || '').trim() || undefined,
  };
}

let cachedS3Client = null;
let cachedS3CfgKey = '';

function loadS3Sdk() {
  try {
    // Lazy-loaded so local/test runs stay resilient even before optional AWS SDK installs.
    const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
    const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
    return { S3Client, PutObjectCommand, GetObjectCommand, getSignedUrl };
  } catch (err) {
    throw new Error('AWS S3 SDK is not installed. Run npm install inside backend/ first.');
  }
}

function getS3Client() {
  const cfg = getS3Config();
  if (!cfg.enabled) return null;
  const sdk = loadS3Sdk();
  const cfgKey = `${cfg.region}:${cfg.bucket}:${cfg.endpoint || ''}:${process.env.AWS_ACCESS_KEY_ID || ''}`;
  if (!cachedS3Client || cachedS3CfgKey !== cfgKey) {
    const clientOpts = { region: cfg.region };
    if (cfg.endpoint) {
      clientOpts.endpoint = cfg.endpoint;
      clientOpts.forcePathStyle = true;
    }
    if (process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY) {
      clientOpts.credentials = {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
        ...(process.env.AWS_SESSION_TOKEN ? { sessionToken: process.env.AWS_SESSION_TOKEN } : {}),
      };
    }
    cachedS3Client = new sdk.S3Client(clientOpts);
    cachedS3CfgKey = cfgKey;
  }
  return { client: cachedS3Client, sdk, cfg };
}

function sanitizeExtension(originalName) {
  return path.extname(originalName || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
}

function buildUniqueFilename(originalName) {
  return `${Date.now()}-${crypto.randomUUID()}${sanitizeExtension(originalName)}`;
}

let diskStorageInstance = null;
const memoryStorageInstance = multer.memoryStorage();

function getDiskStorage() {
  if (!diskStorageInstance) {
    fs.mkdirSync(uploadsDir, { recursive: true });
    diskStorageInstance = multer.diskStorage({
      destination: (req, file, cb) => cb(null, uploadsDir),
      filename: (req, file, cb) => cb(null, buildUniqueFilename(file.originalname)),
    });
  }
  return diskStorageInstance;
}

function createUploader({ fieldName, maxBytes, allowedMimes, invalidMessage }) {
  const storage = multer({
    storage: {
      _handleFile(req, file, cb) {
        const engine = getS3Config().enabled ? memoryStorageInstance : getDiskStorage();
        engine._handleFile(req, file, cb);
      },
      _removeFile(req, file, cb) {
        const engine = getS3Config().enabled ? memoryStorageInstance : getDiskStorage();
        engine._removeFile(req, file, cb);
      },
    },
    limits: { fileSize: maxBytes },
    fileFilter: (req, file, cb) => {
      if (!allowedMimes.has(file.mimetype)) {
        return cb(new Error(invalidMessage || 'Unsupported file type.'));
      }
      return cb(null, true);
    },
  });
  return storage.single(fieldName);
}

function runUpload(middleware, fallbackError = 'File upload failed.') {
  return (req, res, next) => {
    middleware(req, res, (err) => {
      if (err) {
        return res.status(400).json({ ok: false, error: err.message || fallbackError });
      }
      return next();
    });
  };
}

function runOptionalUpload(middleware, fallbackError = 'Media upload failed.') {
  return (req, res, next) => {
    const ct = String(req.headers['content-type'] || '');
    if (!ct.includes('multipart/form-data')) return next();
    middleware(req, res, (err) => {
      if (err) {
        return res.status(400).json({ ok: false, error: err.message || fallbackError });
      }
      return next();
    });
  };
}

function sanitizeFolder(folder) {
  return String(folder || 'general')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
}

function sanitizeS3Key(rawKey) {
  return String(rawKey || '')
    .replace(/^\/+/, '')
    .split('/')
    .filter((seg) => seg && seg !== '.' && seg !== '..')
    .join('/');
}

async function persistUploadedFile(file, folder = 'general') {
  if (!file) return null;
  const s3Handle = getS3Client();
  if (!s3Handle) {
    return {
      url: `/uploads/${file.filename}`,
      storage: 'local',
      key: file.filename,
      filename: file.filename,
      localPath: file.path || null,
    };
  }

  const filename = file.filename || buildUniqueFilename(file.originalname);
  const key = `${sanitizeFolder(folder)}/${filename}`;
  const body = file.buffer || (file.path ? await fs.promises.readFile(file.path) : Buffer.alloc(0));

  await s3Handle.client.send(
    new s3Handle.sdk.PutObjectCommand({
      Bucket: s3Handle.cfg.bucket,
      Key: key,
      Body: body,
      ContentType: file.mimetype || 'application/octet-stream',
      ServerSideEncryption: 'AES256',
    })
  );

  if (file.path) {
    fs.unlink(file.path, () => {});
  }

  return {
    url: `/uploads/s3/${key}`,
    storage: 's3',
    key,
    filename,
    localPath: null,
  };
}

function cleanupUploadedFile(file) {
  if (file?.path) {
    fs.unlink(file.path, () => {});
  }
}

async function hasAnyActiveSession(req) {
  const tokens = extractAllSessionTokens(req);
  if (!tokens.length) return false;
  const hashes = tokens.map((t) => hashSha256(t));
  const placeholders = hashes.map(() => '?').join(', ');
  const [rows] = await pool.query(
    `SELECT s.id
     FROM user_sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.session_token_hash IN (${placeholders})
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND u.status != 'suspended'
     LIMIT 1`,
    hashes
  );
  return rows.length > 0;
}

function createS3MediaRouter() {
  const router = express.Router();

  // Serves private S3 objects via short-lived pre-signed URLs; sensitive prefixes require an active session.
  router.get(/^\/(.+)$/, async (req, res, next) => {
    try {
      const s3Handle = getS3Client();
      if (!s3Handle) {
        return res.status(404).json({ ok: false, error: 'S3 storage is not enabled on this server.' });
      }
      const key = sanitizeS3Key(req.params[0]);
      if (!key) {
        return res.status(400).json({ ok: false, error: 'Invalid media key.' });
      }

      const restrictedPrefixes = ['kyc-docs/', 'resumes/', 'chat/'];
      if (restrictedPrefixes.some((prefix) => key.startsWith(prefix))) {
        const authed = await hasAnyActiveSession(req);
        if (!authed) {
          return res.status(401).json({ ok: false, error: 'Authentication required to view this private document.' });
        }
      }

      const cmd = new s3Handle.sdk.GetObjectCommand({
        Bucket: s3Handle.cfg.bucket,
        Key: key,
      });
      const signedUrl = await s3Handle.sdk.getSignedUrl(s3Handle.client, cmd, { expiresIn: 300 });
      return res.redirect(302, signedUrl);
    } catch (err) {
      return next(err);
    }
  });

  return router;
}

module.exports = {
  uploadsDir,
  getS3Config,
  createUploader,
  runUpload,
  runOptionalUpload,
  persistUploadedFile,
  cleanupUploadedFile,
  createS3MediaRouter,
};
