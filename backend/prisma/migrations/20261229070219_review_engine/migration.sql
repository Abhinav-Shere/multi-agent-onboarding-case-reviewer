-- AlterTable
ALTER TABLE "Finding" ADD COLUMN "code" TEXT;
ALTER TABLE "Finding" ADD COLUMN "confidence" REAL;

-- AlterTable
ALTER TABLE "OnboardingCase" ADD COLUMN "reviewData" JSONB;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_AgentExecution" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "caseId" TEXT NOT NULL,
    "agent" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'PENDING',
    "startedAt" DATETIME,
    "endedAt" DATETIME,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "confidence" REAL,
    "result" JSONB,
    "error" TEXT,
    CONSTRAINT "AgentExecution_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "OnboardingCase" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_AgentExecution" ("agent", "caseId", "endedAt", "id", "startedAt", "state") SELECT "agent", "caseId", "endedAt", "id", "startedAt", "state" FROM "AgentExecution";
DROP TABLE "AgentExecution";
ALTER TABLE "new_AgentExecution" RENAME TO "AgentExecution";
CREATE INDEX "AgentExecution_caseId_idx" ON "AgentExecution"("caseId");
CREATE UNIQUE INDEX "AgentExecution_id_caseId_key" ON "AgentExecution"("id", "caseId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
