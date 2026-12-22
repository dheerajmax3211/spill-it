import "server-only";
import { z } from "zod";
import { ACCESSORIES, COLOURS, LIMITS } from "@/contract/api";

// Something a reader would see: not only spaces, format marks or the blank "letters" (S10).
const VISIBLE = /[^\p{C}\p{Z}\p{M}\u115F\u1160\u2800\u3164\uFFA0]/u;

/** Text the database can store: no control characters but line breaks. */
export function plain(value: string): string {
  return value.replace(/(?!\n)\p{Cc}/gu, " ");
}

/** One line of text: trimmed, control characters removed, counted in characters as the database counts. */
export function line(max: number) {
  return z
    .string()
    .transform((s) => s.replace(/[\p{Cc}\s]+/gu, " ").trim())
    .refine((s) => VISIBLE.test(s), "Can't be empty.")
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
