import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { isValidElement, type ReactNode } from "react";
import type { Mood, PlayerRef, RoundResult } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import tokens from "@/ui/tokens.json";
import type { LinkContent } from "./link-preview";

const colour = tokens.color;
const palette: Record<string, string> = {
  ...tokens.color,
  ...Object.fromEntries(Object.entries(tokens.art).map(([name, hex]) => [`art-${name}`, hex])),
};

const SVG_ATTRIBUTES: Record<string, string> = {
  strokeWidth: "stroke-width",
  strokeLinecap: "stroke-linecap",
  strokeLinejoin: "stroke-linejoin",
  viewBox: "viewBox",
};
const DRAWN = new Set(["svg", "g", "path", "circle", "rect", "ellipse"]);

/** The app's own character component, written out as SVG so the card shows the same friend. */
export function toSvg(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(toSvg).join("");
  if (!isValidElement(node)) return "";
  const props = node.props as Record<string, unknown> & { children?: ReactNode };
  if (typeof node.type === "function") return toSvg((node.type as (p: unknown) => ReactNode)(props));
  if (typeof node.type !== "string") return toSvg(props.children); // Fragment
  if (!DRAWN.has(node.type)) return "";
  const attributes: string[] = node.type === "svg" ? ['xmlns="http://www.w3.org/2000/svg"'] : [];
  for (const [name, value] of Object.entries(props)) {
    if (name === "style" && value) {
      for (const [property, v] of Object.entries(value as Record<string, unknown>)) {
        if (property === "fill") attributes.push(`fill="${v}"`);
      }
    } else if (name in SVG_ATTRIBUTES || ["d", "cx", "cy", "r", "rx", "ry", "x", "y", "width", "height", "fill", "stroke"].includes(name)) {
      attributes.push(`${SVG_ATTRIBUTES[name] ?? name}="${String(value)}"`);
    }
  }
  const markup = `<${node.type} ${attributes.join(" ")}>${toSvg(props.children)}</${node.type}>`;
  return markup.replace(/var\(--color-([\w-]+)\)/g, (_, key: string) => palette[key] ?? "#000000");
}

