// npm run migrate — applies lib/schema.sql. Every statement is "if not exists", so it can run again.
import { readFileSync } from 'node:fs'
import { neon } from '@neondatabase/serverless'

const sql = neon(process.env.DATABASE_URL!)
const statements = readFileSync(new URL('../lib/schema.sql', import.meta.url), 'utf8').replace(/^--.*$/gm, '').split(';').map((s) => s.trim()).filter(Boolean)
await sql.transaction(statements.map((s) => sql.query(s)))
const rows = await sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`
console.log('tables:', rows.map((r) => r.table_name).join(', '))
