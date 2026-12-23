-- CreateTable
CREATE TABLE "AccountingPosting" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "postingEvent" TEXT NOT NULL,
    "journalId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccountingPosting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AccountingPosting_journalId_key" ON "AccountingPosting"("journalId");

-- CreateIndex
CREATE INDEX "AccountingPosting_tenantId_createdAt_idx" ON "AccountingPosting"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AccountingPosting_tenantId_sourceType_sourceId_postingEvent_key" ON "AccountingPosting"("tenantId", "sourceType", "sourceId", "postingEvent");
