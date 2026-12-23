import { createElement, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { WaitingRoomScreen } from "./invite";

type Props = Parameters<typeof WaitingRoomScreen>[0];
type Node = { type: unknown; props: { children?: ReactNode; onClick?: () => void } };

const host = { id: "p1", name: "Priya", colour: "yellow", accessory: "tuft" } as unknown as Props["seats"][number]["player"];
const props = (onNudge: () => void): Props => ({
  groupName: "Cousins",
  streak: 0,
  settingsHref: "/settings",
  onSwitch: () => {},
  seats: [{ player: host, status: "Host, answered" }],
  onNudge,
  onRecord: () => {},
});

/** Every <button> in the tree that holds the words. */
function buttonsSaying(node: ReactNode, words: string): Node[] {
  if (Array.isArray(node)) return node.flatMap((child) => buttonsSaying(child, words));
  if (!isValidElement(node)) return [];
  const element = node as unknown as Node;
  if (element.type === "button" && renderToStaticMarkup(node).includes(words)) return [element];
  return buttonsSaying(element.props.children, words);
}

describe("waiting room", () => {
  it("lets the host tap an empty seat to invite", () => {
    const onNudge = vi.fn();
    const seats = buttonsSaying(WaitingRoomScreen(props(onNudge)), "Invite a friend");
    expect(seats).toHaveLength(2);
    for (const seat of seats) seat.props.onClick?.();
    expect(onNudge).toHaveBeenCalledTimes(2);
  });

  it("renders the empty seats as non-submitting buttons", () => {
    const html = renderToStaticMarkup(createElement(WaitingRoomScreen, props(() => {})));
    expect(html.match(/<button type="button"[^>]*>(?:(?!<\/button>).)*Invite a friend/g)).toHaveLength(2);
  });
});