function face(player: PlayerRef, mood: Mood, size: number) {
  const svg = toSvg(<Character colour={player.colour} accessory={player.accessory} mood={mood} size={size} alive={false} />);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`} width={size} height={size} alt="" />
  );
}

/**
 * Text the bundled fonts can draw. Anything else is dropped here, because the image library
 * would otherwise send the missing characters to a font service on the internet.
 */
export function printable(text: string, fallback = "A friend"): string {
  const kept = text.replace(/[^\u0020-\u007e\u00a0-\u024f\u0900-\u097f\u1e00-\u1eff\u2010-\u2027\u20a0-\u20c0]/g, "").trim();
  return kept || fallback;
}

const font = (family: string, file: string) =>
  readFile(join(process.cwd(), "node_modules/@fontsource", family, "files", file));

let fontCache: Promise<{ name: string; data: Buffer; weight: 400 | 700 | 800; style: "normal" }[]> | null = null;

function fonts() {
  return (fontCache ??= Promise.all(
    (
      [
        ["Baloo 2", "baloo-2", "baloo-2-latin-800-normal.woff", 800],
        ["Baloo 2 ext", "baloo-2", "baloo-2-latin-ext-800-normal.woff", 800],
        ["Baloo 2 deva", "baloo-2", "baloo-2-devanagari-800-normal.woff", 800],
        ["Nunito Sans", "nunito-sans", "nunito-sans-latin-700-normal.woff", 700],
        ["Nunito Sans ext", "nunito-sans", "nunito-sans-latin-ext-700-normal.woff", 700],
      ] as const
    ).map(async ([name, family, file, weight]) => ({
      name,
      data: await font(family, file),
      weight,
      style: "normal" as const,
    })),
  ));
}

const DISPLAY = "'Baloo 2', 'Baloo 2 ext', 'Baloo 2 deva'";
const BODY = "'Nunito Sans', 'Nunito Sans ext', 'Baloo 2 deva'";

const sheet = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  width: "100%",
  height: "100%",
  backgroundImage: `linear-gradient(180deg, ${tokens.art.cardTop}, ${tokens.art.cardBottom})`,
  color: colour.onAccent,
  textAlign: "center",
} as const;

const disc = (size: number) =>
  ({
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    width: size,
    height: size,
    borderRadius: size,
    backgroundColor: colour.bg,
  }) as const;

const pill = {
  display: "flex",
  justifyContent: "center",
  borderRadius: 32,
  backgroundColor: colour.onAccent,
  color: colour.accent,
  fontFamily: DISPLAY,
} as const;

/** The 1200×630 picture WhatsApp shows next to a group link. */
export async function previewImage(content: LinkContent): Promise<ImageResponse> {
  const group = printable(content.groupName, "Your group");
  const { spotlight, question } = content;
  return new ImageResponse(
    (
      <div style={{ ...sheet, flexDirection: "row", justifyContent: "space-between", padding: 72, textAlign: "left" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 660, gap: 32 }}>
          <div style={{ display: "flex", fontFamily: BODY, fontSize: 34 }}>{`${group} on Spotlight`}</div>
          <div style={{ display: "flex", fontFamily: DISPLAY, fontSize: question && question.length > 70 ? 54 : 68, lineHeight: 1.1 }}>
            {question ? printable(question, "Guess what they picked") : "Your friends answer. You guess."}
          </div>
          <div style={{ ...pill, alignSelf: "flex-start", fontSize: 36, padding: "14px 40px" }}>
            {spotlight ? `${printable(spotlight.name)} is on the spot` : "Come and play"}
          </div>
        </div>
        <div style={disc(340)}>
          {face(spotlight ?? { id: "", name: "", colour: "accent", accessory: "tuft" }, "smug", 270)}
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await fonts(), headers: { "Cache-Control": "public, max-age=300" } },
  );
}

const list = (names: string[]) =>
  names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

/** Who got it, in words. */
function verdict(result: RoundResult): string {
  const right = result.guesses.filter((g) => g.correct).map((g) => printable(g.player.name));
  if (result.guesses.length === 0) return "Nobody guessed.";
  if (right.length === 0) return "Nobody got it.";
  if (right.length === result.guesses.length) return "Everyone got it.";
  if (right.length > 4) return `${right.length} of ${result.guesses.length} got it.`;
  return `${list(right)} got it.`;
}

/** The 1080×1350 result card a member shares after the reveal. No recording, no birthdays. */
export async function resultImage(result: RoundResult, groupName: string, streak: number): Promise<ImageResponse> {
  const name = printable(result.spotlight.name);
  const skipped = result.outcome === "skipped";
  const picked = result.answer === null ? "" : printable(result.question.options[result.answer] ?? "", "");
  const right = result.guesses.filter((g) => g.correct).slice(0, 8);
  return new ImageResponse(
    (
      <div style={{ ...sheet, justifyContent: "space-between", padding: "72px 72px 56px" }}>
        <div style={{ display: "flex", justifyContent: "center", fontFamily: DISPLAY, fontSize: 60, lineHeight: 1.15 }}>
          {printable(result.question.them, "Today's question")}
        </div>
        <div style={disc(400)}>{face(result.spotlight, skipped ? "sleep" : "laugh", 320)}</div>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 20, width: "100%" }}>
          <div style={{ display: "flex", fontFamily: BODY, fontSize: 40 }}>
            {skipped ? `${name} never showed up.` : `${name} picked`}
          </div>
          {!skipped && <div style={{ ...pill, width: "100%", fontSize: 52, padding: "24px 36px" }}>{picked}</div>}
          {!skipped && <div style={{ display: "flex", fontFamily: BODY, fontSize: 40 }}>{verdict(result)}</div>}
          {right.length > 0 && (
            <div style={{ display: "flex", gap: 16 }}>
              {right.map((g) => (
                <div key={g.player.id} style={disc(104)}>
                  {face(g.player, "laugh", 84)}
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ display: "flex", fontFamily: BODY, fontSize: 32 }}>
          {`${printable(groupName, "Your group")} on Spotlight${streak > 1 ? ` · ${streak} day streak` : ""}`}
        </div>
      </div>
    ),
    { width: 1080, height: 1350, fonts: await fonts(), headers: { "Cache-Control": "private, no-store" } },
  );
}
