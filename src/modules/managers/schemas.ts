import { z } from "zod";
import { emailSchema, newPasswordFields, passwordsMatch } from "@/modules/auth/schemas";
import { personNameSchema } from "@/modules/schools/schemas";

/** O nome do campo é próprio porque "Minha conta" já tem um campo "email". */
export const inviteEmailSchema = z.object({ inviteEmail: emailSchema });

export const newManagerSchema = z
  .object({ name: personNameSchema, ...newPasswordFields })
  .refine(...passwordsMatch);

export const idSchema = z.string().min(1).max(64);

export interface NewManagerAccount {
  name: string;
  password: string;
}
