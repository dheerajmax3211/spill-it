// Sample data matching the design PNGs. Imported by the gallery only, never by a real flow.
import type { BirthdayEntry, GroupSummary, Member, PlayerRef, QuestionView, RoundResult, StoryItem } from "@/contract/api";

const who = (id: string, name: string, colour: PlayerRef["colour"], accessory: PlayerRef["accessory"]): PlayerRef => ({ id, name, colour, accessory });

export const dheeraj = who("p1", "Dheeraj", "accent", "tuft");
export const priya = who("p2", "Priya", "record", "bun");
export const arjun = who("p3", "Arjun", "good", "glasses");
export const riya = who("p4", "Riya", "info", "curls");
export const sam = who("p5", "Sam", "peach", "cap");

export const members: Member[] = [priya, arjun, riya, sam].map((p) => ({ ...p, isHost: false, joinedAt: "2026-08-01T00:00:00Z" }));

export const salary: QuestionView = {
  id: "q1",
  you: "Your salary just landed. What do you buy first?",
  them: "What does Dheeraj buy first on salary day?",
  options: ["Food, obviously", "Something for the gadget shelf", "A trip booking", "Nothing. I save it."],
};
export const salaryForVisitor: QuestionView = { ...salary, options: ["Food, obviously", "Something for the gadget shelf", "A trip booking", "Nothing. Dheeraj saves it."] };

export const sunday: QuestionView = {
  id: "q2",
  you: "A free Sunday with no plans. You will...",
  them: "A free Sunday with no plans. Priya will...",
  options: ["Sleep till noon", "Call home", "Clean everything", "Go out alone"],
};

export const clip = (ms: number) => ({ url: "/dev/no-audio.m4a", durationMs: ms });

export const reveal: RoundResult = {
  roundId: "r1",
  day: "2026-12-22",
  outcome: "revealed",
  spotlight: priya,
  question: sunday,
  answer: 1,
  text: null,
  audio: clip(16_000),
  removed: false,
  hidden: false,
  guesses: [
    { player: arjun, choice: 1, correct: true, total: 8 },
    { player: riya, choice: 1, correct: true, total: 6 },
    { player: dheeraj, choice: 0, correct: false, total: 5 },
    { player: sam, choice: 2, correct: false, total: 3 },
  ],
  postedBy: null,
  nextSpotlight: arjun,
};

const item = (id: string, spotlight: PlayerRef, them: string, picked: string, more: Partial<StoryItem> = {}): StoryItem => ({
  roundId: id,
  day: "2026-12-21",
  spotlight,
  question: { id: `q-${id}`, you: them, them, options: [picked, "B", "C", "D"] },
  outcome: "revealed",
  answer: 0,
  text: null,
  audio: clip(14_000),
  removed: false,
  hidden: false,
  mine: false,
  reported: false,
  ...more,
});

export const story = [
  { item: item("s1", priya, "A free Sunday with no plans", "\"Amma, one ring\""), when: "Yesterday", hasMenu: true },
  { item: item("s2", arjun, "The lie you tell most", "\"Two minutes, da\""), when: "Sunday", hasMenu: true },
  { item: item("s3", riya, "First thing with a crore", "\"I'd faint\""), when: "Saturday", hasMenu: true },
];

export const storyStates = [
  { item: item("s4", sam, "The snack you would defend in court", "Banana chips", { reported: true }), when: "Friday", hasMenu: true },
  { item: item("s5", priya, "Your worst haircut", "The bowl", { removed: true, audio: null }), when: "Thursday", hasMenu: false },
  { item: item("s6", arjun, "Where you hide from calls", "The balcony", { audio: null, text: "Balcony. Door shut. Phone on silent. Do not tell my mother." }), when: "15 December", hasMenu: true },
  { item: item("s7", riya, "What you fake knowing about", "Cricket", { outcome: "skipped", audio: null, answer: null }), when: "14 December", hasMenu: false },
  { item: item("s8", sam, "The app you open first", "Maps", { hidden: true, audio: null }), when: "13 December", hasMenu: false },
];

export const birthdays: BirthdayEntry[] = [
  { player: arjun, day: 28, month: 12, daysAway: 6, canGift: true },
  { player: priya, day: 12, month: 1, daysAway: 21, canGift: false },
  { player: riya, day: 19, month: 4, daysAway: 118, canGift: false },
];

export const groups: GroupSummary[] = [
  { id: "g1", name: "College idiots", streak: 12, token: "8fK2qX", isHost: true, memberCount: 5, spotlight: priya, youAreUp: false },
  { id: "g2", name: "Cousins", streak: 3, token: "9aB3cD", isHost: false, memberCount: 4, spotlight: dheeraj, youAreUp: true },
];

export const recordings = [
  ["What do I buy first on salary day?", 18_000],
  ["The snack I'd defend in court", 12_000],
  ["My worst haircut story", 20_000],
  ["Where I hide from calls", 9_000],
].map(([question, ms], i) => ({ mediaId: `m${i}`, groupName: "College idiots", question: question as string, audio: clip(ms as number) }));
