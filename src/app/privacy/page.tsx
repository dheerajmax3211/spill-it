import type { Metadata } from "next";
import { PrivacyScreen } from "@/ui/screens/legal";

export const metadata: Metadata = { title: "Privacy · Spotlight" };

export default function PrivacyPage() {
  return <PrivacyScreen />;
}
