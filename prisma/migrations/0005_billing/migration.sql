-- Links an organization to its customer record in Stripe.
ALTER TABLE "Organization" ADD COLUMN "stripeCustomerId" TEXT;
CREATE UNIQUE INDEX "Organization_stripeCustomerId_key" ON "Organization"("stripeCustomerId");
