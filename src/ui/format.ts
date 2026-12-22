export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
/** 29 February is a real birthday, so February has 29 days here. */
export const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export const validBirthday = (day: number, month: number) => day >= 1 && day <= (MONTH_DAYS[month - 1] ?? 0);
export const birthdayDate = (day: number, month: number) => `${day} ${MONTHS[month - 1] ?? ""}`;

export const revealTime = (hour: number) => (hour > 12 ? `${hour - 12} pm` : hour === 12 ? "12 pm" : `${hour} am`);

export const daysLeft = (days: number) => (days === 0 ? "Today" : days === 1 ? "1 day" : `${days} days`);

/** YYYY-MM-DD for `now` in the group's timezone. */
export function dayIn(timezone: string, now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

const asUtc = (day: string) => new Date(`${day}T00:00:00Z`);
const between = (from: string, to: string) => Math.round((asUtc(to).getTime() - asUtc(from).getTime()) / 86_400_000);
const weekday = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(asUtc(day));
const dayAndMonth = (day: string) => `${asUtc(day).getUTCDate()} ${MONTHS[asUtc(day).getUTCMonth()]}`;

/** How a past round is dated: "Yesterday", "Sunday", "12 March". */
export function pastDay(day: string, today: string): string {
  const ago = between(day, today);
  if (ago <= 0) return "Today";
  if (ago === 1) return "Yesterday";
  return ago < 7 ? weekday(day) : dayAndMonth(day);
}

/** When the next round is due: "Tomorrow", "Today", "Friday". */
export function nextDay(day: string, today: string): string {
  const ahead = between(today, day);
  if (ahead <= 0) return "Today";
  if (ahead === 1) return "Tomorrow";
  return ahead < 7 ? weekday(day) : dayAndMonth(day);
}

export function sinceMonth(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const month = MONTHS[date.getUTCMonth()] ?? "";
  return date.getUTCFullYear() === now.getUTCFullYear() ? month : `${month} ${date.getUTCFullYear()}`;
}

/** An instant as the group reads a clock: "9 pm", "9:30 pm". */
export function clockIn(timezone: string, iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", minute: "2-digit", hour12: true }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  const minute = part("minute");
  return `${part("hour")}${minute === "00" ? "" : `:${minute}`} ${part("dayPeriod").toLowerCase()}`;
}

/** When guessing opens: "at 8 am", "tomorrow at 8 am", "on Friday at 8 am". */
export function opensPhrase(timezone: string, iso: string, now = new Date()): string {
  const day = nextDay(dayIn(timezone, new Date(iso)), dayIn(timezone, now));
  const at = `at ${clockIn(timezone, iso)}`;
  if (day === "Today") return at;
  if (day === "Tomorrow") return `tomorrow ${at}`;
  return `on ${day} ${at}`;
}
