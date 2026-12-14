import mysql from "mysql2/promise";

function getDbConfig() {
  const rawUrl = process.env.DATABASE_URL?.trim();

  if (rawUrl) {
    const parsed = new URL(rawUrl);
    const dbName = parsed.pathname.replace(/^\/+/, "").trim();
    if (!dbName) {
      throw new Error(
        'No database selected in DATABASE_URL. Include the database name at the end, e.g. "mysql://user:pass@host:3306/ideaspot".'
      );
    }

    return {
      host: parsed.hostname || "localhost",
      port: parsed.port ? Number(parsed.port) : 3306,
      user: decodeURIComponent(parsed.username || "root"),
      password: decodeURIComponent(parsed.password || ""),
      database: dbName,
    };
  }

  const database = (
    process.env.MYSQL_DATABASE ||
    process.env.DB_NAME ||
    process.env.DB_DATABASE ||
    process.env.MYSQL_DB ||
    process.env.MYSQLDATABASE ||
    ""
  ).trim();

  if (!database) {
    throw new Error(
      "No database selected. Set MYSQL_DATABASE (or DB_NAME / DATABASE_URL with /dbname) in your environment variables."
    );
  }

  return {
    host: (
      process.env.MYSQL_HOST ||
      process.env.DB_HOST ||
      process.env.MYSQLHOST ||
      "localhost"
    ).trim(),
    port: Number(
      process.env.MYSQL_PORT ||
        process.env.DB_PORT ||
        process.env.MYSQLPORT ||
        3306
    ),
    user: (
      process.env.MYSQL_USER ||
      process.env.DB_USER ||
      process.env.MYSQLUSER ||
      "root"
    ).trim(),
    password:
      process.env.MYSQL_PASSWORD ??
      process.env.DB_PASSWORD ??
      process.env.MYSQLPASSWORD ??
      "",
    database,
  };
}

const dbConfig = getDbConfig();

const globalForDb = globalThis as unknown as {
  mysqlPool?: mysql.Pool;
};

function createConfiguredPool(): mysql.Pool {
  return mysql.createPool({
    ...dbConfig,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });
}

export const pool: mysql.Pool =
  globalForDb.mysqlPool ?? createConfiguredPool();

if (process.env.NODE_ENV !== "production") {
  globalForDb.mysqlPool = pool;
}