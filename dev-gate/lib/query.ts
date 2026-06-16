import pool from './db'
import { QueryResult, QueryResultRow } from 'pg'

// Generic query function — T is the row shape you expect back
export async function query<T extends QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<QueryResult<T>> {
  const start = Date.now()

  const result = await pool.query<T>(text, params)

  const duration = Date.now() - start
  console.log('query executed', {
    text,
    duration,
    rows: result.rowCount
  })

  return result
}