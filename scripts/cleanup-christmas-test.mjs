// Delete rows whose displayName starts with TEST, plus their votes (cascade).
import { readFileSync } from 'node:fs'
import { Client } from 'pg'

const env = Object.fromEntries(
  readFileSync('C:/projects/.secrets/molly-20261104/creds/credentials.env', 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^['"]|['"]$/g, '')]
    }),
)
const url = (env.NEONDB_APP_VPS_DB_URL || '')
  .replace('pg-vps.headsupcrm.com:5432', '127.0.0.1:15443')
  .replace('sslmode=require', 'sslmode=no-verify')
  .split('?')[0]

const c = new Client({ connectionString: url, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 20000 })
await c.connect()
try {
  const del = await c.query(`delete from "ChristmasEntry" where "displayName" like 'TEST%' returning id`)
  const votes = await c.query('select count(*)::int n from "ChristmasVote"')
  const entries = await c.query('select count(*)::int n from "ChristmasEntry"')
  console.log('deleted:', del.rows.map((r) => r.id).join(', ') || '(none)')
  console.log('remaining entries:', entries.rows[0].n, 'remaining votes:', votes.rows[0].n)
} finally {
  await c.end()
}
