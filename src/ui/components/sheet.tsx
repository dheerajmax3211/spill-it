"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/**
 * A bottom sheet built on <dialog>, so focus is trapped and Escape closes it.
 * Focus goes back to where it was when it closes.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  hideTitle,
  handle = true,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  hideTitle?: boolean;
  handle?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && dialog && !dialog.open) {
      dialog.showModal();
      dialog.focus();
    }
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="sheet-in outline-none! fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-sheet bg-surface p-0 text-text backdrop:bg-art-scrim/72"
    >
      <div className="px-6 pb-[max(env(safe-area-inset-bottom),var(--spacing-d20))] pt-d14">
        {handle && <div aria-hidden="true" className="mx-auto mb-d14 h-[5px] w-10 rounded-full bg-line" />}
        <h2 id={id} className={hideTitle ? "sr-only" : "mb-4 text-24"}>
          {title}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
