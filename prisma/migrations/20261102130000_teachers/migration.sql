-- CreateEnum
CREATE TYPE "TeacherArea" AS ENUM ('LANGUAGES', 'MATHEMATICS', 'NATURAL_SCIENCES', 'HUMAN_SCIENCES', 'COMPUTING', 'TECHNICAL_EDUCATION', 'OTHER');

-- CreateEnum
CREATE TYPE "TeachingStage" AS ENUM ('EARLY_CHILDHOOD', 'ELEMENTARY_EARLY', 'ELEMENTARY_LATE', 'HIGH_SCHOOL', 'TECHNICAL', 'HIGHER_EDUCATION', 'ADULT_EDUCATION', 'OTHER');

-- CreateTable
CREATE TABLE "Teacher" (
    "id" TEXT NOT NULL,
    "schoolId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "area" "TeacherArea",
    "stage" "TeachingStage",
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Teacher_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Teacher_schoolId_archivedAt_name_idx" ON "Teacher"("schoolId", "archivedAt", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Teacher_schoolId_email_key" ON "Teacher"("schoolId", "email");

-- CreateIndex
CREATE UNIQUE INDEX "Teacher_id_schoolId_key" ON "Teacher"("id", "schoolId");

-- AddForeignKey
ALTER TABLE "Teacher" ADD CONSTRAINT "Teacher_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;
