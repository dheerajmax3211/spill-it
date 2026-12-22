import "server-only";
import type { ErrorCode } from "@/contract/api";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 400,
  RATE_LIMITED: 429,
  ROUND_CLOSED: 409,
  QUESTION_CHANGED: 409,
  SWAP_UNAVAILABLE: 409,
  ALREADY_GUESSED: 409,
  ALREADY_ANSWERED: 409,
  GROUP_FULL: 409,
  ALREADY_MEMBER: 409,
  INVALID_RECEIPT: 400,
  SEAT_LINK_INVALID: 410,
  BAD_AUDIO: 400,
  SERVER: 500,
};

const MESSAGES: Record<ErrorCode, string> = {
  UNAUTHENTICATED: "Join a group first.",
  FORBIDDEN: "That isn't yours to do.",
  NOT_FOUND: "We couldn't find that.",
  VALIDATION: "Something in that didn't look right.",
  RATE_LIMITED: "Too many tries. Give it a little while.",
  ROUND_CLOSED: "That round has closed.",
  QUESTION_CHANGED: "The question was swapped. Have another look.",
  SWAP_UNAVAILABLE: "The question can't be swapped now.",
  ALREADY_GUESSED: "You've already guessed.",
  ALREADY_ANSWERED: "You've already answered.",
  GROUP_FULL: "This group is full.",
  ALREADY_MEMBER: "You're already in this group.",
  INVALID_RECEIPT: "That guess couldn't be checked. Open the group link again.",
  SEAT_LINK_INVALID: "This seat link has been used or has expired. Ask your host for a new one.",
  BAD_AUDIO: "That recording didn't work. Try again.",
  SERVER: "Something went wrong on our side. Try again.",
};

export class ApiError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string = MESSAGES[code],
  ) {
    super(message);
    this.status = STATUS[code];
  }
}
