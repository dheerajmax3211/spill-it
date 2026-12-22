export interface MemberSince {
  playerId: string;
  joinedAt: Date;
}

export interface FinishedRound {
  createdAt: Date;
  /** Everyone who guessed, plus the spotlight if they answered. */
  playedIds: readonly string[];
}

const ACTIVE_ROUNDS = 3;

/**
 * The spotlight, plus every other active member who was in the group when guessing opened.
 * Active: joined within the last 3 rounds, or played in at least 1 of the last 3 finished ones.
 */
export function expectedPlayers(input: {
  members: readonly MemberSince[];
  spotlightId: string;
  opensAt: Date;
  finished: readonly FinishedRound[];
}): string[] {
  const { members, spotlightId, opensAt, finished } = input;
  const recent = [...finished]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, ACTIVE_ROUNDS);
  const oldest = recent[recent.length - 1];
  const active = (m: MemberSince) =>
    recent.length < ACTIVE_ROUNDS || m.joinedAt >= oldest!.createdAt || recent.some((r) => r.playedIds.includes(m.playerId));
  const others = members.filter((m) => m.playerId !== spotlightId && m.joinedAt <= opensAt && active(m));
  return [spotlightId, ...others.map((m) => m.playerId)];
}
