import tokens from "./tokens.json" with { type: "json" };

const SIZES = [12, 13, 14, 15, 16, 17, 18, 19, 22, 24, 25, 26, 27, 28, 30, 32, 34, 36, 38, 40, 52];

/*
 * A name here makes utilities with every prefix, so none may be a CSS word: a "block" height
 * would also turn every `inline-block` into an inline size.
 */

/** Spacing and type follow the reader's text size, as Tailwind's own scale does. */
const rem = (px: number) => `${px / 16}rem`;

/**
 * Builds the Tailwind theme from tokens.json. `theme.css` must equal this output (theme.test.ts).
 *
 * `radius` and `space` are the design's tokens. The design also draws values it has no token
 * for; each is named here once (`radiusDrawn`, `spaceDrawn`, `height`, `measure`).
 */
export function themeCss(): string {
  const colours = { ...tokens.color, ...Object.fromEntries(Object.entries(tokens.art).map(([k, v]) => [`art-${k}`, v])) };
  const lines = [
    "/* Generated from tokens.json by `node src/ui/gen-theme.mjs`. Do not edit by hand. */",
    "@theme static {",
    "  --color-*: initial;",
    ...Object.entries(colours).map(([name, hex]) => `  --color-${name}: ${hex};`),
    "",
    `  --font-display: "${tokens.font.display}", ui-rounded, system-ui, sans-serif;`,
    `  --font-body: "${tokens.font.body}", system-ui, sans-serif;`,
    "",
    "  --radius-*: initial;",
    ...Object.entries({ ...tokens.radius, ...tokens.radiusDrawn }).map(([name, px]) => `  --radius-${name}: ${px}px;`),
    "",
    "  /* The design's spacing steps, under Tailwind's numbers (mt-4 is 16px). */",
    `  --spacing: ${rem(tokens.space[0]!)};`,
    ...tokens.space.map((px) => `  --spacing-${px / tokens.space[0]!}: ${rem(px)};`),
    "  /* Drawn in the design, with no token: named by size in px (mt-d18). */",
    ...tokens.spaceDrawn.map((px) => `  --spacing-d${px}: ${rem(px)};`),
    "  /* The solid edge a button presses into. */",
    `  --spacing-lip: ${tokens.edge}px;`,
    "  /* Heights used by more than one element, and widths of running text. */",
    ...Object.entries(tokens.height).map(([name, px]) => `  --spacing-${name}: ${px}px;`),
    ...Object.entries(tokens.measure).map(([name, px]) => `  --container-${name}: ${px}px;`),
    "",
    ...SIZES.map((px) => `  --text-${px}: ${rem(px)};`),
    "}",
    "",
    "/* The hairline round cards, rows and fields. */",
    "@utility border-hair {",
    "  border-style: var(--tw-border-style);",
    `  border-width: ${tokens.border}px;`,
    "}",
    "@utility border-t-hair {",
    "  border-top-style: var(--tw-border-style);",
    `  border-top-width: ${tokens.border}px;`,
    "}",
    "",
  ];
  return lines.join("\n");
}
