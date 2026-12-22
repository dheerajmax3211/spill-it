import type { ReactNode, SVGProps } from "react";

function Icon({ size = 24, children, box = "0 0 24 24", ...props }: SVGProps<SVGSVGElement> & { size?: number; box?: string; children: ReactNode }) {
  return (
    <svg viewBox={box} width={size} height={size} aria-hidden="true" focusable="false" className="shrink-0" {...props}>
      {children}
    </svg>
  );
}
const stroke = (d: string, width = 2.4) => (
  <path d={d} fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />
);

export const BackIcon = () => <Icon size={40} box="0 0 40 40">{stroke("M23 13 L16 20 L23 27", 3)}</Icon>;
export const ChevronDown = () => <Icon>{stroke("M6 9 L12 15 L18 9", 2.5)}</Icon>;
export const ChevronUp = () => <Icon>{stroke("M3 16 L12 7 L21 16", 3)}</Icon>;
export const ChevronBig = () => <Icon>{stroke("M3 8 L12 17 L21 8", 3)}</Icon>;
export const ChevronRight = () => <Icon>{stroke("M8 4 L18 12 L8 20", 2.5)}</Icon>;
export const Flame = () => (
  <Icon size={22} box="0 0 20 26">
    <path d="M10 0 C12 6 20 10 18 18 C17 23 13 25 9 25 C4 25 0 21 1 15 C2 11 5 10 6 7 C8 9 8 11 9 12 C11 9 11 4 10 0 Z" fill="var(--color-peach)" />
  </Icon>
);
export const SlidersIcon = () => (
  <Icon box="0 0 24 24">
    {stroke("M2 4 H22 M2 12 H22 M2 20 H22", 2.5)}
    <g fill="var(--color-text)">
      <circle cx={8} cy={4} r={3.2} />
      <circle cx={16} cy={12} r={3.2} />
      <circle cx={6} cy={20} r={3.2} />
    </g>
  </Icon>
);
export const HomeIcon = () => <Icon>{stroke("M2 11 L12 2 L22 11 L22 22 L2 22 Z")}</Icon>;
export const StoryIcon = () => <Icon>{stroke("M6 4 L20 12 L6 20 Z")}</Icon>;
export const GiftIcon = () => <Icon>{stroke("M3 9 L21 9 L21 22 L3 22 Z M12 9 L12 22 M12 9 C5 9 5 1 12 9 C19 1 19 9 12 9")}</Icon>;
export const PlayIcon = () => (
  <Icon size={20} box="0 0 20 20">
    <path d="M2 0 L19 10 L2 20 Z" fill="currentColor" />
  </Icon>
);
export const PauseIcon = () => (
  <Icon size={20} box="0 0 20 20">
    <path d="M3 1 H8 V19 H3 Z M12 1 H17 V19 H12 Z" fill="currentColor" />
  </Icon>
);
export const Tick = ({ size = 26 }: { size?: number }) => <Icon size={size} box="0 0 26 26">{stroke("M7 13 L11 18 L20 8", 3)}</Icon>;
export const DotsIcon = () => (
  <Icon size={24} box="0 0 24 24">
    <g fill="currentColor">
      <circle cx={5} cy={12} r={2} />
      <circle cx={12} cy={12} r={2} />
      <circle cx={19} cy={12} r={2} />
    </g>
  </Icon>
);
