/** Calendar days are "YYYY-MM-DD" strings. Instants are Dates. */
export type Day = string;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timezone: string): Intl.DateTimeFormat {
  let f = formatters.get(timezone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timezone, f);
  }
  return f;
}

/** The wall-clock reading in a timezone, expressed as if it were UTC. */
function wallClock(instant: number, timezone: string): number {
  const parts: Record<string, number> = {};
  for (const p of formatter(timezone).formatToParts(instant)) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  return Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
}

/** A named zone. Offsets like "+05:30" are not accepted: the database reads their sign the other way. */
export function isTimezone(value: string): boolean {
  if (!/^[A-Za-z]/.test(value)) return false;
  try {
    formatter(value);
    return true;
  } catch {
    return false;
  }
}

export function toDay(utc: number): Day {
  return new Date(utc).toISOString().slice(0, 10);
}

/** Midnight UTC of a calendar day, for day arithmetic only. */
function epoch(day: Day): number {
  return Date.parse(`${day}T00:00:00Z`);
}

export function addDays(day: Day, n: number): Day {
  return toDay(epoch(day) + n * 86_400_000);
}

export function daysBetween(from: Day, to: Day): number {
  return Math.round((epoch(to) - epoch(from)) / 86_400_000);
}

export function localDate(instant: Date, timezone: string): Day {
  return toDay(wallClock(instant.getTime(), timezone));
}

/** The instant at which clocks in `timezone` read `hour`:00 on `day`. */
export function zonedTime(day: Day, hour: number, timezone: string): Date {
  const wanted = epoch(day) + hour * 3_600_000;
  const offset = (at: number) => wallClock(at, timezone) - at;
  let result = wanted - offset(wanted);
  // A clock change between the guess and the answer moves the offset; apply the one in force.
  result = wanted - offset(result);
  return new Date(result);
}
