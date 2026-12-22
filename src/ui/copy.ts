/** Every message that leaves the app, and the teasing that goes with it. Nothing here mentions birthdays or gifts. */

export function listNames(names: string[]): string {
  if (names.length === 0) return "";
  if (names.length === 1) return names[0]!;
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export function groupLink(origin: string, token: string, day?: string): string {
  return `${origin}/g/${token}${day ? `?d=${day}` : ""}`;
}

/** The spotlight's daily post, worded as DESIGN §5 has it. */
export const questionPost = (question: string, link: string) => `I’ve answered. Guess what I picked: ${question} ${link}`;

export const teaserPost = (question: string, link: string) => `${question} Guess the pick, then hear why: ${link}`;

export function revealPost({
  spotlight,
  picked,
  right,
  guesses,
  next,
  link,
}: {
  spotlight: string;
  picked: string;
  right: string[];
  guesses: number;
  next: { name: string; when: string } | null;
  link: string;
}): string {
  // Who got it is named, as in DESIGN §5; only a crowd that all did is summed up.
  const who = right.length === 0 ? "Nobody got it." : right.length === guesses && guesses > 3 ? "Everybody got it." : `${listNames(right)} got it.`;
  const then = next ? ` ${next.when}: ${next.name} is on the spot.` : "";
  return `${spotlight} picked ${picked}${/[.!?]$/.test(picked) ? "" : "."} ${who}${then} ${link}`;
}

export function skippedPost(spotlight: string, next: { name: string; when: string } | null, link: string): string {
  const then = next ? ` ${next.when}: ${next.name} is on the spot. No pressure.` : "";
  return `${spotlight} never showed up.${then} ${link}`;
}

export const pokeGuesser = (names: string[], spotlight: string, link: string) =>
  `${listNames(names)}, we’re waiting on you. Guess what ${spotlight} picked: ${link}`;

export const pokeSpotlight = (name: string, time: string, link: string) => `${name}, you’re on the spot. Answer before ${time}: ${link}`;

export const nudge = (group: string, more: number, link: string) =>
  `${group} needs ${more === 1 ? "1 more friend" : `${more} more friends`} before the show starts. Come on: ${link}`;

export const newLinkMessage = (group: string, url: string) => `${group} has a new link. Play from this one now: ${url}`;

export const seatMessage = (name: string, group: string, url: string) =>
  `${name}, here’s your seat in ${group}. It works once, for 24 hours. Open it in Safari or Chrome: ${url}`;
