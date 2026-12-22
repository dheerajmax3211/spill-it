// Kept apart from limits.ts so that tests can read the numbers.
const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;

// Friends often share one address (home Wi-Fi, mobile carrier), so address limits are generous.
export const LIMIT_RULES = {
  create: { max: 20, windowSeconds: HOUR },
  linkLookup: { max: 120, windowSeconds: MINUTE },
  teaserGuess: { max: 60, windowSeconds: HOUR },
  join: { max: 60, windowSeconds: HOUR },
  upload: { max: 30, windowSeconds: HOUR },
  convert: { max: 60, windowSeconds: HOUR },
  report: { max: 20, windowSeconds: HOUR },
  seatClaim: { max: 30, windowSeconds: HOUR },
  emailRelease: { max: 60, windowSeconds: HOUR },
  giftRequest: { max: 5, windowSeconds: DAY },
  events: { max: 200, windowSeconds: MINUTE },
} as const;

export type LimitName = keyof typeof LIMIT_RULES;

