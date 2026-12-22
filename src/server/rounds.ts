import "server-only";
import { LIMITS, type AnswerBody, type GuessAck, type GuessBody, type PostedBody, type SwapResult } from "@/contract/api";
import { now } from "./clock";
import { db, type Sql } from "./db";
import { ApiError } from "./errors";
import { track } from "./events";
import { deleteMedia } from "./media-store";
import { answerOf, isMember, questionById, questionView, requireHost, roundById, type Group, type Round } from "./model";
import { pickQuestion } from "./questions";
import { requireStillSignedIn, type Player } from "./session";
import { changeGroup } from "./settle";
import { plain } from "./validation";

/**
 * Runs a change to a round, under its group's lock, for a member of that group.
 * Anyone else is told it does not exist.
 */
export async function changeRound<T>(
  player: Player,
  roundId: string,
  work: (tx: Sql, group: Group, round: Round) => Promise<T>,
): Promise<T> {
  const found = await memberRound(db(), player, roundId);
  return changeGroup(found.groupId, async (tx, group) => {
    await requireStillSignedIn(tx, player);
    const round = await memberRound(tx, player, roundId);
    return work(tx, group, round);
  });
}

export async function memberRound(sql: Sql, player: Player, roundId: string): Promise<Round> {
  const round = await roundById(sql, roundId);
  if (!round || !(await isMember(sql, round.groupId, player.id))) throw new ApiError("NOT_FOUND");
  return round;
}

/** A teaser has no reveal time. A daily round closes at its reveal time, settled or not (R13). */
function requireUnfinished(round: Round): void {
  if (round.finishedAt || (round.revealsAt && now() >= round.revealsAt)) throw new ApiError("ROUND_CLOSED");
}

function requireSpotlight(round: Round, player: Player): void {
  if (round.spotlightId !== player.id) throw new ApiError("FORBIDDEN", "Only the person on the spot can do that.");
}

async function hasGuesses(sql: Sql, roundId: string): Promise<boolean> {
  return (await sql`select 1 from guesses where round_id = ${roundId} limit 1`).length > 0;
}

export async function swapQuestion(player: Player, roundId: string): Promise<SwapResult> {
  return changeRound(player, roundId, async (tx, group, round) => {
    requireUnfinished(round);
    requireSpotlight(round, player);
    if (round.swapped || (await answerOf(tx, round.id)) || (await hasGuesses(tx, round.id))) {
      throw new ApiError("SWAP_UNAVAILABLE");
    }
    const questionId = await pickQuestion(tx, group.id, now());
    await tx`
      update rounds set question_id = ${questionId}, swapped_from = ${round.questionId}, swapped = true
      where id = ${round.id}`;
    return { question: questionView(await questionById(tx, questionId), player.displayName) };
  });
}

export async function saveAnswer(player: Player, roundId: string, input: AnswerBody): Promise<{ ok: true }> {
  const text = plain(input.text?.replace(/\r\n/g, "\n") ?? "").trim() || null;
  if ((text === null) === (input.mediaId === undefined)) {
    throw new ApiError("VALIDATION", "Record a voice note or type an answer, one of the two.");
  }
  if (text !== null && [...text].length > LIMITS.textAnswerMax) {
    throw new ApiError("VALIDATION", `At most ${LIMITS.textAnswerMax} characters.`);
  }
  return changeRound(player, roundId, async (tx, group, round) => {
    requireUnfinished(round);
    requireSpotlight(round, player);
    if (await answerOf(tx, round.id)) throw new ApiError("ALREADY_ANSWERED");
    if (input.questionId !== round.questionId) throw new ApiError("QUESTION_CHANGED");
    if (input.mediaId !== undefined) {
      // Only the caller's own finished recording, used once.
      const [media] = await tx`
        select 1 from media m
        where m.id = ${input.mediaId} and m.owner_id = ${player.id} and m.status = 'ready' and m.deleted_at is null
          and not exists (select 1 from answers a where a.media_id = m.id)
        for update`;
      if (!media) throw new ApiError("BAD_AUDIO", "That recording can't be used. Record it again.");
    }
    await tx`
      insert into answers (round_id, choice, text, media_id, created_at)
      values (${round.id}, ${input.choice}, ${text}, ${input.mediaId ?? null}, ${now()})`;
    await track(tx, "answer_saved", {
      playerId: player.id,
      groupId: group.id,
      props: { roundId: round.id, kind: round.kind, voice: input.mediaId !== undefined },
    });
    return { ok: true as const };
  });
}

