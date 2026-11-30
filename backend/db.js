const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'workbridge',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};

const pool = mysql.createPool(dbConfig);

/**
 * Verify MySQL connectivity without throwing during initial server boot.
 */
async function checkConnection() {
  try {
    const [rows] = await pool.query('SELECT 1 AS ok');
    return {
      connected: Array.isArray(rows) && rows[0]?.ok === 1,
      host: dbConfig.host,
      port: dbConfig.port,
      database: dbConfig.database,
    };
  } catch (err) {
    return {
      connected: false,
      host: dbConfig.host,
      port: dbConfig.port,
      database: dbConfig.database,
      error: err.code || err.message,
    };
  }
}

module.exports = {
  pool,
  dbConfig,
  checkConnection,
};
