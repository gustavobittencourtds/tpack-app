import { db } from "@/lib/db";

interface ExportRecord {
  schoolId: string;
  userId: string;
  file: string;
  /** De onde saíram os dados: a rodada ou o professor. */
  source: { roundId: string } | { teacherId: string };
}

/** Os arquivos têm dados pessoais: fica registrado quem baixou, o quê e quando. */
export async function recordExport({ schoolId, userId, file, source }: ExportRecord) {
  await db.auditLog.create({
    data: {
      action: "DATA_EXPORTED",
      actorUserId: userId,
      schoolId,
      metadata: { file, ...source },
    },
  });
}