export async function saveGuess(player: Player, roundId: string, input: GuessBody): Promise<GuessAck> {
  const groupId = await changeRound(player, roundId, async (tx, group, round) => {
    if (round.kind !== "daily") throw new ApiError("VALIDATION", "The first answer is guessed from the group link.");
    requireUnfinished(round);
    if (round.spotlightId === player.id) throw new ApiError("FORBIDDEN", "You can't guess your own answer.");
    if (now() < round.opensAt) throw new ApiError("ROUND_CLOSED", "Guessing opens at 08:00.");
    if (input.questionId !== round.questionId) throw new ApiError("QUESTION_CHANGED");
    const saved = await tx`
      insert into guesses (round_id, player_id, choice, created_at)
      values (${round.id}, ${player.id}, ${input.choice}, ${now()})
      on conflict (round_id, player_id) do nothing returning 1`;
    if (saved.length === 0) throw new ApiError("ALREADY_GUESSED");
    await track(tx, "guess_saved", { playerId: player.id, groupId: group.id, props: { roundId: round.id } });
    return group.id;
  });
  // The change above settled the group, so the round shows whether this guess revealed it.
  const round = await roundById(db(), roundId);
  return { revealed: round?.groupId === groupId && round.finishedAt !== null };
}

/** Records that someone tapped Post. The app cannot know the message was sent. */
export async function recordPost(player: Player, roundId: string, input: PostedBody): Promise<{ ok: true }> {
  return changeRound(player, roundId, async (tx, group, round) => {
    const about = { playerId: player.id, groupId: group.id, props: { roundId: round.id } };
    if (input.kind === "question") {
      requireUnfinished(round);
      requireSpotlight(round, player);
      await track(tx, "question_posted", about);
    } else {
      if (!round.finishedAt) throw new ApiError("VALIDATION", "That round hasn't revealed yet.");
      await tx`
        update rounds set posted_by = ${player.id}, posted_at = ${now()} where id = ${round.id} and posted_by is null`;
      await track(tx, "reveal_posted", about);
    }
    return { ok: true as const };
  });
}

/** Finished rounds and the teaser have clips the group can hear. */
function audible(round: Round): boolean {
  return round.kind === "teaser" || round.finishedAt !== null;
}

export async function reportClip(player: Player, roundId: string): Promise<{ ok: true }> {
  return changeRound(player, roundId, async (tx, _group, round) => {
    const answer = await answerOf(tx, round.id);
    if (!audible(round) || !answer || answer.removedAt) throw new ApiError("NOT_FOUND");
    if (round.spotlightId === player.id) throw new ApiError("VALIDATION", "That one is yours. Delete it instead.");
    await tx`
      insert into reports (reporter_id, round_id, created_at) values (${player.id}, ${round.id}, ${now()})
      on conflict (reporter_id, round_id) do nothing`;
    return { ok: true as const };
  });
}

/** The host, or the person who gave the answer, takes it out of the story for everyone. */
export async function removeClip(player: Player, roundId: string): Promise<{ ok: true }> {
  const found = await roundById(db(), roundId);
  if (!found) throw new ApiError("NOT_FOUND");
  // The author may do this after leaving too: their past answers stay "unless they delete them".
  if (found.spotlightId !== player.id) await memberRound(db(), player, roundId);
  return changeGroup(found.groupId, async (tx, group) => {
    await requireStillSignedIn(tx, player);
    const round = (await roundById(tx, roundId))!;
    if (round.spotlightId !== player.id) {
      await memberRound(tx, player, roundId);
      requireHost(group, player.id);
    }
    const answer = await answerOf(tx, round.id);
    if (!audible(round) || !answer) throw new ApiError("NOT_FOUND");
    await tx`update answers set removed_at = coalesce(removed_at, ${now()}), text = null where round_id = ${round.id}`;
    if (answer.mediaId) await deleteMedia(tx, [answer.mediaId]);
    await tx`update reports set resolved_at = ${now()} where round_id = ${round.id} and resolved_at is null`;
    return { ok: true as const };
  });
}

/** For the result card: the finished round, or 404. */
export async function finishedRound(player: Player, roundId: string): Promise<Round> {
  const round = await memberRound(db(), player, roundId);
  if (round.kind !== "daily" || !round.finishedAt) throw new ApiError("NOT_FOUND");
  return round;
}
