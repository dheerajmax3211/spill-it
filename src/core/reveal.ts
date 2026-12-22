/** Early reveal: answered, every expected guesser has guessed, and there are at least 2 guesses. */
export function shouldRevealEarly(input: {
  answered: boolean;
  expectedGuesserIds: readonly string[];
  guesserIds: readonly string[];
}): boolean {
  const { answered, expectedGuesserIds, guesserIds } = input;
  return answered && guesserIds.length >= 2 && expectedGuesserIds.every((id) => guesserIds.includes(id));
}
