import { Pool } from "pg";

declare global {
  var _pgPool: Pool | undefined
}

function createPool():Pool{
  return new Pool({
    host:     process.env.DB_HOST,
    port:     Number(process.env.DB_PORT),
    database: process.env.DB_NAME,
    user:     process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max:      10,   
    idleTimeoutMillis:    30000,
    connectionTimeoutMillis: 2000,
  })
}

const pool = globalThis._pgPool ?? createPool()

if (process.env.NODE_ENV === 'development') {
  globalThis._pgPool = pool
}

export default pool