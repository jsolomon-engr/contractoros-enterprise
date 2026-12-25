-- Additive v5.26 paid-term table. No existing tenant rows are changed.
CREATE TABLE "SubscriptionTerm" (
 "id" TEXT NOT NULL,
 "tenantId" TEXT NOT NULL,
 "plan" TEXT NOT NULL,
 "startsAt" TIMESTAMP(3) NOT NULL,
 "expiresAt" TIMESTAMP(3) NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'ACTIVE',
 "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "SubscriptionTerm_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SubscriptionTerm_tenantId_key" ON "SubscriptionTerm"("tenantId");
ALTER TABLE "SubscriptionTerm" ADD CONSTRAINT "SubscriptionTerm_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
