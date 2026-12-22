import type { ReactNode } from "react";
import { TabBar, TopBar, type Tab } from "./bars";
import { Screen } from "./screen";

export interface Frame {
  groupId: string;
  groupName: string;
  streak: number;
  settingsHref: string;
  onSwitch: () => void;
}

/** A group screen: switcher, streak and settings on top, tabs at the bottom. */
export function GroupFrame({ frame, tab, children }: { frame: Frame; tab: Tab; children: ReactNode }) {
  return (
    <Screen footer={<TabBar groupId={frame.groupId} active={tab} />}>
      <TopBar group={frame.groupName} streak={frame.streak} settingsHref={frame.settingsHref} onSwitch={frame.onSwitch} />
      {children}
    </Screen>
  );
}
