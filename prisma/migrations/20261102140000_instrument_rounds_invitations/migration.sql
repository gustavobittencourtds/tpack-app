-- CreateEnum
CREATE TYPE "SectionKind" AS ENUM ('CONSTRUCT', 'COMPLEMENTARY', 'CLOSING');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('SCALE', 'TEXT');

-- CreateEnum
CREATE TYPE "RoundStatus" AS ENUM ('DRAFT', 'OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('NOT_SENT', 'PENDING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'SUPERSEDED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "EmailType" ADD VALUE 'ROUND_INVITATION';
ALTER TYPE "EmailType" ADD VALUE 'ROUND_REMINDER';

-- AlterTable
ALTER TABLE "School" ADD COLUMN     "lastRoundNumber" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "EmailOutbox" ADD COLUMN     "invitationId" TEXT;

-- CreateTable
CREATE TABLE "Instrument" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "intro" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Instrument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InstrumentSection" (
    "id" TEXT NOT NULL,
    "instrumentId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "SectionKind" NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "InstrumentSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" TEXT NOT NULL,
    "sectionId" TEXT NOT NULL,
    "type" "QuestionType" NOT NULL,
    "text" TEXT NOT NULL,
    "note" TEXT,
    "position" INTEGER NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Round" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "instrumentId" TEXT NOT NULL,
    "number" INTEGER,
    "title" TEXT,
    "status" "RoundStatus" NOT NULL DEFAULT 'DRAFT',
    "closesAt" TIMESTAMP(3) NOT NULL,
    "inviteMessage" TEXT,
    "createdById" TEXT,
    "openedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "lastReminderAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Round_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "teacherId" TEXT,
    "area" "TeacherArea",
    "stage" "TeachingStage",
    "tokenVersion" INTEGER NOT NULL DEFAULT 1,
    "deliveryStatus" "DeliveryStatus" NOT NULL DEFAULT 'NOT_SENT',
    "lastSentAt" TIMESTAMP(3),
    "lastReminderAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "reopenedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Submission" (
    "id" TEXT NOT NULL,
    "invitationId" TEXT NOT NULL,
    "status" "SubmissionStatus" NOT NULL DEFAULT 'DRAFT',
    "consentAt" TIMESTAMP(3),
    "consentVersion" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "submittedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Submission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Answer" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "scaleValue" DECIMAL(2,1),
    "textValue" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Answer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Instrument_key_key" ON "Instrument"("key");

-- CreateIndex
CREATE UNIQUE INDEX "InstrumentSection_instrumentId_key_key" ON "InstrumentSection"("instrumentId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "InstrumentSection_instrumentId_position_key" ON "InstrumentSection"("instrumentId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "Question_sectionId_position_key" ON "Question"("sectionId", "position");

-- CreateIndex
CREATE INDEX "Round_schoolId_status_idx" ON "Round"("schoolId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Round_schoolId_number_key" ON "Round"("schoolId", "number");

-- CreateIndex
CREATE UNIQUE INDEX "Round_id_schoolId_key" ON "Round"("id", "schoolId");

-- CreateIndex
CREATE INDEX "Invitation_teacherId_idx" ON "Invitation"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "Invitation_roundId_teacherId_key" ON "Invitation"("roundId", "teacherId");

-- CreateIndex
CREATE INDEX "Submission_invitationId_status_idx" ON "Submission"("invitationId", "status");

-- CreateIndex
CREATE INDEX "Answer_questionId_idx" ON "Answer"("questionId");

-- CreateIndex
CREATE UNIQUE INDEX "Answer_submissionId_questionId_key" ON "Answer"("submissionId", "questionId");

-- CreateIndex
CREATE INDEX "EmailOutbox_invitationId_idx" ON "EmailOutbox"("invitationId");

-- AddForeignKey
ALTER TABLE "InstrumentSection" ADD CONSTRAINT "InstrumentSection_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "Instrument"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Question" ADD CONSTRAINT "Question_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "InstrumentSection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Round" ADD CONSTRAINT "Round_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Round" ADD CONSTRAINT "Round_instrumentId_fkey" FOREIGN KEY ("instrumentId") REFERENCES "Instrument"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Round" ADD CONSTRAINT "Round_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_roundId_schoolId_fkey" FOREIGN KEY ("roundId", "schoolId") REFERENCES "Round"("id", "schoolId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_teacherId_schoolId_fkey" FOREIGN KEY ("teacherId", "schoolId") REFERENCES "Teacher"("id", "schoolId") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Submission" ADD CONSTRAINT "Submission_invitationId_fkey" FOREIGN KEY ("invitationId") REFERENCES "Invitation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "Question"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailOutbox" ADD CONSTRAINT "EmailOutbox_invitationId_fkey" FOREIGN KEY ("invitationId") REFERENCES "Invitation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Regras que o schema do Prisma não consegue expressar.
ALTER TABLE "Answer" ADD CONSTRAINT "Answer_scaleValue_range"
  CHECK ("scaleValue" IS NULL OR ("scaleValue" >= 1.0 AND "scaleValue" <= 5.0));

-- Cada convite tem no máximo um rascunho e uma resposta válida.
CREATE UNIQUE INDEX "Submission_one_draft_per_invitation"
  ON "Submission" ("invitationId") WHERE "status" = 'DRAFT';
CREATE UNIQUE INDEX "Submission_one_submitted_per_invitation"
  ON "Submission" ("invitationId") WHERE "status" = 'SUBMITTED';
