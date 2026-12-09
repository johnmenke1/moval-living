// Point .env.live's DATABASE_URL at the live DB through the Cloudflare tunnel.
// pg-vps:5432 is not reachable directly from this box (only Cloudflare reaches
// it), so anything that loads .env.live locally must go through the tunnel.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'

const envPath = 'C:/projects/websites/moval-living/.env.live'
const credsPath = 'C:/projects/.secrets/molly-20261104/creds/credentials.env'

const creds = Object.fromEntries(
  readFileSync(credsPath, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('=')
      return [l.slice(0, i), l.slice(i + 1).replace(/^['"]|['"]$/g, '')]
    }),
)

const target = (creds.NEONDB_APP_VPS_DB_URL || '')
  .replace('pg-vps.headsupcrm.com:5432', '127.0.0.1:15443')
  .replace('sslmode=require', 'sslmode=no-verify')
if (!target.startsWith('postgres')) throw new Error('NEONDB_APP_VPS_DB_URL missing')

const original = readFileSync(envPath, 'utf8')
const eol = original.includes('\r\n') ? '\r\n' : '\n'
let replaced = 0
const next = original.split(/\r?\n/).map((l) => {
  if (l.startsWith('DATABASE_URL=')) {
    replaced += 1
    return `DATABASE_URL="${target}"`
  }
  return l
})
if (replaced !== 1) throw new Error(`expected exactly one DATABASE_URL line, found ${replaced}`)

copyFileSync(envPath, `${envPath}.bak-neon`)
writeFileSync(envPath, next.join(eol), 'utf8')

const check = readFileSync(envPath, 'utf8').split(/\r?\n/).find((l) => l.startsWith('DATABASE_URL='))
console.log('rewrote .env.live DATABASE_URL ->', check.replace(/:\/\/[^@]*@/, '://***@'))
