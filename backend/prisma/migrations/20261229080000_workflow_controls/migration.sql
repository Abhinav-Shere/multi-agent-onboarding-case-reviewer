-- AlterTable
ALTER TABLE "WorkflowStatus" ADD COLUMN "explanation" TEXT;
ALTER TABLE "WorkflowStatus" ADD COLUMN "finalizedAt" DATETIME;
ALTER TABLE "WorkflowStatus" ADD COLUMN "finalizedBy" TEXT;
ALTER TABLE "WorkflowStatus" ADD COLUMN "mode" TEXT;
ALTER TABLE "WorkflowStatus" ADD COLUMN "recommendation" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "HumanDecision_caseId_key" ON "HumanDecision"("caseId");
