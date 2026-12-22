import "server-only";
import { z } from "zod";
import { ACCESSORIES, COLOURS, LIMITS } from "@/contract/api";

/** One line of text: trimmed, control characters removed, counted in characters as the database counts. */
export function line(max: number) {
  return z
    .string()
    .transform((s) => s.replace(/[\p{Cc}\s]+/gu, " ").trim())
    .refine((s) => s.length > 0, "Can't be empty.")
    .refine((s) => [...s].length <= max, `At most ${max} characters.`);
}

export const personName = line(LIMITS.nameMax);
export const groupName = line(LIMITS.groupNameMax);
export const colour = z.enum(COLOURS);
export const accessory = z.enum(ACCESSORIES);
export const choice = z.number().int().min(0).max(3);
export const uuid = z.uuid();
/** Players confirm they are 18 or older and accept the terms. */
export const adult = z.literal(true, "You need to be 18 or older.");
