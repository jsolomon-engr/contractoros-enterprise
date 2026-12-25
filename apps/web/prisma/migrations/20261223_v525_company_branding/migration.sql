-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "accountStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "logoUrl" TEXT,
ADD COLUMN     "primaryColor" TEXT NOT NULL DEFAULT '#2563EB',
ADD COLUMN     "subscriptionPlan" TEXT NOT NULL DEFAULT 'TRIAL',
ADD COLUMN     "websiteTitle" TEXT;
