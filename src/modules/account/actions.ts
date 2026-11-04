"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { validationErrorState, type ActionState } from "@/lib/action-state";
import { getCurrentSession, requireManager } from "@/lib/auth/guards";
import { updateUserName } from "@/modules/access/service";
import { personNameSchema, schoolNameSchema } from "@/modules/schools/schemas";
import { renameSchool } from "@/modules/schools/service";

const profileSchema = z.object({
  name: personNameSchema,
  schoolName: schoolNameSchema.optional(),
});

export async function updateProfileAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const session = await getCurrentSession();
  if (!session) redirect("/entrar");

  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    schoolName: formData.get("schoolName") ?? undefined,
  });
  if (!parsed.success) return validationErrorState(parsed.error);

  // A escola renomeada é sempre a de quem está logado, nunca uma indicada pelo navegador.
  if (parsed.data.schoolName !== undefined) {
    const manager = await requireManager();
    await renameSchool(manager.schoolId, parsed.data.schoolName);
  }
  await updateUserName(session.user.id, parsed.data.name);

  revalidatePath("/", "layout");
  return { status: "success", message: "Dados salvos." };
}
