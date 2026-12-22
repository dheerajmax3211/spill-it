"use client";

import { useState } from "react";
import type { Look } from "@/contract/api";
import { Character } from "@/ui/characters/character";
import { Button, TextButton } from "./button";
import { Field } from "./field";
import { BottomSheet } from "./sheet";
import { Notice } from "./states";

/** "Are you sure?" for anything that can't be undone. `typeWord` must be typed first. */
export function ConfirmSheet({
  open,
  look,
  title,
  body,
  confirmLabel,
  keepLabel,
  typeWord,
  busy,
  error,
  initialTyped = "",
  onConfirm,
  onClose,
}: {
  open: boolean;
  look: Look;
  title: string;
  body: string;
  confirmLabel: string;
  keepLabel: string;
  typeWord?: string;
  busy?: boolean;
  error?: string | null;
  initialTyped?: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState(initialTyped);
  const close = () => {
    setTyped("");
    onClose();
  };
  return (
    <BottomSheet open={open} onClose={close} title={title} hideTitle handle={false}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!typeWord || typed === typeWord) onConfirm();
        }}
        className="flex flex-col"
      >
        <div className="mt-2 flex justify-center">
          <Character colour={look.colour} accessory={look.accessory} mood="sad" size={84} />
        </div>
        <p aria-hidden="true" className="mt-3 text-center font-display text-26 font-extrabold leading-tight">
          {title}
        </p>
        <p className="mx-auto mt-3 max-w-[310px] text-center text-14 font-semibold text-muted">{body}</p>
        {typeWord && (
          <Field
            className="mt-4"
            label={`Type ${typeWord} to confirm`}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
          />
        )}
        {error && (
          <div className="mt-3">
            <Notice>{error}</Notice>
          </div>
        )}
        <Button type="submit" kind="danger" className="mt-6" busy={busy} disabled={Boolean(typeWord) && typed !== typeWord}>
          {confirmLabel}
        </Button>
        <TextButton tone="text" className="mt-2" onClick={close}>
          {keepLabel}
        </TextButton>
      </form>
    </BottomSheet>
  );
}
