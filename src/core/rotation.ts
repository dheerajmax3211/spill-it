export interface Turn {
  playerId: string;
  joinedAt: Date;
  lastTurnAt: Date | null;
}

/** Members who never had a turn go first, in joining order; then whoever's turn is oldest. */
export function nextSpotlight(members: readonly Turn[]): string | null {
  const turn = (m: Turn) => m.lastTurnAt?.getTime() ?? -Infinity;
  const [first] = [...members].sort((a, b) => {
    if (turn(a) !== turn(b)) return turn(a) < turn(b) ? -1 : 1;
    return a.joinedAt.getTime() - b.joinedAt.getTime() || a.playerId.localeCompare(b.playerId);
  });
  return first?.playerId ?? null;
}
