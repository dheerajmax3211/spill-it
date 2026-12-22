import { randomInt } from "node:crypto";
import { test as base, expect, type Browser, type BrowserContext, type BrowserContextOptions, type Page, type TestInfo } from "@playwright/test";
import { installDevice, type DeviceOptions, type QaWindow } from "./device";
import { BASE } from "./env";

export { expect };

export interface Shared {
  text: string;
  files: { name: string; type: string; size: number; base64: string }[];
}

const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** One person with one phone: a separate browser context with its own cookies and storage. */
export class Person {
  page!: Page;
  /** What the share sheet was given, oldest first. */
  readonly shares: Shared[] = [];
  /** wa.me addresses opened. Nothing leaves this machine. */
  readonly whatsapp: URL[] = [];
  readonly problems: string[] = [];
  private readonly expected: RegExp[] = [];

  constructor(
    readonly name: string,
    readonly context: BrowserContext,
    readonly device: DeviceOptions,
  ) {}

  /** For a refusal the test provokes on purpose: browsers log every 4xx reply as an error. */
  expectProblem(pattern: RegExp): void {
    this.expected.push(pattern);
  }
  unexpected(): string[] {
    return this.problems.filter((p) => !this.expected.some((e) => e.test(p)));
  }
  lastShare(): Shared {
    const share = this.shares.at(-1);
    if (!share) throw new Error(`${this.name} has not shared anything`);
    return share;
  }
  /** Swaps the phone's share sheet for another kind. */
  async setShare(share: DeviceOptions["share"]): Promise<void> {
    this.device.share = share;
    for (const page of this.context.pages()) await page.evaluate((kind) => void ((window as unknown as QaWindow).qaShareSheet = kind), share);
    await this.setShift(this.device.shift);
  }
  async setShift(shift: number): Promise<void> {
    this.device.shift = shift;
    await this.context.addInitScript(installDevice, { ...this.device });
    for (const page of this.context.pages()) {
      await page.evaluate((value) => void ((window as unknown as QaWindow).qaShift = value), shift).catch(() => undefined);
    }
  }
}

export interface PersonOptions {
  share?: DeviceOptions["share"];
  /** Whether the browser lets the app use the microphone. */
  mic?: boolean;
  /** Another browser than the project's, for playing one browser's clip in the other. */
  browser?: Browser;
  context?: BrowserContextOptions;
}

export class World {
  readonly people: Person[] = [];
  private shift = 0;
  private readonly clocks = new Set([BASE]);
  /**
   * Midnight UTC of this test's "day 0": a random date in the past. Past, because a phone ahead of
   * real time would think its session had run out. Random, because rate limits are counted per
   * hour of this clock, so runs never use up each other's allowance.
   */
  day0 = Date.UTC(2004, 0, 1) + randomInt(0, 7300) * DAY;

  constructor(
    readonly browser: Browser,
    private readonly info: TestInfo,
  ) {}

  async person(name: string, options: PersonOptions = {}): Promise<Person> {
    const browser = options.browser ?? this.browser;
    const webkit = browser.browserType().name() === "webkit";
    const mic = options.mic ?? true;
    const context = await browser.newContext({
      locale: "en-IN",
      timezoneId: "Asia/Kolkata",
      ...options.context,
      permissions: webkit ? [] : [...(mic ? ["microphone"] : []), "clipboard-read", "clipboard-write"],
    });
    const person = new Person(name, context, { shift: this.shift, share: options.share ?? "files", toneMic: webkit && mic });
    await context.exposeBinding("qaShare", (_, data: { text?: string; files: Shared["files"] }) => {
      person.shares.push({ text: data.text ?? "", files: data.files });
    });
    await context.exposeBinding("qaViolation", (_, what: string) => {
      person.problems.push(`CSP: ${what}`);
    });
    await context.addInitScript(installDevice, { ...person.device });
    await context.route(/^https:\/\/wa\.me\//, (route) => {
      person.whatsapp.push(new URL(route.request().url()));
      return route.fulfill({ contentType: "text/html", body: "<title>WhatsApp</title><h1>WhatsApp</h1>" });
    });
    context.on("page", (page) => this.watch(person, page));
    person.page = await context.newPage();
    this.people.push(person);
    return person;
  }

  private watch(person: Person, page: Page): void {
    page.on("console", (message) => {
      if (message.type() === "error") person.problems.push(`console: ${message.text()} (${message.location().url})`);
    });
    page.on("pageerror", (error) => person.problems.push(`uncaught: ${error.stack ?? error.message}`));
    page.on("response", (response) => {
      if (response.status() >= 500) person.problems.push(`server: ${response.status()} ${response.url()}`);
    });
  }

  // ---- time ----

  /** For rules about particular dates: makes day 0 this date. */
  from(day: string): void {
    this.day0 = Date.parse(`${day}T00:00:00Z`);
  }
  /** The date `n` days after this test's day 0, as YYYY-MM-DD. */
  date(n: number): string {
    return isoDay(this.day0 + n * DAY);
  }
  dayMonth(n: number): { day: number; month: number } {
    const [, month, day] = this.date(n).split("-").map(Number);
    return { day: day!, month: month! };
  }
  /** Moves everyone to a wall-clock time in the group's timezone (India unless given). */
  async at(day: number, time: string, offset = "+05:30"): Promise<void> {
    await this.setNow(`${this.date(day)}T${time.length === 5 ? `${time}:00` : time}${offset}`);
  }
  async setNow(iso: string): Promise<void> {
    for (const server of this.clocks) await this.setClock(server, { now: new Date(iso).toISOString() });
    this.shift = new Date(iso).getTime() - Date.now();
    for (const person of this.people) await person.setShift(this.shift);
  }
  /** A second server shares the database but has a clock of its own. */
  async alsoRun(server: string): Promise<void> {
    this.clocks.add(server);
    await this.setClock(server, { now: new Date(Date.now() + this.shift).toISOString() });
  }
  private async setClock(server: string, body: object): Promise<void> {
    const reply = await fetch(`${server}/api/test/clock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!reply.ok) throw new Error(`The test clock refused: ${reply.status} ${await reply.text()}`);
  }

  async finish(): Promise<void> {
    const failed = this.info.status !== this.info.expectedStatus;
    for (const person of this.people) {
      if (failed) {
        for (const page of person.context.pages()) {
          const shot = await page.screenshot({ timeout: 5000 }).catch(() => null);
          if (shot) await this.info.attach(`${person.name} at ${page.url()}`, { body: shot, contentType: "image/png" });
        }
      }
      await person.context.close().catch(() => undefined);
    }
    for (const server of this.clocks) await this.setClock(server, { reset: true }).catch(() => undefined);
  }
}

export const test = base.extend<{ world: World }>({
  world: async ({ browser }, provide, info) => {
    const world = new World(browser, info);
    await provide(world);
    const problems = world.people.flatMap((p) => p.unexpected().map((text) => `${p.name}: ${text}`));
    await world.finish();
    // Every test is also a check for console errors, uncaught exceptions, 5xx replies and CSP violations.
    expect.soft(problems, "browser problems nobody provoked").toEqual([]);
  },
});
