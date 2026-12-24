import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "moval-living",
    entrypoint: "./src/worker.ts",
    compatibilityDate: "2026-10-10",
    compatibilityFlags: ["nodejs_compat"],
    triggers: [
      // Custom domains (moval.living, www.moval.living) are attached to the Worker in the
      // Cloudflare account, not declared here. `cf deploy` shows them as a remote-only diff.
      triggers.scheduled({ schedule: "0 10 * * *" }),
    ],
    assets: { notFoundHandling: "none" },
    env: {
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
      AUTH_SECRET: bindings.secret(),
      AUTH_TRUST_HOST: bindings.secret(),
      R2_PUBLIC_URL: bindings.secret(),
      CRON_SECRET: bindings.secret(),
      NEXTAUTH_URL: bindings.secret(),
      STRIPE_SECRET_KEY: bindings.secret(),
      AUTH_EMAIL_FROM: bindings.secret(),
      AWS_SES_SMTP_HOST: bindings.secret(),
      AWS_SES_SMTP_PASSWORD: bindings.secret(),
      AWS_SES_SMTP_USERNAME: bindings.secret(),
      GOOGLE_PLACES_API_KEY: bindings.secret(),
      MOVAL_CLAIM_SHARED_SECRET: bindings.secret(),
      STRIPE_PRICE_EXPERT_MONTHLY: bindings.secret(),
      STRIPE_PRICE_EXPERT_YEARLY: bindings.secret(),
      STRIPE_PRICE_MONTHLY: bindings.secret(),
      STRIPE_PRICE_YEARLY: bindings.secret(),
      STRIPE_WEBHOOK_SECRET: bindings.secret(),
      TRESTLE_BASE_URL: bindings.secret(),
      TRESTLE_CLIENT_ID: bindings.secret(),
      TRESTLE_CLIENT_SECRET: bindings.secret(),
      TURNSTILE_SECRET_KEY: bindings.secret(),
      // Where the Christmas entry route sends its "new house submitted" heads-up.
      // The value lives in the Worker secret store (not here); without it the
      // route silently skips the notify branch and Johnny never hears about
      // an entry. Set with: wrangler secret put ADMIN_NOTIFY_EMAIL.
      ADMIN_NOTIFY_EMAIL: bindings.secret(),
      MEDIA: bindings.r2({ name: "moval-media" }),
      // Points at the moval VPS Postgres (pg-vps.headsupcrm.com/neondb, user
      // neondb_app). The previous id (c72fb43ec1a24cdca0bde62b4b066636) was
      // deleted when the DB moved off the old home box, which left the binding
      // dangling and every runtime query failing with "Failed query".
      HYPERDRIVE: bindings.hyperdrive({ id: "d9e707c30b594eb49babc0afc1590c10", dev: { connectionString: "postgres://test:test@127.0.0.1:54330/spike" } }),
      // Backs the Next.js ISR + data cache on Workers (revalidate, fetch cache,
      // revalidatePath bookkeeping). Provisioned 2026-10-11; production id below.
      // Without this binding, `vinext-cloudflare deploy` refuses to ship because
      // src/app/page.tsx and src/app/events/page.tsx both use `export const revalidate`.
      VINEXT_KV_CACHE: bindings.kv({
        id: "7150caa2ea0544568b3659eb0a0428d2",
        // preview_id is on the wrangler side, not on this binding options type.
        // Cloudflare's deploy pipeline resolves the preview namespace from
        // the same id when serving preview deploys.
      }),
    },
  }),
});
