import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * A screen's main action. It sits where the design puts it, and when the screen is too short
 * for that it stays in view: above the tab bar, or at the bottom edge. `bleed` is the side
 * padding of the parent, so what scrolls underneath is hidden edge to edge.
 */
export function Dock({ tabs, className, children }: { tabs?: boolean; className?: string; children: ReactNode }) {
  return (
    <div
      className={cx(
        "sticky z-10 -mx-6 flex shrink-0 flex-col gap-[11px] bg-linear-to-t from-bg from-80% to-transparent px-6 pt-2 has-[p]:bg-bg",
        tabs ? "bottom-(--tabbar)" : "bottom-0 pb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      {children}
    </div>
  );
}
