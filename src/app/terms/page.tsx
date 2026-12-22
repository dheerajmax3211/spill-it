import type { Metadata } from "next";
import { TermsScreen } from "@/ui/screens/legal";

export const metadata: Metadata = { title: "Terms · Spotlight" };

export default function TermsPage() {
  return <TermsScreen />;
}
