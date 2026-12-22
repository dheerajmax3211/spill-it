import "server-only";
import type { GiftRequestResult } from "@/contract/api";
import { daysUntilBirthday, inGiftWindow, nextBirthday, reminderDate } from "@/core/birthdays";
import { addDays, localDate } from "@/core/time";
import { now } from "./clock";
import { db } from "./db";
import { env } from "./env";
import { ApiError } from "./errors";
import { track } from "./events";
import { members, type MemberRow } from "./model";
import type { Player } from "./session";
import { limit } from "./limits";
import { readGroup } from "./views";

/** Another current member with a birthday. Never the caller: they learn nothing about their own (B5). */
async function friend(player: Player, groupId: string, friendId: string) {
  const group = await readGroup(player, groupId);
  const found = (await members(db(), groupId)).find((m) => m.playerId === friendId);
  if (!found || friendId === player.id || found.birthDay === null || found.birthMonth === null) {
    throw new ApiError("NOT_FOUND");
  }
  return { group, friend: found as MemberRow & { birthDay: number; birthMonth: number } };
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/[;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const icsDay = (day: string) => day.replaceAll("-", "");

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** A calendar event 7 days before the birthday, or today if that date has passed. */
export async function reminder(player: Player, groupId: string, friendId: string): Promise<string> {
  const { group, friend: f } = await friend(player, groupId, friendId);
  const today = localDate(now(), group.timezone);
  const date = reminderDate(today, f.birthDay, f.birthMonth);
  const birthday = nextBirthday(today, f.birthDay, f.birthMonth);
  const stamp = now().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  await track(db(), "reminder_added", { playerId: player.id, groupId });
  const summary = `${f.displayName}'s birthday is on ${Number(birthday.slice(8))} ${MONTHS[Number(birthday.slice(5, 7)) - 1]}`;
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Spotlight//Birthdays//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${f.playerId}-${icsDay(birthday)}@spotlight`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDay(date)}`,
    `DTEND;VALUE=DATE:${icsDay(addDays(date, 1))}`,
    `SUMMARY:${icsText(summary)}`,
    `DESCRIPTION:${icsText(`From your Spotlight group ${group.name}.`)}`,
    "TRANSP:TRANSPARENT",
    // 09:00 on the day, whatever the calendar's own default for all-day events.
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    `DESCRIPTION:${icsText(summary)}`,
    "TRIGGER:PT9H",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

/** Records the request and opens a chat with the owner. The app takes no payment (B7). */
export async function requestGift(player: Player, groupId: string, forPlayerId: string): Promise<GiftRequestResult> {
  if (!env.giftsAvailable) throw new ApiError("NOT_FOUND");
  const { group, friend: f } = await friend(player, groupId, forPlayerId);
  const today = localDate(now(), group.timezone);
  if (!inGiftWindow(daysUntilBirthday(today, f.birthDay, f.birthMonth))) {
    throw new ApiError("VALIDATION", "Gifts can be asked for in the 14 days before a birthday.");
  }
  await limit("giftRequest", player.id);
  const sql = db();
  await sql`
    insert into gift_requests (group_id, requester_id, for_player_id, created_at)
    values (${groupId}, ${player.id}, ${forPlayerId}, ${now()})`;
  await track(sql, "gift_requested", { playerId: player.id, groupId });
  const text =
    `Hi! I'd like a Spotlight voice gift for ${f.displayName}, birthday ${f.birthDay} ${MONTHS[f.birthMonth - 1]}. ` +
    `Our group is "${group.name}". I'm ${player.displayName}.`;
  return { whatsappUrl: `https://wa.me/${env.ownerWhatsapp}?text=${encodeURIComponent(text)}` };
}
