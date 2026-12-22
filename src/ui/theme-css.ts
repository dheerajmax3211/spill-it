import tokens from "./tokens.json" with { type: "json" };

const SIZES = [12, 13, 14, 15, 16, 17, 18, 19, 22, 24, 25, 26, 27, 28, 30, 32, 34, 36, 38, 40];

/** Builds the Tailwind theme from tokens.json. `theme.css` must equal this output (theme.test.ts). */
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
    ...Object.entries(tokens.radius).map(([name, px]) => `  --radius-${name}: ${px}px;`),
    "",
    ...SIZES.map((px) => `  --text-${px}: ${px / 16}rem;`),
    "}",
    "",
  ];
  return lines.join("\n");
}
