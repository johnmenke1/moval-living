// Point .env.local's DATABASE_URL at the live DB (VPS neondb via the Cloudflare
// tunnel). Reads the working URL from the secrets store, rewrites only the
// DATABASE_URL line, and leaves every other key byte-identical.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'

const envPath = 'C:/projects/websites/moval-living/.env.local'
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
  // The tunnel terminates TLS with a self-signed cert, so skip verification.
  .replace('sslmode=require', 'sslmode=no-verify')

if (!target.startsWith('postgres')) throw new Error('could not build target URL')

const original = readFileSync(envPath, 'utf8')
const eol = original.includes('\r\n') ? '\r\n' : '\n'
const lines = original.split(/\r?\n/)
let replaced = 0
const next = lines.map((l) => {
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
console.log('rewrote DATABASE_URL ->', check.replace(/:\/\/[^@]*@/, '://***@').replace(/\?.*$/, '?'))
console.log('backup at .env.local.bak-neon, other keys untouched:', lines.length, 'lines preserved')
