// Invalidate the ISR cache for the homepage and sitemap after a direct
// Postgres write to "GuestPost".
//
// WHY THIS EXISTS
// The homepage (`revalidate = 300`) and the sitemap (`revalidate = 3600`)
// are cached in the Cloudflare KV namespace `VINEXT_KV_CACHE`
// (7150caa2ea0544568b3659eb0a0428d2) under keys like:
//
//   cache:app:v2:<build-id>:/:html
//   cache:app:v2:<build-id>:/:rsc
//   cache:app:v2:<build-id>:/sitemap.xml:route
//
// A direct `UPDATE "GuestPost"` (e.g. publishing an article straight from
// Postgres) does NOT go through the admin API routes, so `revalidatePath()`
// is never called and the cached HTML keeps serving the OLD article set.
// The symptom: the article is live at /life/<slug> but never appears on the
// homepage or in the sitemap.
//
// Two ways to fix it:
//   1. Publish through the admin API (calls revalidatePostData()).
//   2. Publish directly, then run THIS script to drop the stale KV entries.
//
// The KV entries are keyed by build id, so the script deletes the current
// build's root entries rather than guessing a fixed key. A single GET to
// `/` after the purge re-renders the page from Postgres and repopulates
// the cache.
//
// Usage:
//   node scripts/invalidate-article-cache.mjs
//
// Requires CLOUDFLARE_API_TOKEN (an API token with KV read+delete on the
// moval-living account). CLOUDFLARE_ACCOUNT_ID and VINEXT_KV_CACHE may be
// overridden but default to the production values.
//
// Uses the Cloudflare REST API directly rather than `npx wrangler` —
// wrangler is not a local dependency of this repo and the .cmd shim does
// not spawn cleanly from Node on Windows.

const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID || '11b8124c9cedebbd25c5a4e61b99bc36'
const NAMESPACE_ID = process.env.VINEXT_KV_CACHE || '7150caa2ea0544568b3659eb0a0428d2'
const API = `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/storage/kv/namespaces/${NAMESPACE_ID}/keys`

if (!process.env.CLOUDFLARE_API_TOKEN) {
  console.error('CLOUDFLARE_API_TOKEN is not set — cannot reach the KV namespace.')
  process.exit(1)
}

const headers = {
  Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
  'Content-Type': 'application/json',
}

// List every key in the namespace, following the pagination cursor.
async function listKeys() {
  const names = []
  let cursor
  do {
    const url = new URL(API)
    url.searchParams.set('limit', '1000')
    if (cursor) url.searchParams.set('cursor', cursor)

    const res = await fetch(url, { headers })
    if (!res.ok) throw new Error(`list failed ${res.status}: ${await res.text()}`)
    const body = await res.json()
    if (!body.success) throw new Error(`list failed: ${JSON.stringify(body.errors)}`)

    for (const k of body.result) names.push(k.name)
    cursor = body.result_info?.cursor
  } while (cursor)
  return names
}

async function deleteKey(name) {
  // The delete endpoint is /values/:key_name, not /keys/:key_name.
  const res = await fetch(`${API.replace(/\/keys$/, '/values')}/${encodeURIComponent(name)}`, {
    method: 'DELETE',
    headers,
  })
  if (!res.ok) throw new Error(`delete ${name} failed ${res.status}: ${await res.text()}`)
}

// The homepage renders at "/" and the sitemap at "/sitemap.xml". Anything
// else is a different route's cache — leave it alone.
const isTarget = (name) =>
  name.endsWith('/:html') ||
  name.endsWith('/:rsc') ||
  name.endsWith('/sitemap.xml:route')

console.log(`Namespace: ${NAMESPACE_ID}`)
console.log(`Account:   ${ACCOUNT_ID}`)

const all = await listKeys()
console.log(`Keys in namespace: ${all.length}`)

const targets = all.filter(isTarget)

if (targets.length === 0) {
  console.log('No homepage/sitemap cache entries found — nothing to purge.')
  process.exit(0)
}

for (const key of targets) {
  await deleteKey(key)
  console.log(`deleted ${key}`)
}

console.log(`\nPurged ${targets.length} entr${targets.length === 1 ? 'y' : 'ies'}.`)
console.log('Next request to / and /sitemap.xml re-renders from Postgres.')
