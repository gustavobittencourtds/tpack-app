import { z } from "zod";

export const MAX_COMMENT_LENGTH = 2000;

/** De 1,0 a 5,0, com intervalo de 0,1, como proposto no artigo. */
export const scaleValueSchema = z
  .string()
  .regex(/^(?:[1-4](?:\.\d)?|5(?:\.0)?)$/, "Valor fora da escala.");

export const commentSchema = z.string().max(MAX_COMMENT_LENGTH);

export const questionIdSchema = z.string().min(1).max(64);
