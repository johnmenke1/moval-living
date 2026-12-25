-- Showcase Partner tier ($99/mo or $799/yr), partner events, and spotlight links.
--
--   1. Tier enum gets SHOWCASE_PARTNER, placed between FEATURED and
--      EXPERT_PARTNER so ORDER BY tier keeps the tier order.
--   2. Event.priceText: free-text fee ("$15 at the door") that admins edit; shown on
--      the event page and in the JSON-LD offers.
--   3. GuestPost.businessId / eventId: optional links from a Business Spotlight to
--      the business it is about and the event it promotes. Both go to NULL if the
--      business or event is deleted.
--
-- HOW TO APPLY (same as 20261224160000_add_archived_status): run it against the live
-- PostgreSQL as the postgres superuser, because the app's role does not own the "Tier"
-- type and ALTER TYPE is refused for it. Run it with plain `psql -f` (NOT -1 /
-- --single-transaction), then check with:
--   SELECT unnest(enum_range(NULL::"Tier"));
--   \d "Event"      -- priceText present
--   \d "GuestPost"  -- businessId, eventId and the two foreign keys present
--
-- ORDER OF A RELEASE: apply this BEFORE deploying the code that needs it. The code
-- selects the new columns, so a deploy without this migration breaks /events,
-- /business/* and the home page until it is applied. Every statement is additive, so
-- applying it first is safe for the code that is currently live.

ALTER TYPE "Tier" ADD VALUE IF NOT EXISTS 'SHOWCASE_PARTNER' BEFORE 'EXPERT_PARTNER';

ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "priceText" TEXT;

ALTER TABLE "GuestPost" ADD COLUMN IF NOT EXISTS "businessId" TEXT;
ALTER TABLE "GuestPost" ADD COLUMN IF NOT EXISTS "eventId" TEXT;

CREATE INDEX IF NOT EXISTS "GuestPost_businessId_idx" ON "GuestPost"("businessId");
CREATE INDEX IF NOT EXISTS "GuestPost_eventId_idx" ON "GuestPost"("eventId");

ALTER TABLE "GuestPost"
  ADD CONSTRAINT "GuestPost_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "GuestPost"
  ADD CONSTRAINT "GuestPost_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;
