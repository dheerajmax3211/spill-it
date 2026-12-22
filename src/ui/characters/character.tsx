import type { CSSProperties, ReactNode } from "react";
import type { Accessory, Colour, Mood } from "@/contract/api";

const BODY = "M50 12 C82 12 92 40 92 66 C92 90 76 98 50 98 C24 98 8 90 8 66 C8 40 18 12 50 12 Z";
const INK = "var(--color-onAccent)";

const art = (name: string) => `var(--color-art-${name})`;

const line = (d: string, width = 4, stroke = INK, key?: string) => (
  <path key={key ?? d} d={d} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);

/** Parts that sit behind the body. */
function behind(accessory: Accessory): ReactNode {
  if (accessory === "bun") return <circle cx={50} cy={9} r={13} style={{ fill: art("bun") }} />;
  if (accessory === "curls") {
    const curls = [
      [22, 30],
      [30, 16],
      [46, 9],
      [63, 11],
      [75, 20],
      [80, 34],
    ] as const;
    return curls.map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={11} style={{ fill: art("curls") }} />);
  }
  return null;
}

/** Parts that sit on top of the body. */
function onTop(accessory: Accessory, body: string): ReactNode {
  switch (accessory) {
    case "tuft":
      return <path d="M46 13 C44 2 56 -2 62 4 C55 4 53 8 55 13 Z" style={{ fill: body }} />;
    case "cap":
      return (
        <g style={{ fill: art("cap") }}>
          <path d="M18 33 C20 6 80 6 82 33 Z" />
          <path d="M70 31 C86 28 96 32 99 37 C88 37 78 36 70 34 Z" />
        </g>
      );
    case "bow":
      return <path d="M62 16 L80 6 L78 26 Z M62 16 L46 6 L48 24 Z" style={{ fill: art("bow") }} />;
    case "headphones":
      return (
        <g>
          {line("M10 52 C6 -2 94 -2 90 52", 7, art("cap"))}
          <rect x={2} y={43} width={13} height={27} rx={6} style={{ fill: art("cap") }} />
          <rect x={85} y={43} width={13} height={27} rx={6} style={{ fill: art("cap") }} />
        </g>
      );
    case "beanie":
      return (
        <g>
          <path d="M18 33 C20 0 80 0 82 33 Z" style={{ fill: art("beanie") }} />
          <rect x={15} y={28} width={70} height={10} rx={5} style={{ fill: art("beanieFold") }} />
          <circle cx={50} cy={8} r={8} style={{ fill: art("beanieFold") }} />
        </g>
      );
    default:
      return null;
  }
}

function eyes(mood: Mood): ReactNode {
  if (mood === "sleep") return [line("M27 50 Q35 57 43 50", 3.5), line("M57 50 Q65 57 73 50", 3.5)];
  if (mood === "laugh") return [line("M27 52 Q35 42 43 52", 3.5), line("M57 52 Q65 42 73 52", 3.5)];
  const r = mood === "shock" ? 10 : 8.5;
  const pupil = mood === "shock" ? 3.4 : 4.6;
  const [dx, dy] = mood === "smug" ? [3, 1] : mood === "think" ? [2, -3] : mood === "sad" ? [0, 3] : [0, 0];
  const eye = (cx: number) => (
    <g key={cx}>
      <circle cx={cx} cy={49} r={r} style={{ fill: art("white") }} />
      <circle cx={cx + dx} cy={49 + dy} r={pupil} style={{ fill: INK }} />
    </g>
  );
  if (mood === "wink") return [eye(35), line("M57 49 Q65 43 73 49", 3.5)];
  return [eye(35), eye(65)];
}

function mouth(mood: Mood): ReactNode {
  switch (mood) {
    case "laugh":
      return (
        <g>
          <path d="M34 65 Q50 92 66 65 Z" style={{ fill: INK }} />
          <path d="M42 77 Q50 72 58 77 Q50 84 42 77 Z" style={{ fill: art("tongue") }} />
        </g>
      );
    case "shock":
      return <ellipse cx={50} cy={74.5} rx={7} ry={8.5} style={{ fill: INK }} />;
    case "smug":
      return line("M40 72 Q55 76 64 65");
    case "sad":
      return line("M39 75 Q50 64 61 75");
    case "think":
      return line("M42 72 L58 70");
    case "sleep":
      return <circle cx={50} cy={73} r={5} style={{ fill: INK }} />;
    default:
      return line("M38 68 Q50 80 62 68");
  }
}

export interface CharacterProps {
  colour: Colour;
  accessory: Accessory;
  mood?: Mood;
  /** Width and height in px. */
  size: number;
  /** The mouth moves while their voice plays. */
  talking?: boolean;
  /** Blink and breathe. Off for tiny chips and pickers. */
  alive?: boolean;
  /** Read out by screen readers. Without it the character is decoration. */
  label?: string;
  className?: string;
  style?: CSSProperties;
}

/** A friend: an original blob in one of 8 colours, with one of 8 accessories, in one of 8 moods. */
export function Character({ colour, accessory, mood = "smile", size, talking = false, alive = size >= 64, label, className, style }: CharacterProps) {
  const body = `var(--color-${colour})`;
  // Friends on one screen should not blink together.
  const offset = -((colour.length * 7 + accessory.length * 13) % 40) / 10;
  const delay = { animationDelay: `${offset}s` };
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      overflow="visible"
      className={`shrink-0 ${className ?? ""}`}
      style={style}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
      data-mood={mood}
      data-look={`${colour}-${accessory}`}
      focusable="false"
    >
      <g className={alive ? "char-body" : undefined} style={alive ? delay : undefined}>
        {behind(accessory)}
        <path d={BODY} style={{ fill: body }} />
        {line("M26 30 C30 22 38 19 44 19", 4, art("white"), "shine")}
        {onTop(accessory, body)}
        <g className={alive && mood !== "laugh" && mood !== "sleep" ? "char-eyes" : undefined} style={alive ? delay : undefined}>
          {eyes(mood)}
        </g>
        {mood === "smug" && [line("M26 40 L44 41", 3), line("M57 37 L73 33", 3)]}
        {accessory === "glasses" &&
          line("M22 49 C22 33 48 33 48 49 C48 65 22 65 22 49 Z M52 49 C52 33 78 33 78 49 C78 65 52 65 52 49 Z M48 46 L52 46", 3)}
        {talking ? (
          <ellipse className="char-talk" cx={50} cy={74} rx={9} ry={9} style={{ fill: INK }} />
        ) : (
          mouth(mood)
        )}
      </g>
    </svg>
  );
}
