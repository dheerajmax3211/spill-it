/**
 * The HTTP contract between server routes and the browser. Both sides import from here.
 * Change it only additively, and tell the other side.
 */

export const COLOURS = ["accent", "record", "good", "info", "peach", "sky", "pink", "lime"] as const;
export const ACCESSORIES = ["tuft", "bun", "glasses", "curls", "cap", "bow", "headphones", "beanie"] as const;
export const MOODS = ["smile", "laugh", "smug", "shock", "think", "sleep", "sad", "wink"] as const;
export type Colour = (typeof COLOURS)[number];
export type Accessory = (typeof ACCESSORIES)[number];
export type Mood = (typeof MOODS)[number];

export const LIMITS = {
  nameMax: 24,
  groupNameMax: 32,
  textAnswerMax: 200,
  minAudioMs: 1_000,
  maxAudioMs: 20_000,
  maxAudioBytes: 2 * 1024 * 1024,
  maxMembers: 20,
  minMembers: 3,
  revealHourMin: 18,
  revealHourMax: 23,
  revealHourDefault: 21,
} as const;

export type ErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "RATE_LIMITED"
  | "ROUND_CLOSED"
  | "QUESTION_CHANGED"
  | "SWAP_UNAVAILABLE"
  | "ALREADY_GUESSED"
  | "ALREADY_ANSWERED"
  | "GROUP_FULL"
  | "ALREADY_MEMBER"
  | "INVALID_RECEIPT"
  | "SEAT_LINK_INVALID"
  | "BAD_AUDIO"
  | "SERVER";

export interface ApiErrorBody {
  error: { code: ErrorCode; message: string };
}

export interface Look {
  colour: Colour;
  accessory: Accessory;
}
export interface PlayerRef extends Look {
  id: string;
  name: string;
}
export interface Member extends PlayerRef {
  isHost: boolean;
  joinedAt: string;
}
export interface Clip {
  /** Signed URL, expires in 10 minutes. */
  url: string;
  durationMs: number;
}
/** `you` is second person for the spotlight; `them` already has the spotlight's name filled in. Options are person-neutral. */
export interface QuestionView {
  id: string;
  you: string;
  them: string;
  options: string[];
}

// ---- GET /api/g/:token  (no session needed) ----
export interface LinkInfo {
  groupId: string;
  groupName: string;
  memberCount: number;
  full: boolean;
  viewer: "member" | "visitor";
  host: PlayerRef;
  /** null when the teaser was deleted or never made. Never contains the answer. */
  teaser: { roundId: string; question: QuestionView } | null;
  /** A combination nobody in the group has, for a new joiner. */
  suggestedLook: Look;
}

// ---- POST /api/g/:token/teaser-guess ----
export interface TeaserGuessBody {
  choice: number;
}
export interface TeaserReveal {
  correct: boolean;
  answer: number;
  text: string | null;
  audio: Clip | null;
  receipt: string;
}

// ---- POST /api/g/:token/join  (session) ----
export interface JoinBody {
  name: string;
  colour: Colour;
  accessory: Accessory;
  adult: true;
  receipt?: string;
}
export interface JoinResult {
  groupId: string;
  player: PlayerRef;
}

// ---- POST /api/events  (no session needed) ----
export interface EventBody {
  name: "link_opened" | "poke_tapped";
  token?: string;
  groupId?: string;
  visitorId: string;
}

// ---- POST /api/groups  (session) ----
export interface CreateGroupBody {
  name: string;
  groupName: string;
  colour: Colour;
  accessory: Accessory;
  adult: true;
  timezone: string;
}
export interface CreateGroupResult {
  groupId: string;
  token: string;
  teaser: { roundId: string; question: QuestionView };
}

// ---- GET /api/groups ----
export interface GroupSummary {
  id: string;
  name: string;
  streak: number;
  token: string;
  isHost: boolean;
  memberCount: number;
  spotlight: PlayerRef | null;
  youAreUp: boolean;
}
export interface GroupList {
  groups: GroupSummary[];
}

// ---- GET/PATCH/DELETE /api/me ----
export interface Me extends PlayerRef {
  birthDay: number | null;
  birthMonth: number | null;
  email: string | null;
  recordingCount: number;
}
export interface MeResult {
  player: Me | null;
}
export interface PatchMeBody {
  name?: string;
  colour?: Colour;
  accessory?: Accessory;
  birthDay?: number | null;
  birthMonth?: number | null;
}
export interface DeleteMeBody {
  confirm: "DELETE";
}

