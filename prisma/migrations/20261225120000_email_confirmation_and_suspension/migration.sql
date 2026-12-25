-- AlterEnum
ALTER TYPE "EmailType" ADD VALUE 'SCHOOL_SUSPENDED';
ALTER TYPE "EmailType" ADD VALUE 'SCHOOL_REACTIVATED';

-- AlterEnum
ALTER TYPE "SchoolStatus" ADD VALUE 'SUSPENDED';

-- O login passa a exigir e-mail confirmado. Quem já foi aprovado ou administra a plataforma continua
-- entrando. Os cadastros ainda em análise recebem o link de confirmação na próxima tentativa.
UPDATE "User" SET "emailVerified" = true
WHERE "isPlatformAdmin"
   OR "id" IN (
     SELECT member."userId"
     FROM "SchoolMember" AS member
     JOIN "School" AS school ON school."id" = member."schoolId"
     WHERE school."status" = 'APPROVED'
   );
