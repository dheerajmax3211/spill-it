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
  them: "Dheeraj’s salary just landed. What does Dheeraj buy first?",
  options: ["Food, obviously", "Something for the gadget shelf", "A trip booking", "Nothing. Saving it."],
};
export const salaryForVisitor = salary;

export const sunday: QuestionView = {
  id: "q2",
  you: "You have a totally free Sunday. What really happens?",
  them: "Priya has a totally free Sunday. What really happens?",
  options: ["Sleep till noon", "A giant cleaning spree", "Out all day with people", "One show, all day, no shame"],
};

/** The longest name and one of the longest questions a group can have. */
export const longName = who("p6", "Priyadarshini Venkatesan", "record", "bun");
export const longQuestion: QuestionView = {
  id: "q3",
  you: "You're sharing your screen in a meeting. What's the biggest risk?",
  them: "Priyadarshini Venkatesan starts sharing screen in a meeting. What's the biggest risk?",
  options: ["A very telling tab", "A gossip notification pops up", "A chaotic desktop", "No risk, always prepped"],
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
  mediaId: null,
  ...more,
});

export const story = [
  { item: item("s1", priya, "Priya has a totally free Sunday. What really happens?", "Out all day with people"), when: "Yesterday", hasMenu: true },
  { item: item("s2", arjun, "How do Arjun’s phone calls usually end?", "Ten rounds of ‘haan, bye’"), when: "Sunday", hasMenu: true },
  { item: item("s3", riya, "What will Riya happily overpay for?", "Concert tickets"), when: "Saturday", hasMenu: true },
];

export const storyStates = [
  { item: item("s4", sam, "What’s Sam’s movie hall snack?", "Nachos drowned in cheese", { reported: true }), when: "Friday", hasMenu: true },
  { item: item("s5", priya, "Where does Priya hide the good snacks?", "A work drawer", { removed: true, audio: null }), when: "Thursday", hasMenu: false },
  { item: item("s6", arjun, "Someone calls Arjun without texting first. What happens?", "Stare till it stops", { audio: null, text: "Balcony. Door shut. Phone on silent. Do not tell my mother." }), when: "15 December", hasMenu: true },
  { item: item("s7", riya, "What will Riya happily overpay for?", "Good coffee", { outcome: "skipped", audio: null, answer: null }), when: "14 December", hasMenu: false },
  { item: item("s8", sam, "A joke flies right over Sam’s head. What happens?", "Smile and nod", { hidden: true, audio: null }), when: "13 December", hasMenu: false },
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
  ["Your salary just landed. What do you buy first?", 18_000],
  ["What’s your movie hall snack?", 12_000],
  ["How do your phone calls usually end?", 20_000],
  ["Where do you hide the good snacks?", 9_000],
].map(([question, ms], i) => ({ mediaId: `m${i}`, groupName: "College idiots", question: question as string, audio: clip(ms as number) }));