// ---- GET /api/groups/:id/today ----
export interface GroupHeader {
  id: string;
  name: string;
  token: string;
  streak: number;
  bestStreak: number;
  isHost: boolean;
  revealHour: number;
  timezone: string;
}
export interface CurrentRound {
  roundId: string;
  /** YYYY-MM-DD in the group's timezone. */
  day: string;
  spotlight: PlayerRef;
  question: QuestionView;
  opensAt: string;
  revealsAt: string;
  isOpen: boolean;
  spotlightAnswered: boolean;
  guessedPlayerIds: string[];
  /** Expected guessers who have not guessed yet. */
  waitingOnIds: string[];
  myGuess: number | null;
  /** Present only for the spotlight. */
  myAnswer: { choice: number; text: string | null; audio: Clip | null } | null;
  canSwap: boolean;
}
export interface GuessResult {
  player: PlayerRef;
  choice: number;
  correct: boolean;
  /** That player's points in this group so far. */
  total: number;
}
export interface RoundResult {
  roundId: string;
  day: string;
  outcome: "revealed" | "skipped";
  spotlight: PlayerRef;
  question: QuestionView;
  answer: number | null;
  text: string | null;
  audio: Clip | null;
  /** The recording was deleted or removed. */
  removed: boolean;
  /** The viewer reported it, so it is hidden from them. */
  hidden: boolean;
  guesses: GuessResult[];
  postedBy: PlayerRef | null;
  nextSpotlight: PlayerRef | null;
}
export interface TodayView {
  group: GroupHeader;
  me: PlayerRef;
  members: Member[];
  /** null while the group has fewer than 3 members. */
  current: CurrentRound | null;
  /** Most recent finished daily round. */
  last: RoundResult | null;
  /** The host's first answer is still missing. */
  teaserPending: { roundId: string; question: QuestionView } | null;
  birthdayBanner: { player: PlayerRef; daysAway: number } | null;
}

// ---- GET /api/groups/:id/story?cursor= ----
export interface StoryItem {
  roundId: string;
  day: string;
  spotlight: PlayerRef;
  question: QuestionView;
  outcome: "revealed" | "skipped";
  answer: number | null;
  text: string | null;
  audio: Clip | null;
  removed: boolean;
  hidden: boolean;
  mine: boolean;
  /** Only ever true in the host's responses. */
  reported: boolean;
  /** The viewer's own recording, for DELETE /api/media/:id. null unless `mine` and still there. */
  mediaId: string | null;
}
export interface Story {
  items: StoryItem[];
  nextCursor: string | null;
  totalClips: number;
  since: string | null;
  isHost: boolean;
}

// ---- GET /api/groups/:id/birthdays ----
export interface BirthdayEntry {
  player: PlayerRef;
  day: number;
  month: number;
  daysAway: number;
  canGift: boolean;
}
export interface Birthdays {
  /** Other members only, soonest first. */
  items: BirthdayEntry[];
  mine: { day: number; month: number } | null;
}
// GET /api/groups/:id/birthdays/:playerId/reminder.ics -> text/calendar
// POST /api/groups/:id/gift-requests
export interface GiftRequestBody {
  forPlayerId: string;
}
export interface GiftRequestResult {
  whatsappUrl: string;
}

// ---- media ----
export interface CreateMediaBody {
  contentType: string;
  bytes: number;
}
export interface CreateMediaResult {
  mediaId: string;
  /** PUT the raw recording here with the same Content-Type. */
  uploadUrl: string;
}
export interface CompleteMediaResult {
  mediaId: string;
  durationMs: number;
}

// ---- rounds ----
export interface SwapResult {
  question: QuestionView;
}
export interface AnswerBody {
  questionId: string;
  choice: number;
  text?: string;
  mediaId?: string;
}
export interface GuessBody {
  questionId: string;
  choice: number;
}
export interface GuessAck {
  revealed: boolean;
}
export interface PostedBody {
  kind: "question" | "reveal";
}
// GET /api/rounds/:id/card.png   POST /api/rounds/:id/report

// ---- recordings ----
export interface Recording {
  mediaId: string;
  groupName: string;
  question: string;
  audio: Clip;
}
export interface Recordings {
  items: Recording[];
}

// ---- seats and host ----
export interface SeatClaimResult {
  groupId: string;
}
export interface PatchGroupBody {
  name?: string;
  revealHour?: number;
}
export interface NewLinkResult {
  token: string;
}
export interface SeatLinkResult {
  url: string;
}
/** Routes with nothing to return send `{ ok: true }`. */
export interface Ok {
  ok: true;
}

// ---- DELETE /api/groups/:id/members/:playerId  (host) ----
/** Removing someone also replaces the group link; the host shares the new one. */
export interface RemoveMemberResult extends Ok {
  token: string;
}

// ---- GET /api/seat/:token  (no session needed; uses one if there is) ----
export interface SeatPreview {
  /** Whose seat the link is for: ask "Are you {name}?" before claiming. */
  name: string;
  groupName: string;
  /** This browser's own second seat in the group, which the claim would remove; else null. */
  replaces: string | null;
  /** False when this browser belongs to someone in their own right: claiming would be refused. */
  canClaim: boolean;
}
// ---- POST /api/seat/:token  (session) ----
export interface SeatClaimBody {
  /** Required when the preview's `replaces` is not null. */
  confirmReplace?: boolean;
}
