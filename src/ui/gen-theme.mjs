// Run with: node src/ui/gen-theme.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { themeCss } from "./theme-css.ts";

writeFileSync(new URL("./theme.css", import.meta.url), themeCss());

// The app icon is art too, so it comes from the same tokens.
const c = JSON.parse(readFileSync(new URL("./tokens.json", import.meta.url), "utf8")).color;
writeFileSync(
  new URL("../app/icon.svg", import.meta.url),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="${c.bg}"/>` +
    `<path d="M50 14 C80 14 89 40 89 64 C89 86 74 94 50 94 C26 94 11 86 11 64 C11 40 20 14 50 14 Z" fill="${c.accent}"/>` +
    `<path d="M46 15 C44 4 56 0 62 6 C55 6 53 10 55 15 Z" fill="${c.accent}"/>` +
    `<path d="M27 52 Q35 42 43 52 M57 52 Q65 42 73 52" fill="none" stroke="${c.onAccent}" stroke-width="4.5" stroke-linecap="round"/>` +
    `<path d="M34 63 Q50 90 66 63 Z" fill="${c.onAccent}"/></svg>\n`,
);
