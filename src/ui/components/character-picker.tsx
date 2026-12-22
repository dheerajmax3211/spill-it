"use client";

import { useId } from "react";
import { ACCESSORIES, COLOURS, type Look, type Mood } from "@/contract/api";
import { Character } from "@/ui/characters/character";

const COLOUR_NAMES = { accent: "Yellow", record: "Coral", good: "Mint", info: "Violet", peach: "Peach", sky: "Sky", pink: "Pink", lime: "Lime" } as const;

export const lookName = (look: Look) => `${COLOUR_NAMES[look.colour]} with ${look.accessory}`;

/** 8 colours and 8 accessories, as two radio groups so arrow keys work. */
export function CharacterPicker({ value, onChange, mood = "laugh", className }: { value: Look; onChange: (look: Look) => void; mood?: Mood; className?: string }) {
  const id = useId();
  return (
    <div className={`rounded-[24px] border-[1.5px] border-line bg-surface px-2.5 pb-2 pt-1.5 ${className ?? ""}`}>
      <div className="flex justify-center">
        <Character colour={value.colour} accessory={value.accessory} mood={mood} size={96} label={`Your character: ${lookName(value)}`} />
      </div>
      <fieldset className="mt-1">
        <legend className="sr-only">Colour</legend>
        <div className="grid grid-cols-4 justify-items-center min-[360px]:grid-cols-8">
          {COLOURS.map((colour) => (
            <label key={colour} className="relative flex h-11 w-full max-w-11 cursor-pointer items-center justify-center">
              <input
                type="radio"
                name={`${id}-colour`}
                value={colour}
                checked={value.colour === colour}
                onChange={() => onChange({ ...value, colour })}
                className="peer absolute inset-0 cursor-pointer appearance-none rounded-full"
              />
              <span className="sr-only">{COLOUR_NAMES[colour]}</span>
              <span
                aria-hidden="true"
                className="pointer-events-none size-[30px] rounded-full peer-checked:ring-4 peer-checked:ring-text"
                style={{ background: `var(--color-${colour})` }}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-1">
        <legend className="sr-only">Accessory</legend>
        <div className="grid grid-cols-4 gap-1.5">
          {ACCESSORIES.map((accessory) => (
            <label key={accessory} className="relative flex h-[62px] cursor-pointer items-center justify-center">
              <input
                type="radio"
                name={`${id}-accessory`}
                value={accessory}
                checked={value.accessory === accessory}
                onChange={() => onChange({ ...value, accessory })}
                className="peer absolute inset-0 cursor-pointer appearance-none rounded-[16px] border-[1.5px] border-line bg-bg checked:border-accent checked:bg-raised"
              />
              <span className="sr-only">{accessory}</span>
              <Character colour={value.colour} accessory={accessory} size={50} alive={false} className="pointer-events-none relative" />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
