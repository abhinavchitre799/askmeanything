-- Email verification. Accounts created before it existed count as verified.
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
UPDATE "User" SET "emailVerifiedAt" = CURRENT_TIMESTAMP;

-- "free", "basic" or "enterprise" (see PLANS in lib/usage.ts).
ALTER TABLE "Organization" ADD COLUMN "plan" TEXT NOT NULL DEFAULT 'free';

-- Monthly usage per organization. Kept apart from projects so that deleting
-- and re-adding a website doesn't reset it.
CREATE TABLE "Usage" (
    "organizationId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "questions" INTEGER NOT NULL DEFAULT 0,
    "crawls" INTEGER NOT NULL DEFAULT 0,
    "uploads" INTEGER NOT NULL DEFAULT 0,
    "fairUseWarned" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Usage_pkey" PRIMARY KEY ("organizationId", "month"),
    CONSTRAINT "Usage_organizationId_fkey" FOREIGN KEY ("organizationId")
        REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
