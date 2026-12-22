import "server-only";
import { headers } from "next/headers";
import type { PlayerRef } from "@/contract/api";
import { localDate } from "@/core/time";
import { now } from "./clock";
import { db } from "./db";
import { env } from "./env";
import { ApiError } from "./errors";
import { playableTeaser } from "./groups";
import { address, limit } from "./limits";
import { openRound, playerRefs, questionById, questionView, type Group } from "./model";
import { settle } from "./settle";

export interface LinkContent {
  groupName: string;
  timezone: string;
  /** Who is on the spot: today's person, or the host for a new group. */
  spotlight: PlayerRef | null;
  question: string | null;
}

/** What a link preview may show: group, spotlight and question. Never an answer (W5). */
export async function linkContent(token: string): Promise<LinkContent | null> {
  const sql = db();
  const [found] = await sql<Group[]>`select * from groups where invite_token = ${token}`;
  if (!found) return null;
  await settle(found.id);
  const [group] = await sql<Group[]>`select * from groups where invite_token = ${token}`;
  if (!group) return null;
  const round = (await openRound(sql, group.id)) ?? (await playableTeaser(sql, group))?.round ?? null;
  if (!round) return { groupName: group.name, timezone: group.timezone, spotlight: null, question: null };
  const spotlight = (await playerRefs(sql, [round.spotlightId])).get(round.spotlightId)!;
  const question = questionView(await questionById(sql, round.questionId), spotlight.name);
  return { groupName: group.name, timezone: group.timezone, spotlight, question: question.them };
}

export interface LinkPreview {
  title: string;
  description: string;
  image: string;
  url: string;
}

/** For `generateMetadata` on /g/[token]. Null when the link no longer works. */
export async function getLinkPreview(token: string): Promise<LinkPreview | null> {
  // Rendering the page is a link lookup too (X7). Over the limit, the page gets no preview.
  try {
    await limit("linkLookup", address(await headers()));
  } catch (error) {
    if (error instanceof ApiError) return null;
    throw error;
  }
  const content = await linkContent(token);
  if (!content) return null;
  const day = localDate(now(), content.timezone);
  return {
    title: `${content.groupName} on Spotlight`,
    description: content.spotlight
      ? `${content.spotlight.name} is on the spot: ${content.question}`
      : "Your friends answer. You guess.",
    image: `${env.appUrl}/api/og/${token}?d=${day}`,
    url: `${env.appUrl}/g/${token}`,
  };
}
