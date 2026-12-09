-- Christmas Home Decorating Contest tables.
-- Run once on the production Postgres (idempotent). Requires the existing "Status" enum.
-- Policy: rows publish immediately (status default 'APPROVED'); the unique
-- addressKey is the only submission gate (one entry per house).
BEGIN;

CREATE TABLE IF NOT EXISTS "ChristmasEntry" (
  "id"              text PRIMARY KEY NOT NULL,
  "displayName"     text,
  "tagline"         text,
  "description"     text,
  "category"        text,
  "contactName"     text,
  "contactEmail"    text,
  "contactPhone"    text,
  "streetAddress"   text NOT NULL,
  "city"            text NOT NULL DEFAULT 'Moreno Valley',
  "zip"             text,
  "addressKey"      text NOT NULL,
  "latitude"        double precision,
  "longitude"       double precision,
  "showExactAddress" boolean NOT NULL DEFAULT false,
  "publicLatitude"  double precision,
  "publicLongitude" double precision,
  "locationLabel"   text,
  "photoUrls"       text[] NOT NULL DEFAULT ARRAY[]::text[],
  "status"          "Status" NOT NULL DEFAULT 'APPROVED',
  "rejectionReason" text,
  "ipHash"          text,
  "createdAt"       timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "approvedAt"      timestamp(3),
  "updatedAt"       timestamp(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ChristmasEntry_addressKey_key" ON "ChristmasEntry" ("addressKey");
CREATE INDEX IF NOT EXISTS "ChristmasEntry_status_idx" ON "ChristmasEntry" ("status");
CREATE INDEX IF NOT EXISTS "ChristmasEntry_createdAt_idx" ON "ChristmasEntry" ("createdAt" DESC);

CREATE TABLE IF NOT EXISTS "ChristmasVote" (
  "id"        text PRIMARY KEY NOT NULL,
  "entryId"   text NOT NULL,
  "ipHash"    text NOT NULL,
  "deviceId"  text NOT NULL,
  "createdAt" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ChristmasVote_entryId_fkey" FOREIGN KEY ("entryId")
    REFERENCES "ChristmasEntry"("id") ON UPDATE CASCADE ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS "ChristmasVote_entryId_idx" ON "ChristmasVote" ("entryId");
CREATE UNIQUE INDEX IF NOT EXISTS "ChristmasVote_entryId_ipHash_key" ON "ChristmasVote" ("entryId", "ipHash");
CREATE UNIQUE INDEX IF NOT EXISTS "ChristmasVote_entryId_deviceId_key" ON "ChristmasVote" ("entryId", "deviceId");

COMMIT;
