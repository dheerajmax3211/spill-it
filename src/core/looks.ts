import { ACCESSORIES, COLOURS, type Look } from "@/contract/api";

/** A combination nobody has, preferring a colour and an accessory that are least used. */
export function suggestLook(taken: readonly Look[], random: () => number = Math.random): Look {
  const used = new Set(taken.map((l) => `${l.colour}-${l.accessory}`));
  const count = (key: keyof Look, value: string) => taken.filter((l) => l[key] === value).length;
  const free = COLOURS.flatMap((colour) => ACCESSORIES.map((accessory) => ({ colour, accessory })))
    .filter((l) => !used.has(`${l.colour}-${l.accessory}`))
    .map((look) => ({ look, weight: count("colour", look.colour) + count("accessory", look.accessory), tie: random() }))
    .sort((a, b) => a.weight - b.weight || a.tie - b.tie);
  // 64 combinations and at most 20 members, so there is always one.
  return free[0]?.look ?? { colour: COLOURS[0], accessory: ACCESSORIES[0] };
}
