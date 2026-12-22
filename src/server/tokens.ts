import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "./env";

/** 144 random bits, safe in a URL. */
export function newToken(): string {
  return randomBytes(18).toString("base64url");
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("base64url");
}

function mac(value: string): Buffer {
  return createHmac("sha256", env.tokenSecret).update(value).digest();
}

/** For values that must not be stored in the clear, such as an IP address. */
export function fingerprint(value: string): string {
  return mac(`fingerprint:${value}`).toString("base64url").slice(0, 22);
}

export interface Receipt {
  groupId: string;
  roundId: string;
  choice: number;
}

const RECEIPT_DAYS = 7;

export function signReceipt(receipt: Receipt, at: Date): string {
  const payload = Buffer.from(
    JSON.stringify([receipt.groupId, receipt.roundId, receipt.choice, at.getTime() + RECEIPT_DAYS * 86_400_000]),
  ).toString("base64url");
  return `${payload}.${mac(`receipt:${payload}`).toString("base64url")}`;
}

/** The signed contents, or null if it was altered, made up or has expired. */
export function readReceipt(value: string, at: Date): Receipt | null {
  const [payload, signature, ...rest] = value.split(".");
  if (!payload || !signature || rest.length > 0) return null;
  const expected = mac(`receipt:${payload}`);
  const given = Buffer.from(signature, "base64url");
  // Compare the text too: two base64 strings can decode to the same bytes.
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  if (given.toString("base64url") !== signature) return null;
  const [groupId, roundId, choice, expires] = JSON.parse(Buffer.from(payload, "base64url").toString()) as [
    string,
    string,
    number,
    number,
  ];
  return expires > at.getTime() ? { groupId, roundId, choice } : null;
}
