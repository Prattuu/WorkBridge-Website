const fs = require('node:fs');
const path = require('node:path');
const { execFile } = require('node:child_process');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const { dbConfig } = require('./db');

function getBackupConfig(env = process.env) {
  const backupDir = path.resolve(__dirname, env.BACKUP_DIR || 'backups');
  const retentionDays = Math.max(1, Number(env.BACKUP_RETENTION_DAYS || 7) || 7);
  return {
    backupDir,
    retentionDays,
    host: env.DB_HOST || dbConfig.host,
    port: Number(env.DB_PORT || dbConfig.port),
    user: env.DB_USER || dbConfig.user,
    database: env.DB_NAME || dbConfig.database,
  };
}

function resolveMysqldumpBinary() {
  const winDefault = 'C:\\Program Files\\MySQL\\MySQL Server 8.0\\bin\\mysqldump.exe';
  if (process.platform === 'win32' && fs.existsSync(winDefault)) {
    return winDefault;
  }
  return 'mysqldump';
}

function buildMysqldumpArgs(cfg, outFile, password = process.env.DB_PASSWORD || '') {
  const args = [
    `--host=${cfg.host}`,
    `--port=${cfg.port}`,
    `--user=${cfg.user}`,
    '--single-transaction',
    '--routines',
    '--triggers',
    `--result-file=${outFile}`,
    cfg.database,
  ];
  const env = { ...process.env };
  if (password) env.MYSQL_PWD = password;
  return { args, env };
}

function pruneOldBackups(backupDir, retentionDays, nowMs = Date.now()) {
  if (!fs.existsSync(backupDir)) return [];
  const cutoffMs = nowMs - retentionDays * 24 * 60 * 60 * 1000;
  const removed = [];
  for (const name of fs.readdirSync(backupDir)) {
    if (!name.endsWith('.sql')) continue;
    const full = path.join(backupDir, name);
    const stat = fs.statSync(full);
    if (stat.isFile() && stat.mtimeMs < cutoffMs) {
      fs.unlinkSync(full);
      removed.push(name);
    }
  }
  return removed;
}

function runBackup() {
  const cfg = getBackupConfig();
  fs.mkdirSync(cfg.backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outFile = path.join(cfg.backupDir, `workbridge-backup-${stamp}.sql`);
  const binary = resolveMysqldumpBinary();
  const { args, env } = buildMysqldumpArgs(cfg, outFile);

  execFile(binary, args, { env }, (err, stdout, stderr) => {
    if (err) {
      if (fs.existsSync(outFile) && fs.statSync(outFile).size === 0) {
        fs.unlinkSync(outFile);
      }
      console.error('Database backup failed:', stderr || err.message);
      process.exitCode = 1;
      return;
    }
    const pruned = pruneOldBackups(cfg.backupDir, cfg.retentionDays);
    console.log(`Database backup created: ${outFile}`);
    if (pruned.length) {
      console.log(`Pruned ${pruned.length} expired backup(s): ${pruned.join(', ')}`);
    }
  });
}

if (require.main === module) {
  runBackup();
}

module.exports = {
  getBackupConfig,
  resolveMysqldumpBinary,
  buildMysqldumpArgs,
  pruneOldBackups,
};
