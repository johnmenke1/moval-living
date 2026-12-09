// Apply scripts/sql/2026-12-christmas-contest.sql to the LIVE database
// (VPS neondb over the Cloudflare tunnel at 127.0.0.1:15443).
import { readFileSync } from 'node:fs'
import { Client } from 'pg'

const credsPath = 'C:/projects/.secrets/molly-20261104/creds/credentials.env'
const env = Object.fromEntries(
  readFileSync(credsPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^['"]|['"]$/g, '')]
    }),
)

const url = (env.NEONDB_APP_VPS_DB_URL || '').replace('pg-vps.headsupcrm.com:5432', '127.0.0.1:15443').split('?')[0]
if (!url) throw new Error('NEONDB_APP_VPS_DB_URL missing')

const sql = readFileSync('C:/projects/websites/moval-living/scripts/sql/2026-12-christmas-contest.sql', 'utf8')
const c = new Client({ connectionString: url, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 20000 })
await c.connect()
try {
  await c.query(sql)
  const t = await c.query(
    `select table_name from information_schema.tables where table_schema='public'
     and table_name in ('ChristmasEntry','ChristmasVote') order by 1`,
  )
  const idx = await c.query(
    `select indexname from pg_indexes where tablename in ('ChristmasEntry','ChristmasVote') order by 1`,
  )
  const cols = await c.query(
    `select column_name, is_nullable, column_default from information_schema.columns
     where table_name='ChristmasEntry' and column_name in ('status','addressKey','photoUrls','updatedAt','createdAt') order by 1`,
  )
  const statusDefault = await c.query(
    `select column_default from information_schema.columns where table_name='ChristmasEntry' and column_name='status'`,
  )
  console.log('tables:', t.rows.map((r) => r.table_name).join(', '))
  console.log('indexes:', idx.rows.map((r) => r.indexname).join(', '))
  console.log('key columns:', JSON.stringify(cols.rows))
  console.log('status default:', statusDefault.rows[0]?.column_default)
} finally {
  await c.end()
}
