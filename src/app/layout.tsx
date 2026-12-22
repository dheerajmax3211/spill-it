import "@fontsource/baloo-2/700.css";
import "@fontsource/baloo-2/800.css";
import "@fontsource/nunito-sans/400.css";
import "@fontsource/nunito-sans/600.css";
import "@fontsource/nunito-sans/700.css";
import "./globals.css";

import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import tokens from "@/ui/tokens.json";

export const metadata: Metadata = {
  title: { default: "spotlight", template: "%s · spotlight" },
  description: "One question a day. One friend on the spot. Guess before you hear them say it.",
  applicationName: "spotlight",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: tokens.color.bg,
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The proxy sets a new script nonce on every request, so no page may be prerendered.
  await connection();
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
