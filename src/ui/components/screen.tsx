import type { ReactNode } from "react";
import { cx } from "./cx";

/**
 * The one mobile layout: a centred column that fills the screen. `footer` stays at the bottom
 * (tab bar); content that does not fit scrolls.
 */
export function Screen({ children, footer, className }: { children: ReactNode; footer?: ReactNode; className?: string }) {
  return (
    <div className="app-column relative isolate flex min-h-dvh flex-col overflow-x-clip">
      <main className={cx("flex flex-1 flex-col", !footer && "pb-[max(env(safe-area-inset-bottom),var(--spacing-4))]", className)}>{children}</main>
      {footer}
    </div>
  );
}
