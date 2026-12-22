import { useEffect, useRef, useState } from "react";

/** The field, or the thing to pick, that a message is about. */
const PROBLEM = '[aria-invalid="true"], [data-problem] button';

/** On screen, with no dock or tab bar over its top or bottom edge. */
export function inView(el: Element) {
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2;
  // Sampled short of the edges: a neighbouring control's touch area may reach a few pixels in.
  return r.top >= 0 && r.bottom <= window.innerHeight && [r.top + 4, r.bottom - 6].every((y) => el.contains(document.elementFromPoint(x, y)));
}

/**
 * After a submit that fails, focuses what needs fixing and makes sure it and its message can be
 * seen. Put `ref` around the form and call `tried` on each submit, so a second try shows it again.
 */
export function useShowProblem<T extends HTMLElement = HTMLFormElement>(problem: unknown) {
  const ref = useRef<T>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    const message = ref.current?.querySelector<HTMLElement>('[role="alert"]');
    const field = ref.current?.querySelector<HTMLElement>(PROBLEM);
    if (!message) return;
    field?.focus({ preventScroll: true });
    if ([field, message].every((el) => !el || inView(el))) return;
    (field ?? message).scrollIntoView({ block: "center" });
    // Centring the field can leave its message behind the tab bar; the message is what has to be read.
    if (field && !inView(message)) message.scrollIntoView({ block: "center" });
  }, [problem, tries]);
  return { ref, tried: () => setTries((n) => n + 1) };
}
